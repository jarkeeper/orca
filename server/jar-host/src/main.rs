use anyhow::{bail, ensure, Context, Result};
use futures_util::{SinkExt, StreamExt};
use jar_protocol::*;
use portable_pty::{native_pty_system, Child, CommandBuilder, MasterPty, PtySize};
use serde_json::{json, Value};
use std::{
    collections::HashMap,
    fs,
    io::{Read, Write},
    path::{Path, PathBuf},
    process::Command,
    time::Duration,
};
use sysinfo::{Disks, System};
use tokio::sync::mpsc::{self, Sender};
use tokio_tungstenite::{
    connect_async,
    tungstenite::{client::IntoClientRequest, Message},
};

type Tx = Sender<Message>;
fn emit(tx: &Tx, m: Value, b: &[u8]) -> Result<()> {
    tx.try_send(Message::Binary(frame(&m, b).into()))
        .context("Transport busy")
}
fn tmux(worker: &str) -> Command {
    let mut cmd = Command::new("/usr/bin/tmux");
    cmd.args(["-L", &format!("jar-{worker}"), "-f", "/dev/null"]);
    cmd
}
fn run(cmd: &mut Command) -> Result<String> {
    let r = cmd.output()?;
    ensure!(
        r.status.success(),
        "{}",
        String::from_utf8_lossy(&r.stderr).trim()
    );
    Ok(String::from_utf8_lossy(&r.stdout).to_string())
}
fn size(m: &Value) -> PtySize {
    PtySize {
        rows: m["rows"].as_u64().unwrap_or(30).clamp(2, 500) as u16,
        cols: m["cols"].as_u64().unwrap_or(100).clamp(2, 1000) as u16,
        pixel_height: 0,
        pixel_width: 0,
    }
}
struct Attachment {
    master: Box<dyn MasterPty + Send>,
    input: Box<dyn Write + Send>,
    child: Box<dyn Child + Send + Sync>,
    session: String,
    worker: String,
}
impl Drop for Attachment {
    fn drop(&mut self) {
        let _ = self.child.kill();
        let _ = self.child.wait();
    }
}
fn attach(m: &Value, tx: Tx) -> Result<Attachment> {
    let w = identifier(m, "worker")?;
    let t = identifier(m, "tab")?;
    let pair = native_pty_system().openpty(size(m))?;
    let mut cmd = CommandBuilder::new("/usr/bin/tmux");
    cmd.args([
        "-L",
        &format!("jar-{w}"),
        "attach-session",
        "-t",
        &format!("={t}"),
    ]);
    cmd.env("TERM", "xterm-256color");
    let mut reader = pair.master.try_clone_reader()?;
    let input = pair.master.take_writer()?;

    let mut out = m.clone();
    let lines = run(tmux(w).args(["display-message", "-p", "-t", t, "#{history_size}"]))?
        .trim()
        .parse::<usize>()
        .unwrap_or(0);
    let history = if lines > 0 {
        run(tmux(w).args([
            "capture-pane",
            "-p",
            "-e",
            "-S",
            "-2000",
            "-E",
            "-1",
            "-t",
            t,
        ]))
        .unwrap_or_default()
    } else {
        String::new()
    };
    let history = if history.len() <= 1024 * 1024 {
        history.as_str()
    } else {
        history
            .get(history.len() - 1024 * 1024..)
            .and_then(|s| s.split_once('\n'))
            .map_or("", |(_, tail)| tail)
    };
    let child = pair.slave.spawn_command(cmd)?;
    out["op"] = json!("attached");
    emit(&tx, out.clone(), history.replace("\n", "\r\n").as_bytes())?;
    std::thread::spawn(move || {
        let mut buf = [0u8; 16384];
        let mut seq = 0u64;
        out["op"] = json!("output");
        while let Ok(n) = reader.read(&mut buf) {
            if n == 0 {
                break;
            }
            seq += 1;
            out["seq"] = json!(seq);
            if tx
                .blocking_send(Message::Binary(frame(&out, &buf[..n]).into()))
                .is_err()
            {
                return;
            }
        }
        out["op"] = json!("ended");
        let _ = emit(&tx, out, &[]);
    });
    Ok(Attachment {
        master: pair.master,
        input,
        child,
        session: field(m, "session")?.into(),
        worker: w.into(),
    })
}
fn live(w: &str, t: &str) -> bool {
    tmux(w)
        .args(["has-session", "-t", &format!("={t}")])
        .output()
        .is_ok_and(|r| r.status.success())
}
fn spawn(w: &str, tab: &str, dir: &Path) -> Result<()> {
    if live(w, tab) {
        return Ok(());
    }
    let mut create = tmux(w);
    let profile = root().join(".local/share/jar-host/profile");
    if profile.join(".zshrc").exists() {
        create.env("ZDOTDIR", profile);
    }
    create
        .args([
            "new-session",
            "-d",
            "-s",
            tab,
            "-x",
            "100",
            "-y",
            "30",
            "-c",
        ])
        .arg(dir)
        .args([
            "/usr/bin/zsh",
            "-il",
            ";",
            "set",
            "-g",
            "status",
            "off",
            ";",
            "set",
            "-g",
            "prefix",
            "None",
            ";",
            "set",
            "-g",
            "destroy-unattached",
            "off",
            ";",
            "set",
            "-g",
            "history-limit",
            "10000",
            ";",
            "set",
            "-g",
            "escape-time",
            "10",
        ]);
    run(&mut create)?;
    Ok(())
}
fn save(path: &Path, value: &Value) -> Result<()> {
    let tmp = path.with_extension("new");
    fs::write(&tmp, serde_json::to_vec(value)?)?;
    fs::rename(tmp, path)?;
    Ok(())
}
fn root() -> PathBuf {
    PathBuf::from(std::env::var_os("HOME").expect("HOME"))
}
fn folder(m: &Value) -> PathBuf {
    m["folder"]
        .as_str()
        .filter(|s| s.starts_with('/'))
        .map(PathBuf::from)
        .unwrap_or_else(root)
}
fn operate(
    tx: &Tx,
    m: &Value,
    bytes: &[u8],
    active: &mut HashMap<String, Attachment>,
) -> Result<()> {
    let op = field(m, "op")?;
    let session = field(m, "session")?;
    if op == "disconnect" {
        active.retain(|_, v| v.session != session);
        return Ok(());
    }
    let w = identifier(m, "worker")?;
    let path = Path::new("workers").join(w);
    let mut reply = m.clone();
    if matches!(op, "input" | "resize" | "detach" | "attach") {
        let t = identifier(m, "tab")?;
        let key = format!("{w}/{t}");
        if op == "attach" {
            active.remove(&key);
            active.insert(key, attach(m, tx.clone())?);
            return Ok(());
        }
        let a = active.get_mut(&key).context("Terminal disconnected")?;
        ensure!(a.session == session, "Stale attachment");
        match op {
            "input" => a.input.write_all(bytes)?,
            "resize" => a.master.resize(size(m))?,
            _ => {
                active.remove(&key);
            }
        }
        return Ok(());
    }
    if op == "destroy" {
        active.retain(|_, a| a.worker != w);
        if path.exists() {
            let r = tmux(w).arg("kill-server").output()?;
            let msg = String::from_utf8_lossy(&r.stderr);
            ensure!(
                r.status.success()
                    || msg.contains("no server running")
                    || msg.contains("No such file"),
                "Could not stop worker"
            );
            fs::remove_file(&path)?;
        }
        reply["op"] = json!("destroyed");
        return emit(tx, reply, &[]);
    }
    if matches!(op, "list" | "read" | "write" | "git") {
        return files(tx, reply, bytes);
    }
    let mut tabs: Vec<Value> = if path.exists() {
        serde_json::from_slice(&fs::read(&path)?)?
    } else {
        ensure!(op == "open", "Open the worker first");
        let t = id();
        let initial = json!([{"id":t,"name":"Terminal 1"}]);
        save(&path, &initial)?;
        spawn(w, &t, &folder(m))?;
        serde_json::from_value(initial)?
    };
    match op {
        "new" => {
            let t = identifier(m, "tab")?;
            if !tabs.iter().any(|v| v["id"] == t) {
                tabs.push(json!({"id":t,"name":field(m,"name")?}));
                save(&path, &json!(tabs))?;
            }
            spawn(w, t, &folder(m))?;
        }
        "close" => {
            let t = identifier(m, "tab")?;
            active.remove(&format!("{w}/{t}"));
            if live(w, t) {
                run(tmux(w).args(["kill-session", "-t", &format!("={t}")]))?;
            }
            tabs.retain(|v| v["id"] != t);
            save(&path, &json!(tabs))?;
        }
        "open" => {}
        _ => bail!("Invalid host command"),
    }
    for v in &mut tabs {
        v["running"] = json!(live(w, identifier(v, "id")?));
    }
    reply["op"] = json!("tabs");
    reply["tabs"] = json!(tabs);
    reply["home"] = json!(root());
    emit(tx, reply, &[])
}

