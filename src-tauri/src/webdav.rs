use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::sync::Arc;
use tauri::{AppHandle, Emitter, State};
use tokio::io::{AsyncReadExt, AsyncWriteExt};
use tokio::net::{TcpListener, TcpStream};
use tokio::sync::{Notify, RwLock};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct WebDavEntry {
    pub id: String,
    pub name: String,
    pub path: String,
    pub is_dir: bool,
    pub size: u64,
    pub mime: String,
    pub modified_ms: u64,
    pub local_path: Option<String>,
}

pub struct WebDavInner {
    pub port: u16,
    pub mounted_target: Option<String>,
    pub entries: Vec<WebDavEntry>,
    pub file_paths: HashMap<String, String>,
}

#[derive(Clone, Default)]
pub struct WebDavState {
    pub inner: Arc<RwLock<WebDavInner>>,
    pub notify: Arc<Notify>,
}

impl Default for WebDavInner {
    fn default() -> Self {
        Self { port: 0, mounted_target: None, entries: Vec::new(), file_paths: HashMap::new() }
    }
}

fn xml_esc(s: &str) -> String {
    s.replace('&', "&amp;").replace('<', "&lt;").replace('>', "&gt;").replace('"', "&quot;")
}

fn pct_decode(s: &str) -> String {
    let mut out = Vec::with_capacity(s.len());
    let b = s.as_bytes();
    let mut i = 0;
    while i < b.len() {
        if b[i] == b'%' && i + 2 < b.len() {
            if let Ok(v) = u8::from_str_radix(&s[i + 1..i + 3], 16) { out.push(v); i += 3; continue; }
        }
        out.push(b[i]); i += 1;
    }
    String::from_utf8_lossy(&out).to_string()
}

fn pct_encode_path(p: &str) -> String {
    p.bytes().map(|b| if b.is_ascii_alphanumeric() || b"-._~/".contains(&b) { (b as char).to_string() } else { format!("%{:02X}", b) }).collect()
}

