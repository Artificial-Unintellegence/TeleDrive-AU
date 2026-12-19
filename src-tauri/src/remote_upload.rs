use reqwest::Client;
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::time::Duration;

/// Realistic desktop browser UA used for generic HTTP/HTTPS probing and
/// range streaming (Google Drive, Google Photos, OneDrive, Dropbox URLs).
pub const BROWSER_USER_AGENT: &str = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36";

/// Response structure from probe_remote_url IPC command.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct RemoteUrlProbe {
    /// Final resolved filename (from Content-Disposition or URL path)
    pub filename: String,
    /// Total Content-Length in bytes
    pub size: u64,
    /// MIME type of the remote file
    pub mime_type: String,
    /// Whether the server supports byte-range requests (Accept-Ranges header)
    pub accept_ranges: bool,
    /// Status: "ok", "partial_content", "unsupported", etc.
    pub status: String,
    /// Resolved direct download URL when one was returned by the server.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub direct_url: Option<String>,
    /// Non-fatal warning to show next to the resolved metadata.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub notice: Option<String>,
}

/// Error types for remote URL operations.
#[derive(Debug, thiserror::Error)]
pub enum RemoteUploadError {
    #[error("Network error: {0}")]
    NetworkError(#[from] reqwest::Error),
    #[error("HTTP error {0}: {1}")]
    HttpError(u16, String),
    #[error("URL parsing error: {0}")]
    UrlError(String),
    #[error("Range request failed: {0}")]
    RangeError(String),
    #[error("{0}")]
    ProbeError(String),
}

/// Configuration for the remote upload client.
#[derive(Debug)]
pub struct RemoteUploadClient {
    client: Client,
    default_timeout: Duration,
    max_retries: usize,
    base_backoff: Duration,
}

impl Default for RemoteUploadClient {
    fn default() -> Self {
        Self::new()
    }
}

impl RemoteUploadClient {
    /// Creates a new remote upload client with default configuration.
    pub fn new() -> Self {
        let client = Client::builder()
            .cookie_store(true)
            .timeout(Duration::from_secs(30))
            .connect_timeout(Duration::from_secs(10))
            .redirect(reqwest::redirect::Policy::limited(10))
            .user_agent(BROWSER_USER_AGENT)
            .build()
            .expect("Failed to build reqwest client");

        Self {
            client,
            default_timeout: Duration::from_secs(30),
            max_retries: 5,
            base_backoff: Duration::from_secs(1),
        }
    }

    /// Probe a remote URL to detect filename, size, MIME type, and
    /// Accept-Ranges support. Cloud providers supply their own authenticated
    /// download URLs (e.g. Google Drive `?alt=media`, Graph `/content`,
    /// Dropbox `/files/download`) plus `Authorization: Bearer …` headers.
    pub async fn probe_remote_url(
        &self,
        url: &str,
        custom_headers: Option<&HashMap<String, String>>,
    ) -> Result<RemoteUrlProbe, RemoteUploadError> {
        let url = url.trim();
        if url.is_empty() {
            return Err(RemoteUploadError::UrlError("Link is empty".to_string()));
        }

        match self.probe_headers(url, custom_headers).await {
            Ok(probe) if probe.size > 0 => Ok(probe),
            // Some hosts answer HEAD with no length; a 1-byte range GET is
            // the reliable fallback and also proves range support.
            _ => self.probe_with_range(url, custom_headers).await,
        }
    }

    async fn probe_headers(
        &self,
        url: &str,
        custom_headers: Option<&HashMap<String, String>>,
    ) -> Result<RemoteUrlProbe, RemoteUploadError> {
        let mut req = self.client.head(url).header("User-Agent", BROWSER_USER_AGENT);
        if let Some(headers) = custom_headers {
            for (key, value) in headers {
                req = req.header(key, value);
            }
        }

        let response = req
            .timeout(self.default_timeout)
            .send()
            .await
            .map_err(RemoteUploadError::NetworkError)?;

        let status = response.status();
        if !status.is_success() {
            return Err(RemoteUploadError::HttpError(
                status.as_u16(),
                format!("HEAD request returned {status}"),
            ));
        }

        Ok(self.probe_from_response(url, &response, false))
    }

    async fn probe_with_range(
        &self,
        url: &str,
        custom_headers: Option<&HashMap<String, String>>,
    ) -> Result<RemoteUrlProbe, RemoteUploadError> {
        let mut req = self
            .client
            .get(url)
            .header("Range", "bytes=0-0")
            .header("User-Agent", BROWSER_USER_AGENT);
        if let Some(headers) = custom_headers {
            for (key, value) in headers {
                req = req.header(key, value);
            }
        }

        let response = req
            .timeout(self.default_timeout)
            .send()
            .await
            .map_err(RemoteUploadError::NetworkError)?;

        let status = response.status();
        if !status.is_success() {
            let code = status.as_u16();
            let body = response.text().await.unwrap_or_default();
            return Err(RemoteUploadError::HttpError(code, body));
        }

        Ok(self.probe_from_response(url, &response, true))
    }

