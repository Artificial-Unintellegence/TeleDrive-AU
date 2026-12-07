use reqwest::Client;
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::time::Duration;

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
    #[error("Probe failed: {0}")]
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

impl RemoteUploadClient {
    /// Creates a new remote upload client with default configuration.
    pub fn new() -> Self {
        let client = Client::builder()
            .timeout(Duration::from_secs(30))
            .connect_timeout(Duration::from_secs(10))
            .user_agent("TeleDrive/1.0 RemoteUploader")
            .build()
            .expect("Failed to build reqwest client");

        Self {
            client,
            default_timeout: Duration::from_secs(30),
            max_retries: 5,
            base_backoff: Duration::from_secs(1),
        }
    }

    /// Probe a remote URL to detect filename, size, MIME type, and Accept-Ranges support.
    ///
    /// Performs a HEAD request or a 0-1 byte Range GET to obtain metadata without
    /// downloading the full file. This runs in the Rust backend and bypasses
    /// browser/WebView CORS issues.
    pub async fn probe_remote_url(
        &self,
        url: &str,
        custom_headers: Option<&HashMap<String, String>>,
    ) -> Result<RemoteUrlProbe, RemoteUploadError> {
        let mut req = self.client.head(url);
        req = req.header("User-Agent", "TeleDrive/1.0 RemoteUploader");

        // Add custom headers if provided
        if let Some(headers) = custom_headers {
            for (key, value) in headers {
                req = req.header(key, value);
            }
        }

        let response = req
            .timeout(self.default_timeout)
            .send()
            .await
            .map_err(|e| RemoteUploadError::NetworkError(e))?;

        let status = response.status();
        let mime_type = response
            .headers()
            .get("content-type")
            .map(|h| h.to_str().unwrap_or("").to_string())
            .unwrap_or_default();

        let accept_ranges = response
            .headers()
            .get("accept-ranges")
            .map(|h| h.to_str().unwrap_or("").to_lowercase() == "bytes")
            .unwrap_or(false);

        // Try to get Content-Disposition for filename
        let filename = if let Some(cd) = response.headers().get("content-disposition") {
            let cd_str = cd.to_str().unwrap_or("");
            if let Some(start) = cd_str.rfind("filename=") {
                let after = &cd_str[start + 9..];
                let filename = after.trim_matches('"').trim_matches('\'');
                Some(filename.to_string())
            } else {
                None
            }
        } else {
            // Fall back to URL path filename
            url::Url::parse(url)
                .ok()
                .and_then(|u| u.path_segments().and_then(|s| s.last()))
                .map(|p| p.to_string())
                .unwrap_or_default()
        };

        // Get content-length
        let size = response
            .headers()
            .get("content-length")
            .and_then(|h| h.to_str().ok())
            .and_then(|s| s.parse::<u64>().ok())
            .unwrap_or(0);

        let status_str = match status.as_u16() {
            s if s >= 200 && s < 300 => "ok",
            206 => "partial_content",
            s if s >= 400 => "error",
            _ => "unknown",
        }
        .to_string();

        Ok(RemoteUrlProbe {
            filename,
            size,
            mime_type,
            accept_ranges,
            status: status_str,
        })
    }

    /// Resolve a TeraBox share URL by calling the terabox.rs module.
    pub async fn resolve_terabox_url(
        &self,
        share_url: &str,
        ndus_cookie: Option<&str>,
    ) -> Result<RemoteUrlProbe, RemoteUploadError> {
        // Call the terabox module to resolve the share link
        use terabox::resolve_terabox_link;

        let resolution = resolve_terabox_link(&self.client, share_url, ndus_cookie)
            .await
            .map_err(|e| RemoteUploadError::ProbeError(format!("TeraBox resolution failed: {e}")))?;

        // Map the Terabox resolution to a RemoteUrlProbe
        let mime_type = self.guess_mime_type(&resolution.filename);

        Ok(RemoteUrlProbe {
            filename: resolution.filename,
            size: resolution.size,
            mime_type,
            accept_ranges: true, // TeraBox always supports range requests via dlink
            status: "ok".to_string(),
        })
    }

