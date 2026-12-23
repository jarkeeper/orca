use anyhow::{ensure, Context, Result};
use serde_json::Value;
use uuid::Uuid;

pub fn id() -> String {
    Uuid::new_v4().to_string()
}
pub fn field<'a>(v: &'a Value, key: &str) -> Result<&'a str> {
    let s = v[key].as_str().context("Missing field")?;
    ensure!(
        !s.trim().is_empty() && s.len() <= 4096 && !s.contains('\0'),
        "Invalid field"
    );
    Ok(s)
}
pub fn identifier<'a>(v: &'a Value, k: &str) -> Result<&'a str> {
    let s = field(v, k)?;
    ensure!(Uuid::try_parse(s)?.to_string() == s, "Invalid identifier");
    Ok(s)
}
pub fn frame(meta: &Value, data: &[u8]) -> Vec<u8> {
    let mut bytes = serde_json::to_vec(meta).expect("JSON metadata");
    bytes.push(b'\n');
    bytes.extend(data);
    bytes
}
pub fn parse(b: &[u8]) -> Result<(Value, &[u8])> {
    let n = b
        .iter()
        .position(|&c| c == b'\n')
        .context("Missing frame header")?;
    ensure!(n < 65536 && b.len() <= 2 * 1024 * 1024, "Frame too large");
    Ok((serde_json::from_slice(&b[..n])?, &b[n + 1..]))
}
pub fn now() -> u64 {
    std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .unwrap_or_default()
        .as_secs()
}