fn files(tx: &Tx, mut m: Value, bytes: &[u8]) -> Result<()> {
    let p = fs::canonicalize(field(&m, "path")?)?;
    if m["op"] == "list" {
        let mut items = vec![];
        for e in fs::read_dir(&p)?.take(1500) {
            let e = e?;
            items.push(json!({"name":e.file_name().to_string_lossy(),"dir":e.path().is_dir()}))
        }
        let payload = serde_json::to_vec(&items)?;
        ensure!(payload.len() <= 1024 * 1024, "Directory listing too large");
        return emit(tx, m, &payload);
    } else if m["op"] == "git" {
        let result = run(Command::new("/usr/bin/git").current_dir(&p).args([
            "--no-optional-locks",
            "status",
            "--short",
            "--branch",
        ]))?;
        ensure!(result.len() < 1024 * 1024, "Git status too large");
        return emit(tx, m, result.as_bytes());
    } else {
        let info = fs::metadata(&p)?;
        ensure!(
            info.is_file() && info.len() <= 1024 * 1024 && bytes.len() <= 1024 * 1024,
            "Only text files up to 1 MiB can be edited"
        );
        let revision = info
            .modified()?
            .duration_since(std::time::UNIX_EPOCH)?
            .as_nanos()
            .to_string();
        if m["op"] == "read" {
            let b = fs::read_to_string(&p)?;
            ensure!(!b.contains('\0'), "Binary file");
            m["op"] = json!("file");
            m["revision"] = json!(revision);
            return emit(tx, m, b.as_bytes());
        }
        ensure!(
            m["revision"] == revision,
            "File changed on computer. Reload before saving."
        );
        let tmp = p.with_file_name(format!(".jar-{}", id()));
        let mut f = fs::File::create_new(&tmp)?;
        f.set_permissions(info.permissions())?;
        f.write_all(bytes)?;
        f.sync_all()?;
        ensure!(
            fs::metadata(&p)?.modified()? == info.modified()?,
            "File changed during save"
        );
        fs::rename(&tmp, &p)?;
        m["op"] = json!("saved");
        m["revision"] = json!(fs::metadata(&p)?
            .modified()?
            .duration_since(std::time::UNIX_EPOCH)?
            .as_nanos()
            .to_string());
    }
    emit(tx, m, &[])
}