    fn probe_from_response(
        &self,
        url: &str,
        response: &reqwest::Response,
        ranged: bool,
    ) -> RemoteUrlProbe {
        let headers = response.headers();

        let mime_type = headers
            .get("content-type")
            .and_then(|value| value.to_str().ok())
            .unwrap_or("")
            .split(';')
            .next()
            .unwrap_or("")
            .trim()
            .to_string();

        let accept_ranges = headers
            .get("accept-ranges")
            .and_then(|value| value.to_str().ok())
            .map(|value| value.eq_ignore_ascii_case("bytes"))
            .unwrap_or(false)
            || headers.contains_key("content-range");

        let filename = headers
            .get("content-disposition")
            .and_then(|value| value.to_str().ok())
            .and_then(filename_from_disposition)
            .unwrap_or_else(|| {
                url::Url::parse(url)
                    .ok()
                    .and_then(|parsed| {
                        parsed
                            .path_segments()
                            .and_then(|segments| segments.last().map(str::to_string))
                    })
                    .filter(|name| !name.is_empty())
                    .unwrap_or_else(|| "download".to_string())
            });

        let size = headers
            .get("content-range")
            .and_then(|value| value.to_str().ok())
            .and_then(total_from_content_range)
            .or_else(|| {
                headers
                    .get("content-length")
                    .and_then(|value| value.to_str().ok())
                    .and_then(|value| value.parse::<u64>().ok())
            })
            .unwrap_or(0);

        let status = if ranged && response.status().as_u16() == 206 {
            "partial_content"
        } else if response.status().is_success() {
            "ok"
        } else {
            "error"
        }
        .to_string();

        RemoteUrlProbe {
            filename,
            size,
            mime_type,
            accept_ranges,
            status,
            direct_url: None,
            notice: None,
        }
    }

    /// Fetch an exact byte range from a remote server for the 2 GiB chunked
    /// Telegram upload pipeline. Custom headers (e.g. provider auth) are
    /// forwarded on every chunk request.
    pub async fn fetch_remote_range(
        &self,
        url: &str,
        start_byte: u64,
        end_byte: u64,
        custom_headers: Option<&HashMap<String, String>>,
    ) -> Result<Vec<u8>, RemoteUploadError> {
        if end_byte < start_byte {
            return Err(RemoteUploadError::RangeError(
                "Range end is before range start".to_string(),
            ));
        }

        let expected = end_byte - start_byte + 1;
        let target = url.to_string();

        let mut attempt = 0usize;
        let mut backoff = self.base_backoff;
        let mut last_error: Option<RemoteUploadError> = None;

        while attempt < self.max_retries {
            attempt += 1;

            let mut request = self
                .client
                .get(&target)
                .header("Range", format!("bytes={start_byte}-{end_byte}"))
                .header("User-Agent", BROWSER_USER_AGENT);

            if let Some(headers) = custom_headers {
                for (key, value) in headers {
                    request = request.header(key, value);
                }
            }

            match request.timeout(self.default_timeout).send().await {
                Ok(response) => {
                    let status = response.status();

                    if status.as_u16() == 206 || status.as_u16() == 200 {
                        // A 200 response is only safe when the server returned
                        // exactly the requested window; otherwise it would mean
                        // the whole file is being downloaded into memory.
                        if status.as_u16() == 200 {
                            if start_byte != 0 {
                                return Err(RemoteUploadError::RangeError(
                                    "Server ignored the Range request; cannot stream this file in chunks"
                                        .to_string(),
                                ));
                            }
                            if let Some(length) = response.content_length() {
                                if length > expected {
                                    return Err(RemoteUploadError::RangeError(
                                        "Server ignored the Range request; cannot stream this file in chunks"
                                            .to_string(),
                                    ));
                                }
                            }
                        }

                        let bytes = response
                            .bytes()
                            .await
                            .map_err(|error| {
                                RemoteUploadError::RangeError(format!(
                                    "Failed to read response bytes: {error}"
                                ))
                            })?
                            .to_vec();

                        if bytes.len() as u64 > expected {
                            return Err(RemoteUploadError::RangeError(
                                "Server returned more bytes than requested".to_string(),
                            ));
                        }

                        return Ok(bytes);
                    }

                    last_error = Some(RemoteUploadError::HttpError(
                        status.as_u16(),
                        format!("Server returned status {status}"),
                    ));
                }
                Err(error) => {
                    last_error = Some(RemoteUploadError::NetworkError(error));
                }
            }

            if attempt < self.max_retries {
                eprintln!(
                    "[remote_upload] Range attempt {attempt} failed, retrying in {:?}",
                    backoff
                );
                tokio::time::sleep(backoff).await;
                backoff = backoff.saturating_mul(2);
            }
        }

        Err(last_error.unwrap_or_else(|| {
            RemoteUploadError::RangeError("Range request failed after retries".to_string())
        }))
    }

