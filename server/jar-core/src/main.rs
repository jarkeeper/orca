use anyhow::{bail, ensure, Context, Result};
use argon2::{
    password_hash::{PasswordHash, PasswordHasher, PasswordVerifier, SaltString},
    Argon2,
};
use axum::{
    extract::{
        ws::{Message, WebSocket, WebSocketUpgrade},
        State,
    },
    http::{HeaderMap, StatusCode},
    response::Response,
    routing::get,
    Router,
};
use futures_util::{SinkExt, StreamExt};
use jar_protocol::*;
use rusqlite::{params, Connection};
use serde_json::{json, Value};
use sha2::{Digest, Sha256};
use std::{
    collections::HashMap,
    sync::{Arc, Mutex},
    time::Duration,
};
use tokio::sync::mpsc::{self, Sender};
use uuid::Uuid;

type Shared = Arc<Mutex<Core>>;
type Link = (String, Sender<Message>);
struct Core {
    db: Connection,
    hosts: HashMap<String, Link>,
    client: Option<Link>,
    next_login: u64,
}
fn hash(s: &str) -> String {
    format!("{:x}", Sha256::digest(s))
}
fn name(m: &Value) -> Result<&str> {
    let n = field(m, "name")?.trim();
    ensure!(
        n.len() <= 120 && !n.chars().any(char::is_control),
        "Invalid name"
    );
    Ok(n)
}
fn send(tx: &Sender<Message>, meta: Value) -> Result<()> {
    tx.try_send(Message::Binary(frame(&meta, &[]).into()))
        .map_err(|_| anyhow::anyhow!("Connection busy"))
}
impl Core {
    fn rows(&self, sql: &str) -> Result<Vec<Value>> {
        let mut q = self.db.prepare(sql)?;
        let result = q
            .query_map([], |r| r.get::<_, String>(0))?
            .map(|s| Ok(serde_json::from_str(&s?)?))
            .collect();
        result
    }
    fn snapshot(&self) -> Result<Value> {
        let mut hosts=self.rows("select json_object('id',id,'name',name,'last',last,'metrics',json(sample)) from hosts where paired=1 order by name")?;
        for h in &mut hosts {
            h["online"] = json!(self
                .hosts
                .contains_key(h["id"].as_str().unwrap_or_default()));
        }
        Ok(
            json!({"op":"state","hosts":hosts,"projects":self.rows("select json_object('id',id,'name',name) from projects order by pos,rowid")?,"workers":self.rows("select json_object('id',id,'project',project,'host',host,'name',name,'folder',folder) from workers order by rowid")?}),
        )
    }
    fn notify(&self) {
        if let Some((_, tx)) = &self.client {
            if let Ok(v) = self.snapshot() {
                let _ = send(tx, v);
            }
        }
    }
    fn paired(&self, token: &str) -> Result<String> {
        Ok(self.db.query_row(
            "select id from hosts where secret=?1 and paired=1",
            [hash(token)],
            |r| r.get(0),
        )?)
    }
    fn authorize_host(&self, headers: &HeaderMap) -> Result<String> {
        let token = headers
            .get("authorization")
            .context("Token")?
            .to_str()?
            .strip_prefix("Bearer ")
            .context("Bearer")?;
        if let Ok(h) = self.paired(token) {
            return Ok(h);
        }
        let code = headers
            .get("x-jar-enroll")
            .context("Enrollment")?
            .to_str()?;
        ensure!(
            token.len() >= 48
                && self.db.execute(
                    "update hosts set paired=1,secret=?1 where secret=?2 and paired=0 and last>?3",
                    params![hash(token), hash(code), now()]
                )? == 1,
            "Enrollment expired"
        );
        self.paired(token)
    }
    fn command(
        &mut self,
        session: &str,
        tx: &Sender<Message>,
        mut m: Value,
        data: &[u8],
    ) -> Result<()> {
        ensure!(
            self.client.as_ref().is_some_and(|x| x.0 == session),
            "Session replaced"
        );
        let op = field(&m, "op")?.to_string();
        let db = &self.db;
        match op.as_str() {
            "state" => {}
            "project" => {
                db.execute("insert into projects values(?1,?2,coalesce((select max(pos)+1 from projects),1))",params![id(),name(&m)?])?;
            }
            "rename" => {
                db.execute(
                    "update projects set name=?1 where id=?2",
                    params![name(&m)?, identifier(&m, "project")?],
                )?;
            }
            "order" => {
                let ids = m["ids"].as_array().context("Order")?;
                let t = db.unchecked_transaction()?;
                for (i, v) in ids.iter().enumerate() {
                    t.execute(
                        "update projects set pos=?1 where id=?2",
                        params![i, v.as_str()],
                    )?;
                }
                t.commit()?;
            }
            "dropProject" => {
                ensure!(db.execute("delete from projects where id=?1 and not exists (select 1 from workers where project=?1)",[identifier(&m,"project")?])?==1,"Move or delete workers first");
            }
            "enroll" => {
                let code = format!("{}{}", id(), id());
                let host = id();
                db.execute("delete from hosts where paired=0 and last<=?1", [now()])?;
                db.execute(
                    "insert into hosts values(?1,?2,?3,0,?4,'{}')",
                    params![host, name(&m)?, hash(&code), now() + 600],
                )?;
                return send(tx, json!({"op":"enroll","code":code,"host":host}));
            }
            "removeHost" => {
                let h = identifier(&m, "host")?;
                ensure!(db.execute("delete from hosts where id=?1 and not exists(select 1 from workers where host=?1)",[h])?==1,"Delete workers first");
                if let Some((_, s)) = self.hosts.remove(h) {
                    let _ = s.try_send(Message::Close(None));
                }
                db.execute("delete from samples where host=?1", [h])?;
            }
            "history" => {
                let mut q =
                    db.prepare("select at,sample from samples where host=?1 order by at")?;
                let mut points = vec![];
                for row in q.query_map([identifier(&m, "host")?], |r| {
                    Ok((r.get::<_, u64>(0)?, r.get::<_, String>(1)?))
                })? {
                    let (at, s) = row?;
                    let v: Value = serde_json::from_str(&s)?;
                    points.push(json!([at, v["cpu"], v["ram"], v["disk"]]));
                }
                for chunk in points.chunks(512) {
                    send(tx, json!({"op":"history","host":m["host"],"points":chunk}))?;
                }
                return Ok(());
            }
            "create" => {
                let h = identifier(&m, "host")?;
                ensure!(self.hosts.contains_key(h), "Computer offline");
                let w = identifier(&m, "worker")?;
                db.execute(
                    "insert or ignore into workers values(?1,?2,?3,?4,'')",
                    params![w, identifier(&m, "project")?, h, name(&m)?],
                )?;
            }
            "move" => {
                db.execute(
                    "update workers set project=?1 where id=?2",
                    params![identifier(&m, "project")?, identifier(&m, "worker")?],
                )?;
            }
            "folder" => {
                db.execute(
                    "update workers set folder=?1 where id=?2",
                    params![field(&m, "path")?, identifier(&m, "worker")?],
                )?;
            }
            "open" | "new" | "attach" | "resize" | "detach" | "input" | "close" | "destroy"
            | "list" | "read" | "write" | "git" => {
                let host: String = db
                    .query_row(
                        "select host from workers where id=?1",
                        [identifier(&m, "worker")?],
                        |r| r.get(0),
                    )
                    .context("Unknown worker")?;
                let (_, target) = self.hosts.get(&host).context("Computer offline")?;
                m["session"] = json!(session);
                target
                    .try_send(Message::Binary(frame(&m, data).into()))
                    .map_err(|_| anyhow::anyhow!("Host busy. Reconnect to retry."))?;
                return Ok(());
            }
            _ => bail!("Unknown operation"),
        }
        self.notify();
        Ok(())
    }
    fn reply(&self, h: &str, source: &str, b: &[u8]) -> Result<()> {
        ensure!(
            self.hosts.get(h).is_some_and(|v| v.0 == source),
            "Stale host"
        );
        let (m, data) = parse(b)?;
        let op = field(&m, "op")?;
        if op == "health" {
            ensure!(b.len() < 4096, "Oversize sample");
            let mut sample = json!({});
            for key in [
                "cpu",
                "ram",
                "disk",
                "ramTotal",
                "diskTotal",
                "uptime",
                "workers",
                "terminals",
            ] {
                sample[key] = json!(m[key].as_f64().context("Bad metric")?);
            }
            self.db.execute(
                "update hosts set last=?1,sample=?2 where id=?3",
                params![now(), sample.to_string(), h],
            )?;
            self.db.execute(
                "insert or replace into samples values(?1,?2,?3)",
                params![h, now(), sample.to_string()],
            )?;
            self.notify();
            return Ok(());
        }
        let w = identifier(&m, "worker")?;
        ensure!(
            self.db
                .prepare("select 1 from workers where id=?1 and host=?2")?
                .exists(params![w, h])?,
            "Wrong computer"
        );
        if op == "destroyed" {
            self.db.execute("delete from workers where id=?1", [w])?;
            self.notify();
            return Ok(());
        }
        ensure!(
            matches!(
                op,
                "tabs"
                    | "output"
                    | "error"
                    | "list"
                    | "file"
                    | "saved"
                    | "git"
                    | "ended"
                    | "attached"
            ),
            "Unexpected reply"
        );
        if let Some((s, tx)) = &self.client {
            if m["session"] == *s {
                tx.try_send(Message::Binary(frame(&m, data).into()))
                    .map_err(|_| anyhow::anyhow!("Slow client"))?;
            }
        }
        Ok(())
    }
}