fn health(sys: &mut System) -> Value {
    sys.refresh_cpu_usage();
    sys.refresh_memory();
    let disks = Disks::new_with_refreshed_list();
    let disk = disks
        .iter()
        .filter(|v| root().starts_with(v.mount_point()))
        .max_by_key(|v| v.mount_point().as_os_str().len());
    let total = disk.map(|d| d.total_space()).unwrap_or_default();
    let mut workers = 0;
    let mut count = 0;
    if let Ok(files) = fs::read_dir("workers") {
        for file in files.flatten() {
            let w = file.file_name().to_string_lossy().into_owned();
            if uuid::Uuid::try_parse(&w).is_ok() {
                workers += 1;
                if let Ok(list) = run(tmux(&w).args(["list-sessions", "-F", "#{session_name}"])) {
                    count += list.lines().count();
                }
            }
        }
    }
    json!({"op":"health","cpu":sys.global_cpu_usage(),"ram":sys.used_memory(),"ramTotal":sys.total_memory(),"disk":total.saturating_sub(disk.map(|v|v.available_space()).unwrap_or_default()),"diskTotal":total,"uptime":System::uptime(),"workers":workers,"terminals":count})
}

async fn connect(sys: &mut System) -> Result<()> {
    let secret = fs::read_to_string("key")?;
    let mut request = "wss://core.usejar.ai/v1/host".into_client_request()?;
    request.headers_mut().insert(
        "authorization",
        format!("Bearer {}", secret.trim()).parse()?,
    );
    if let Ok(code) = fs::read_to_string("enroll") {
        request
            .headers_mut()
            .insert("x-jar-enroll", code.trim().parse()?);
    }
    let (ws, _) = tokio::time::timeout(Duration::from_secs(20), connect_async(request)).await??;
    let _ = fs::remove_file("enroll");
    let (mut sink, mut stream) = ws.split();
    let (tx, mut rx) = mpsc::channel::<Message>(64);
    let mut active = HashMap::new();
    let mut tick = tokio::time::interval(Duration::from_secs(30));
    let mut last = tokio::time::Instant::now();
    loop {
        tokio::select! {
        _=tick.tick()=>{
        ensure!(last.elapsed().as_secs()<75,"Core heartbeat lost");
        emit(&tx,health(sys),&[])?;
        },
        out=rx.recv()=>{if let Some(msg)=out{tokio::time::timeout(Duration::from_secs(10),sink.send(msg)).await??;}},
        inc=stream.next()=>{
        let msg=inc.context("Connection ended")??;last=tokio::time::Instant::now();
        match msg{
        Message::Binary(b)=>{
        let(m,data)=parse(&b)?;
        if let Err(e)=operate(&tx,&m,data,&mut active){emit(&tx,json!({"op":"error","worker":m["worker"],"session":m["session"],"error":e.to_string()}),&[])?;}
        },
        Message::Ping(b)=>{tx.try_send(Message::Pong(b))?;},
        Message::Close(_)=>bail!("Disconnected"),
        _=>{}
        }
        }
        }
    }
}
#[tokio::main(worker_threads = 2)]
async fn main() -> Result<()> {
    rustls::crypto::ring::default_provider()
        .install_default()
        .map_err(|_| anyhow::anyhow!("TLS provider already configured"))?;
    fs::create_dir_all("workers")?;
    if !Path::new("key").exists() {
        fs::write("key", format!("{}{}", id(), id()))?;
    }
    let mut sys = System::new();
    sys.refresh_cpu_usage();
    let mut delay = 1;
    loop {
        let start = tokio::time::Instant::now();
        let _ = connect(&mut sys).await;
        if start.elapsed().as_secs() > 60 {
            delay = 1
        }
        tokio::time::sleep(Duration::from_millis(delay * 1000 + (now() % 7) * 91)).await;
        delay = (delay * 2).min(30);
    }
}