    /// Guess MIME type from filename extension.
    pub fn guess_mime_type(&self, filename: &str) -> String {
        match std::path::Path::new(filename).extension() {
            Some(ext) => match ext.to_string_lossy().to_lowercase().as_str() {
                "pdf" => "application/pdf",
                "jpg" | "jpeg" => "image/jpeg",
                "png" => "image/png",
                "gif" => "image/gif",
                "webp" => "image/webp",
                "mp4" => "video/mp4",
                "mkv" => "video/x-matroska",
                "mov" => "video/quicktime",
                "avi" => "video/x-msvideo",
                "mp3" => "audio/mpeg",
                "wav" => "audio/wav",
                "ogg" => "audio/ogg",
                "zip" => "application/zip",
                "tar" => "application/x-tar",
                "gz" => "application/gzip",
                "doc" => "application/msword",
                "docx" => {
                    "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                }
                "xls" => "application/vnd.ms-excel",
                "xlsx" => "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
                "ppt" => "application/vnd.ms-powerpoint",
                "pptx" => "application/vnd.openxmlformats-officedocument.presentationml.presentation",
                "txt" => "text/plain",
                "html" => "text/html",
                "css" => "text/css",
                "js" => "application/javascript",
                "svg" => "image/svg+xml",
                _ => "application/octet-stream",
            }
            .to_string(),
            None => "application/octet-stream".to_string(),
        }
    }
}

fn filename_from_disposition(value: &str) -> Option<String> {
    for key in ["filename*=", "filename="] {
        if let Some(index) = value.find(key) {
            let raw = &value[index + key.len()..];
            let raw = raw.split(';').next().unwrap_or(raw).trim();
            let raw = raw.trim_matches('"').trim_matches('\'');
            let raw = raw.rsplit("''").next().unwrap_or(raw);
            let decoded = percent_decode(raw);
            if !decoded.is_empty() {
                return Some(decoded);
            }
        }
    }
    None
}

fn percent_decode(value: &str) -> String {
    let bytes = value.as_bytes();
    let mut out = Vec::with_capacity(bytes.len());
    let mut index = 0;
    while index < bytes.len() {
        if bytes[index] == b'%' && index + 2 < bytes.len() {
            let hex = &value[index + 1..index + 3];
            if let Ok(byte) = u8::from_str_radix(hex, 16) {
                out.push(byte);
                index += 3;
                continue;
            }
        }
        out.push(bytes[index]);
        index += 1;
    }
    String::from_utf8_lossy(&out).to_string()
}

fn total_from_content_range(value: &str) -> Option<u64> {
    // e.g. "bytes 0-0/5368709120"
    value.rsplit('/').next()?.trim().parse::<u64>().ok()
}

#[tauri::command(rename_all = "snake_case")]
pub async fn probe_remote_url(
    url: String,
    custom_headers: Option<Vec<(String, String)>>,
) -> Result<RemoteUrlProbe, String> {
    let headers: Option<HashMap<String, String>> =
        custom_headers.map(|entries| entries.into_iter().collect());
    RemoteUploadClient::new()
        .probe_remote_url(&url, headers.as_ref())
        .await
        .map_err(|error| error.to_string())
}

#[tauri::command(rename_all = "snake_case")]
pub async fn fetch_remote_range(
    url: String,
    start_byte: u64,
    end_byte: u64,
    headers: Option<Vec<(String, String)>>,
) -> Result<tauri::ipc::Response, String> {
    let headers: Option<HashMap<String, String>> =
        headers.map(|entries| entries.into_iter().collect());
    let bytes = RemoteUploadClient::new()
        .fetch_remote_range(&url, start_byte, end_byte, headers.as_ref())
        .await
        .map_err(|error| error.to_string())?;
    Ok(tauri::ipc::Response::new(bytes))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn guesses_mime_types() {
        let client = RemoteUploadClient::new();
        assert_eq!(client.guess_mime_type("document.pdf"), "application/pdf");
        assert_eq!(client.guess_mime_type("image.jpg"), "image/jpeg");
        assert_eq!(client.guess_mime_type("video.mp4"), "video/mp4");
        assert_eq!(
            client.guess_mime_type("unknown.xyz"),
            "application/octet-stream"
        );
        assert_eq!(client.guess_mime_type(""), "application/octet-stream");
    }

    #[test]
    fn parses_content_disposition() {
        assert_eq!(
            filename_from_disposition("attachment; filename=\"Movie 2024.mkv\"").as_deref(),
            Some("Movie 2024.mkv")
        );
        assert_eq!(
            filename_from_disposition("attachment; filename*=UTF-8''My%20Movie.mp4").as_deref(),
            Some("My Movie.mp4")
        );
    }

    #[test]
    fn parses_content_range_total() {
        assert_eq!(total_from_content_range("bytes 0-0/5368709120"), Some(5_368_709_120));
        assert_eq!(total_from_content_range("bytes */1234"), Some(1234));
        assert_eq!(total_from_content_range("nonsense"), None);
    }
}