async fn handle(core: Shared, ws: WebSocket, host: Option<String>) {
    let key = id();
    let (tx, mut rx) = mpsc::channel::<Message>(96);
    {
        let mut c = core.lock().unwrap();
        let link = (key.clone(), tx.clone());
        let previous = match &host {
            Some(h) => c.hosts.insert(h.clone(), link),
            None => c.client.replace(link),
        };
        if let Some((_, old)) = previous {
            let _ = old.try_send(Message::Close(None));
        }
        c.notify();
    }
    let (mut sink, mut stream) = ws.split();
    let mut tick = tokio::time::interval(Duration::from_secs(20));
    let mut seen = tokio::time::Instant::now();
    loop {
        tokio::select! {
        _=tick.tick()=>{if seen.elapsed().as_secs()>65||tx.try_send(Message::Ping(Default::default())).is_err(){break}},
        outgoing=rx.recv()=>{let Some(msg)=outgoing else{break};let closing=matches!(msg,Message::Close(_)); if !matches!(tokio::time::timeout(Duration::from_secs(12),sink.send(msg)).await,Ok(Ok(())))||closing{break}},
        incoming=stream.next()=>{
        let Some(Ok(msg))=incoming else{break}; seen=tokio::time::Instant::now();
        match msg{
        Message::Binary(b)=>{
        let mut c=core.lock().unwrap();
        if let Some(ref h)=host{if c.reply(h,&key,&b).is_err(){break}}
        else if let Ok((m,d))=parse(&b){if let Err(e)=c.command(&key,&tx,m.clone(),d){let _=send(&tx,json!({"op":"error","worker":m["worker"],"error":e.to_string()}));}}
        },
        Message::Close(_)=>break,
        _=>{}
        }
        }
        }
    }
    let mut c = core.lock().unwrap();
    if let Some(h) = host {
        if c.hosts.get(&h).is_some_and(|l| l.0 == key) {
            c.hosts.remove(&h);
            c.notify();
        }
    } else if c.client.as_ref().is_some_and(|l| l.0 == key) {
        c.client = None;
        for (_, tx) in c.hosts.values() {
            let _ = send(tx, json!({"op":"disconnect","session":key}));
        }
    }
}