async fn handle_conn(mut stream: TcpStream, app: AppHandle, state: WebDavState) {
    let mut buf = vec![0u8; 16384];
    let n = match stream.read(&mut buf).await { Ok(n) if n > 0 => n, _ => return };
    let req = String::from_utf8_lossy(&buf[..n]);
    let mut lines = req.lines();
    let first = lines.next().unwrap_or("");
    let parts: Vec<&str> = first.split_whitespace().collect();
    if parts.len() < 2 { return; }
    let method = parts[0];
    let raw_path = parts[1].split('?').next().unwrap_or("/");
    let clean = pct_decode(raw_path).trim_end_matches('/').to_string();
    let req_path = if clean.is_empty() { "/".to_string() } else { clean };
    let mut depth = "1";
    let mut range_hdr: Option<String> = None;
    for l in lines {
        if l.is_empty() { break; }
        if let Some((k, v)) = l.split_once(':') {
            if k.eq_ignore_ascii_case("depth") { depth = if v.trim() == "0" { "0" } else { "1" }; }
            if k.eq_ignore_ascii_case("range") { range_hdr = Some(v.trim().to_string()); }
        }
    }
    if method == "OPTIONS" {
        let r = "HTTP/1.1 200 OK\r\nDAV: 1, 2\r\nAllow: OPTIONS, PROPFIND, GET, HEAD\r\nContent-Length: 0\r\n\r\n";
        let _ = stream.write_all(r.as_bytes()).await;
        return;
    }
    let entries = state.inner.read().await.entries.clone();
    if method == "PROPFIND" {
        let mut items: Vec<WebDavEntry> = Vec::new();
        if req_path == "/" {
            items.push(WebDavEntry { id: "root".into(), name: "TeleDrive".into(), path: "/".into(), is_dir: true, size: 0, mime: "httpd/unix-directory".into(), modified_ms: 0, local_path: None });
        } else if let Some(found) = entries.iter().find(|e| e.path == req_path) {
            items.push(found.clone());
        } else {
            let _ = stream.write_all(b"HTTP/1.1 404 Not Found\r\nContent-Length: 0\r\n\r\n").await;
            return;
        }
        if depth == "1" && items[0].is_dir {
            let prefix = if req_path == "/" { "/".to_string() } else { format!("{}/", req_path) };
            for e in &entries {
                if let Some(rest) = e.path.strip_prefix(&prefix) {
                    if !rest.is_empty() && !rest.contains('/') { items.push(e.clone()); }
                }
            }
        }
        let mut xml = String::from("<?xml version=\"1.0\" encoding=\"utf-8\"?><D:multistatus xmlns:D=\"DAV:\">");
        for it in items {
            let href = if it.path == "/" { "/".to_string() } else if it.is_dir { format!("{}/", pct_encode_path(&it.path)) } else { pct_encode_path(&it.path) };
            xml.push_str(&format!("<D:response><D:href>{}</D:href><D:propstat><D:prop><D:displayname>{}</D:displayname>", href, xml_esc(&it.name)));
            if it.is_dir { xml.push_str("<D:resourcetype><D:collection/></D:resourcetype>"); }
            else { xml.push_str(&format!("<D:resourcetype/><D:getcontentlength>{}</D:getcontentlength><D:getcontenttype>{}</D:getcontenttype>", it.size, xml_esc(&it.mime))); }
            xml.push_str("</D:prop><D:status>HTTP/1.1 200 OK</D:status></D:propstat></D:response>");
        }
        xml.push_str("</D:multistatus>");
        let hdr = format!("HTTP/1.1 207 Multi-Status\r\nContent-Type: application/xml; charset=utf-8\r\nContent-Length: {}\r\n\r\n", xml.len());
        let _ = stream.write_all(hdr.as_bytes()).await;
        let _ = stream.write_all(xml.as_bytes()).await;
        return;
    }
    let Some(entry) = entries.into_iter().find(|e| !e.is_dir && e.path == req_path) else {
        let _ = stream.write_all(b"HTTP/1.1 404 Not Found\r\nContent-Length: 0\r\n\r\n").await;
        return;
    };
    let mut local = entry.local_path.clone().or_else(|| None);
    if local.is_none() {
        local = state.inner.read().await.file_paths.get(&entry.id).cloned();
    }
    if local.as_ref().map(|p| !std::path::Path::new(p).exists()).unwrap_or(true) {
        let _ = app.emit("webdav-hydrate-file", serde_json::json!({ "id": entry.id, "name": entry.name }));
        for _ in 0..90 {
            let _ = tokio::time::timeout(std::time::Duration::from_millis(500), state.notify.notified()).await;
            if let Some(p) = state.inner.read().await.file_paths.get(&entry.id).cloned() {
                if std::path::Path::new(&p).exists() { local = Some(p); break; }
            }
        }
    }
    let Some(disk_path) = local.filter(|p| std::path::Path::new(p).exists()) else {
        let _ = stream.write_all(b"HTTP/1.1 504 Gateway Timeout\r\nContent-Length: 0\r\n\r\n").await;
        return;
    };
    let Ok(bytes) = tokio::fs::read(&disk_path).await else {
        let _ = stream.write_all(b"HTTP/1.1 500 Internal Server Error\r\nContent-Length: 0\r\n\r\n").await;
        return;
    };
    let total = bytes.len();
    let (status, start, end) = if let Some(r) = range_hdr.and_then(|h| h.strip_prefix("bytes=").map(|s| s.to_string())) {
        let (a, b) = r.split_once('-').unwrap_or(("0", ""));
        let s: usize = a.parse().unwrap_or(0).min(total.saturating_sub(1));
        let e: usize = b.parse().unwrap_or(total.saturating_sub(1)).min(total.saturating_sub(1));
        ("206 Partial Content", s, e)
    } else { ("200 OK", 0, total.saturating_sub(1)) };
    let slice = if total == 0 { &[][..] } else { &bytes[start..=end] };
    let cr = if status.starts_with("206") { format!("Content-Range: bytes {}-{}/{}\r\n", start, end, total) } else { String::new() };
    let hdr = format!("HTTP/1.1 {}\r\nAccept-Ranges: bytes\r\nContent-Type: {}\r\n{}Content-Length: {}\r\n\r\n", status, entry.mime, cr, slice.len());
    let _ = stream.write_all(hdr.as_bytes()).await;
    if method != "HEAD" { let _ = stream.write_all(slice).await; }
}

#[derive(Serialize)]
pub struct WebDavStatus { pub active: bool, pub port: u16, pub target: Option<String>, pub url: Option<String> }

#[tauri::command]
pub async fn webdav_sync_catalog(state: State<'_, WebDavState>, entries: Vec<WebDavEntry>) -> Result<(), String> {
    let mut w = state.inner.write().await;
    for e in &entries { if let Some(lp) = &e.local_path { w.file_paths.insert(e.id.clone(), lp.clone()); } }
    w.entries = entries;
    Ok(())
}