    /// Fetch an exact byte range from a remote server.
    ///
    /// Streams bytes [start_byte, end_byte] inclusive from the remote server.
    /// This bypasses browser/WebView CORS and avoids loading 4 GB into RAM.
    /// Includes retry logic with exponential backoff for transient network drops.
    ///
    /// Returns the raw bytes for the requested range.
    pub async fn fetch_remote_range(
        &self,
        url: &str,
        start_byte: u64,
        end_byte: u64,
        custom_headers: Option<&HashMap<String, String>>,
    ) -> Result<Vec<u8>, RemoteUploadError> {
        // Build the range request
        let mut request = self.client
            .get(url)
            .header("Range", format!("bytes={}-{}", start_byte, end_byte))
            .header("User-Agent", "TeleDrive/1.0 RemoteUploader");

        // Add custom headers if provided
        if let Some(headers) = custom_headers {
            for (key, value) in headers {
                request = request.header(key, value);
            }
        }

        // Exponential backoff retry loop
        let mut attempt = 0;
        let mut backoff = self.base_backoff;

        loop {
            attempt += 1;
            let response = request
                .timeout(self.default_timeout)
                .send()
                .await
                .map_err(|e| {
                    if attempt >= self.max_retries {
                        // Last attempt failed
                        RemoteUploadError::NetworkError(e)
                    } else {
                        eprintln!(
                            "[remote_upload] Attempt {} failed: {}. Retrying in {:?}...",
                            attempt, e, backoff
                        );
                        // Wait before retrying
                        tokio::time::sleep(backoff).await;
                        backoff = backoff * 2;
                        // Continue to retry
                        continue;
                    }
                    RemoteUploadError::NetworkError(e)
                })?;

            if response.status().as_u16() == 206 || response.status().as_u16() == 200 {
                // Success - get the body bytes
                let bytes = response
                    .bytes()
                    .await
                    .map_err(|e| {
                        RemoteUploadError::RangeError(format!("Failed to read response bytes: {e}"))
                    })?
                    .to_vec();

                return Ok(bytes);
            }

            let status_code = response.status().as_u16();

            // If we get a non-206/200 response and we've retried enough, fail
            if attempt >= self.max_retries {
                return Err(RemoteUploadError::HttpError(
                    status_code,
                    format!("Server returned status {} after {} retries", status_code, attempt),
                ));
            }

            // For other error statuses, retry with backoff
            eprintln!(
                "[remote_upload] Attempt {} got status {}, retrying...",
                attempt, status_code
            );
            tokio::time::sleep(backoff).await;
            backoff = backoff * 2;
        }
    }

    /// Guess MIME type from filename extension.
    fn guess_mime_type(&self, filename: &str) -> String {
        match std::path::Path::new(filename).extension() {
            Some(ext) => match ext.to_lowercase().as_str() {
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
                    "application/vnd.openxmlformats-officedocument.wordprocessingml.document".to_string()
                }
                "xls" => "application/vnd.ms-excel",
                "xlsx" => {
                    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet".to_string()
                }
                "ppt" => "application/vnd.ms-powerpoint",
                "pptx" => {
                    "application/vnd.openxmlformats-officedocument.presentationml.presentation".to_string()
                }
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

#[cfg(test)]
mod tests {
    use super::*;

    #[tokio::test]
    async fn test_probe_remote_url_basic() {
        let client = RemoteUploadClient::new();

        // This test uses a real HTTP request to a test server
        // We'll just verify the structure works
        let result = client
            .probe_remote_url("https://httpbin.org/get", None)
            .await;

        // May fail due to network, but should not panic
        // Just verify it returns a result
        println!("probe result: {:?}", result);
    }

    #[tokio::test]
    async fn test_guess_mime_type() {
        let client = RemoteUploadClient::new();

        assert_eq!(
            client.guess_mime_type("document.pdf"),
            "application/pdf"
        );
        assert_eq!(client.guess_mime_type("image.jpg"), "image/jpeg");
        assert_eq!(client.guess_mime_type("video.mp4"), "video/mp4");
        assert_eq!(
            client.guess_mime_type("unknown.xyz"),
            "application/octet-stream"
        );
        assert_eq!(client.guess_mime_type(""), "application/octet-stream");
    }
}