async fn host(
    State(c): State<Shared>,
    h: HeaderMap,
    w: WebSocketUpgrade,
) -> Result<Response, StatusCode> {
    let id = c
        .lock()
        .unwrap()
        .authorize_host(&h)
        .map_err(|_| StatusCode::UNAUTHORIZED)?;
    Ok(w.max_message_size(2097152)
        .on_upgrade(move |ws| handle(c, ws, Some(id))))
}
async fn authenticate(c: &Shared, ws: &mut WebSocket) -> Result<()> {
    use p256::{
        ecdsa::{signature::Verifier, Signature, VerifyingKey},
        pkcs8::DecodePublicKey,
    };
    let key = VerifyingKey::from_public_key_pem(&std::fs::read_to_string("device")?)?;
    let challenge = format!("jar-v1:ali:{}", id());
    ws.send(Message::Text(challenge.clone().into())).await?;
    let Some(Ok(Message::Binary(buf))) = ws.next().await else {
        bail!("No proof")
    };
    ensure!(buf.len() > 64 && buf.len() < 1100, "Invalid proof");
    key.verify(challenge.as_bytes(), &Signature::from_slice(&buf[..64])?)?;
    {
        let mut state = c.lock().unwrap();
        ensure!(state.next_login <= now(), "Wait before trying again");
        state.next_login = now() + 3;
    }
    tokio::task::spawn_blocking(move || -> Result<()> {
        let phc = std::fs::read_to_string("owner")?;
        Argon2::default().verify_password(&buf[64..], &PasswordHash::new(phc.trim())?)?;
        Ok(())
    })
    .await??;
    c.lock().unwrap().next_login = 0;
    Ok(())
}