#[tauri::command]
pub async fn webdav_provide_file(state: State<'_, WebDavState>, id: String, local_path: String) -> Result<(), String> {
    state.inner.write().await.file_paths.insert(id, local_path);
    state.notify.notify_waiters();
    Ok(())
}

#[tauri::command]
pub async fn webdav_status(state: State<'_, WebDavState>) -> Result<WebDavStatus, String> {
    let r = state.inner.read().await;
    Ok(WebDavStatus {
        active: r.port > 0 && r.mounted_target.is_some(),
        port: r.port,
        target: r.mounted_target.clone(),
        url: if r.port > 0 { Some(format!("http://127.0.0.1:{}/", r.port)) } else { None },
    })
}

#[tauri::command]
pub async fn webdav_mount_drive(app: AppHandle, state: State<'_, WebDavState>, drive_letter: Option<String>) -> Result<WebDavStatus, String> {
    let mut port = state.inner.read().await.port;
    if port == 0 {
        let listener = TcpListener::bind("127.0.0.1:0").await.map_err(|e| e.to_string())?;
        port = listener.local_addr().map_err(|e| e.to_string())?.port();
        state.inner.write().await.port = port;
        let st = state.inner().clone();
        let ap = app.clone();
        tokio::spawn(async move {
            while let Ok((sock, _)) = listener.accept().await {
                let s = st.clone(); let a = ap.clone();
                tokio::spawn(async move { handle_conn(sock, a, s).await; });
            }
        });
    }
    #[cfg(target_os = "linux")]
    let target = {
        let uri = format!("dav://127.0.0.1:{}/", port);
        let u = uri.clone(); let cmd = tokio::task::spawn_blocking(move || std::process::Command::new("gio").args(["mount", &u]).stdin(std::process::Stdio::null()).output());
        if let Ok(Ok(Ok(out))) = tokio::time::timeout(std::time::Duration::from_secs(6), cmd).await {
            if !out.status.success() {
                let err = String::from_utf8_lossy(&out.stderr).trim().to_string();
                if !err.is_empty() && !err.contains("already mounted") { return Err(err); }
            }
        }
        let _ = std::process::Command::new("xdg-open").arg(&uri).stdin(std::process::Stdio::null()).spawn();
        uri
    };
    #[cfg(target_os = "windows")]
    let target = {
        let ltr = drive_letter.unwrap_or_else(|| "T".into()).trim_end_matches(':').to_uppercase();
        let dev = format!("{}:", ltr);
        let url = format!("http://127.0.0.1:{}/", port);
        let out = std::process::Command::new("net").args(["use", &dev, &url, "/persistent:no"]).output().map_err(|e| e.to_string())?;
        if !out.status.success() { return Err(String::from_utf8_lossy(&out.stderr).to_string()); }
        dev
    };
    #[cfg(target_os = "macos")]
    let target = {
        let url = format!("http://127.0.0.1:{}/", port);
        let script = format!("mount volume \"{}\"", url);
        let out = std::process::Command::new("osascript").args(["-e", &script]).output().map_err(|e| e.to_string())?;
        if !out.status.success() { return Err(String::from_utf8_lossy(&out.stderr).to_string()); }
        url
    };
    #[cfg(not(any(target_os = "linux", target_os = "windows", target_os = "macos")))]
    let target = format!("http://127.0.0.1:{}/", port);
    state.inner.write().await.mounted_target = Some(target.clone());
    Ok(WebDavStatus { active: true, port, target: Some(target), url: Some(format!("http://127.0.0.1:{}/", port)) })
}

#[tauri::command]
pub async fn webdav_unmount_drive(state: State<'_, WebDavState>) -> Result<(), String> {
    let target = state.inner.write().await.mounted_target.take();
    if let Some(t) = target {
        #[cfg(target_os = "linux")]
        { let _ = std::process::Command::new("gio").args(["mount", "-u", &t]).output(); }
        #[cfg(target_os = "windows")]
        { let _ = std::process::Command::new("net").args(["use", &t, "/delete", "/y"]).output(); }
        #[cfg(target_os = "macos")]
        { let _ = std::process::Command::new("umount").args(["/Volumes/127.0.0.1"]).output(); }
    }
    Ok(())
}