async fn client(State(c): State<Shared>, w: WebSocketUpgrade) -> Response {
    w.max_message_size(2097152)
        .on_upgrade(move |mut ws| async move {
            if matches!(
                tokio::time::timeout(Duration::from_secs(10), authenticate(&c, &mut ws)).await,
                Ok(Ok(()))
            ) {
                handle(c, ws, None).await
            } else {
                let _ = ws.send(Message::Text("denied".into())).await;
            }
        })
}
#[tokio::main]
async fn main() -> Result<()> {
    if std::env::args().nth(1).as_deref() == Some("hash") {
        let mut password = String::new();
        std::io::stdin().read_line(&mut password)?;
        ensure!(password.trim().len() > 0, "Empty password");
        let salt = SaltString::encode_b64(Uuid::new_v4().as_bytes())?;
        println!(
            "{}",
            Argon2::default().hash_password(password.trim_end().as_bytes(), &salt)?
        );
        return Ok(());
    }
    let db = Connection::open("jar.db")?;
    db.execute_batch("pragma journal_mode=WAL; pragma foreign_keys=ON;
 create table if not exists hosts(id text primary key,name text,secret text unique,paired integer,last integer,sample text);
 create table if not exists projects(id text primary key,name text,pos integer);
 create table if not exists workers(id text primary key,project text references projects(id),host text references hosts(id),name text,folder text);
 create table if not exists samples(host text,at integer,sample text,primary key(host,at));")?;
    let c = Arc::new(Mutex::new(Core {
        db,
        hosts: HashMap::new(),
        client: None,
        next_login: 0,
    }));
    let housekeeping = c.clone();
    let boot_device = std::fs::read_to_string("device")?;
    tokio::spawn(async move {
        loop {
            {
                let core = housekeeping.lock().unwrap();
                let _ = core
                    .db
                    .execute("delete from samples where at<?1", [now() - 604800]);
                for (id, (_, tx)) in &core.hosts {
                    if !core
                        .db
                        .prepare("select 1 from hosts where id=?1 and paired=1")
                        .and_then(|mut q| q.exists([id]))
                        .unwrap_or(false)
                    {
                        let _ = tx.try_send(Message::Close(None));
                    }
                }
                if let Some((_, tx)) = &core.client {
                    if std::fs::read_to_string("device").unwrap_or_default().trim()
                        != boot_device.trim()
                    {
                        let _ = tx.try_send(Message::Close(None));
                    }
                }
            }
            tokio::time::sleep(Duration::from_secs(60)).await;
        }
    });
    let routes = Router::new()
        .route("/v1/host", get(host))
        .route("/v1/client", get(client))
        .route("/healthz", get(|| async { "ok" }))
        .with_state(c);
    axum::serve(
        tokio::net::TcpListener::bind("127.0.0.1:9417").await?,
        routes,
    )
    .await?;
    Ok(())
}
