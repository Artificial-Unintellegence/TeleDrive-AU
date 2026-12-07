use reqwest::Client;
use serde::{Deserialize, Serialize};
use std::time::Duration;

/// Structure representing resolved TeraBox share link data.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TeraboxResolution {
    /// Direct download link to the file
    pub dlink: String,
    /// Original filename from the share
    pub filename: String,
    /// File size in bytes
    pub size: u64,
    /// Additional HTTP headers from the response
    #[serde(skip_serializing_if = "Option::is_none")]
    pub headers: Option<Vec<(String, String)>>,
}

/// Error types for TeraBox link resolution.
#[derive(Debug, thiserror::Error)]
pub enum TeraboxError {
    #[error("Link expired or invalid")]
    ExpiredLink,
    #[error("Password protection required")]
    PasswordProtected,
    #[error("Failed to extract TeraBox parameters: {0}")]
    ExtractionError(String),
    #[error("Network error: {0}")]
    NetworkError(#[from] reqwest::Error),
    #[error("HTTP error {0}: {1}")]
    HttpError(u16, String),
}

/// Configuration for TeraBox API requests.
#[derive(Debug)]
pub struct TeraboxClient {
    client: Client,
    default_timeout: Duration,
}

impl TeraboxClient {
    /// Creates a new TeraBox client with default configuration.
    pub fn new() -> Self {
        let client = Client::builder()
            .timeout(Duration::from_secs(30))
            .connect_timeout(Duration::from_secs(10))
            .user_agent("Mozilla/5.0 netdisk")
            .build()
            .expect("Failed to build reqwest client");

        Self {
            client,
            default_timeout: Duration::from_secs(30),
        }
    }

    /// Resolve a TeraBox share link to get direct download info.
    ///
    /// # Arguments
    /// * `share_url` - The TeraBox share URL (e.g., from terabox.com, 1024terabox.com, etc.)
    /// * `ndus_cookie` - Optional ndus cookie for authentication; if the link requires
    ///   a fresh ndus cookie, this will be returned in the error so the UI can prompt the user.
    pub async fn resolve_terabox_link(
        &self,
        share_url: &str,
        ndus_cookie: Option<&str>,
    ) -> Result<TeraboxResolution, TeraboxError> {
        let share_url = share_url.trim();

        // Normalize the share URL to terabox.com format if needed
        let normalized_url = self.normalize_terabox_url(share_url).map_err(|e| {
            TeraboxError::ExtractionError(format!("URL normalization failed: {e}"))
        })?;

        // Step 1: Fetch the share page to extract jsToken, dp-logid, shareid, uk, fs_id
        let page_html = self.fetch_share_page(&normalized_url, ndus_cookie).await?;

        // Step 2: Extract required parameters from the page HTML/JS
        let (js_token, dp_logid, share_id, uk, fs_id) =
            self.extract_terabox_params(&page_html).ok_or_else(|| {
                TeraboxError::ExtractionError("Failed to extract TeraBox parameters from share page".to_string())
            })?;

        // Step 3: Query /share/list endpoint to get file info
        let list_response = self.query_share_list(&share_id, &uk, &fs_id, ndus_cookie).await?;

        // Step 4: Extract the first file's dlink, filename, and size from the list response
        let file_info = self.extract_file_from_list(&list_response).ok_or_else(|| {
            TeraboxError::ExtractionError("No files found in TeraBox share link".to_string())
        })?;

        // Step 5: Query /share/download endpoint to get the final dlink
        let dlink = self.query_share_download(&share_id, &uk, &fs_id, ndus_cookie).await?;

        Ok(TeraboxResolution {
            dlink,
            filename: file_info.filename,
            size: file_info.size,
            headers: file_info.headers,
        })
    }

    /// Normalize various TeraBox domain URLs to a consistent format.
    fn normalize_terabox_url(&self, url: &str) -> Result<String, String> {
        let url = url.trim();

        // Parse the URL
        let parsed = url::Url::parse(url).map_err(|e| format!("Invalid URL: {e}"))?;

        let host = parsed.host_str().unwrap_or("").to_lowercase();

        // Match various TeraBox domains
        let normalized = match host.as_str() {
            "terabox.com" | "www.terabox.com" => format!("{}://{}", parsed.scheme(), parsed.host()),
            "1024terabox.com" | "www.1024terabox.com" => {
                format!("{}://{}", parsed.scheme(), parsed.host())
            }
            "teraboxapp.com" | "www.teraboxapp.com" => {
                format!("{}://{}", parsed.scheme(), parsed.host())
            }
            "teraboxlink.com" | "www.teraboxlink.com" => {
                format!("{}://{}", parsed.scheme(), parsed.host())
            }
            "freeterabox.com" | "www.freeterabox.com" => {
                format!("{}://{}", parsed.scheme(), parsed.host())
            }
            _ => url.to_string(), // Return as-is if not a known domain
        };

        Ok(normalized)
    }

    /// Fetch the share page HTML with proper User-Agent and optional Cookie.
    async fn fetch_share_page(
        &self,
        share_url: &str,
        ndus_cookie: Option<&str>,
    ) -> Result<String, TeraboxError> {
        let mut req = self.client.get(share_url);

        // Set User-Agent as required by TeraBox
        req = req.header("User-Agent", "netdisk");

        // Set ndus cookie if provided
        if let Some(cookie) = ndus_cookie {
            req = req.header("Cookie", format!("ndus={cookie}; browserid=\"\""));
        }

        let response = req
            .timeout(self.default_timeout)
            .send()
            .await
            .map_err(|e| TeraboxError::NetworkError(e))?;

        if !response.status().is_success() {
            let status = response.status().as_u16();
            let text = response.text().await.map_err(|e| {
                TeraboxError::HttpError(status, format!("Failed to read response: {e}"))
})?;
            // Check for common TeraBox error patterns
            if text.to_lowercase().contains("expire") || text.to_lowercase().contains("invalid") {
                return Err(TeraboxError::ExpiredLink);
            }
            if text.to_lowercase().contains("password") || text.to_lowercase().contains("pwd") {
                return Err(TeraboxError::PasswordProtected);
            }
            return Err(TeraboxError::HttpError(status, text));
        }

        let html = response.text().await.map_err(|e| {
            TeraboxError::NetworkError(e)
        })?;

        Ok(html)
    }

    /// Extract jsToken, dp-logid, shareid, uk, and fs_id from the share page HTML.
    fn extract_terabox_params(&self, html: &str) -> Option<(String, String, String, String, String)> {
        // TeraBox embeds these parameters in the page source via JavaScript variables
        // or hidden form fields. We need to extract them using regex.

        // Try to find jsToken
        let js_token = regex_for(&html, r#"jsToken\s*[:=]\s*["']?([^"',&\s]+)["']?"#)?;

        // Try to find dp-logid
        let dp_logid = regex_for(&html, r#"dp-logid\s*[:=]\s*["']?([^"',&\s]+)["']?"#)?;

        // Try to find shareid
        let share_id = regex_for(&html, r#"shareid\s*[:=]\s*["']?([^"',&\s]+)["']?"#)?;

        // Try to find uk
        let uk = regex_for(&html, r#"uk\s*[:=]\s*["']?([^"',&\s]+)["']?"#)?;

        // Try to find fs_id
        let fs_id = regex_for(&html, r#"fs_id\s*[:=]\s*["']?([^"',&\s]+)["']?"#)?;

        // All parameters must be present
        Some((js_token?, dp_logid?, share_id?, uk?, fs_id?))
    }
}

/// Helper: extract the first match of a regex pattern from text, returning the captured group.
fn regex_for(text: &str, pattern: &str) -> Option<String> {
    let re = regex::Regex::new(pattern).ok()?;
    let caps = re.captures(text)?;
    caps.get(1).map(|m| m.as_str().to_string())
}

/// Structure for file info extracted from /share/list response.
#[derive(Debug, Clone, Serialize, Deserialize)]
struct ShareListFile {
    /// Direct download link
    #[serde(rename = "dlink")]
    pub dlink: String,
    /// File name
    pub filename: String,
    /// File size in bytes
    #[serde(rename = "size")]
    pub file_size: u64,
    /// Headers
    #[serde(skip_serializing_if = "Option::is_none")]
    pub headers: Option<Vec<(String, String)>>,
}

/// Query the /share/list endpoint to get file information from a TeraBox share.
async fn query_share_list(
    client: &Client,
    share_id: &str,
    uk: &str,
    fs_id: &str,
    ndus_cookie: Option<&str>,
) -> Result<Vec<ShareListFile>, TeraboxError> {
    let mut req = client.get("https://terabox.com/share/list");

    // Set required headers
    req = req.query(&[
        ("shareid", share_id),
        ("uk", uk),
        ("fs_id", fs_id),
    ]);

    if let Some(cookie) = ndus_cookie {
        req = req.header("Cookie", format!("ndus={cookie}; browserid=\"\""));
    }

    req = req.header("User-Agent", "netdisk");

    let response = req
        .timeout(Duration::from_secs(30))
        .send()
        .await
        .map_err(|e| TeraboxError::NetworkError(e))?;

    if !response.status().is_success() {
        let status = response.status().as_u16();
        let text = response.text().await.map_err(|e| {
            TeraboxError::HttpError(status, format!("Failed to read response: {e}")
        })?;
        return Err(TeraboxError::HttpError(status, text));
    }

    let list_data: serde_json::Value = response
        .json()
        .await
        .map_err(|e| TeraboxError::NetworkError(e))?;

    // Parse the response structure - TeraBox's /share/list returns a JSON with file info
    // The exact structure may vary, but we try to extract files from common patterns
    let files = if let Some(aria) = list_data.get("list").and_then(|l| l.as_array()) {
        aria
    } else if let Some(aria) = list_data.get("file_list").and_then(|l| l.as_array()) {
        aria
    } else {
        // Try to find any array field that looks like files
        let mut found = Vec::new();
        if let Some(arr) = list_data.as_array() {
            for item in arr {
                if item.is_object() {
                    found.push(item.clone());
                }
            }
        }
        found
    };

    let mut result = Vec::new();
    for file_entry in &files {
        let filename = file_entry
            .get("name")
            .and_then(|n| n.as_str())
            .unwrap_or("unknown")
            .to_string();
        let size = file_entry
            .get("size")
            .and_then(|s| s.as_u64())
            .unwrap_or(0);
        let dlink = file_entry
            .get("dlink")
            .and_then(|d| d.as_str())
            .unwrap_or("")
            .to_string();

        result.push(ShareListFile {
            dlink,
            filename,
            file_size: size,
            headers: None,
        });
    }

    Ok(result)
}

/// Query the /share/download endpoint to get the final direct download link.
async fn query_share_download(
    client: &Client,
    share_id: &str,
    uk: &str,
    fs_id: &str,
    ndus_cookie: Option<&str>,
) -> Result<String, TeraboxError> {
    let mut req = client.get("https://terabox.com/share/download");

    // Set required query parameters
    req = req.query(&[
        ("shareid", share_id),
        ("uk", uk),
        ("fs_id", fs_id),
    ]);

    if let Some(cookie) = ndus_cookie {
        req = req.header("Cookie", format!("ndus={cookie}; browserid=\"\""));
    }

    req = req.header("User-Agent", "netdisk");

    let response = req
        .timeout(Duration::from_secs(60))
        .send()
        .await
        .map_err(|e| TeraboxError::NetworkError(e))?;

    if !response.status().is_success() {
        let status = response.status().as_u16();
        let text = response.text().await.map_err(|e| {
            TeraboxError::HttpError(status, format!("Failed to read response: {e}")
        })?;
        return Err(TeraboxError::HttpError(status, text));
    }

    // The download endpoint may redirect or return JSON with the dlink
    let headers = response.headers().clone();
    let location = response
        .headers()
        .get("location")
        .map(|h| h.to_str().unwrap_or("").to_string())
        .unwrap_or_default();

    if !location.is_empty() {
        return Ok(location);
    }

    // Try to parse JSON response for dlink
    let json: serde_json::Value = response
        .json()
        .await
        .map_err(|e| TeraboxError::NetworkError(e))?;

    json.get("dlink")
        .and_then(|d| d.as_str())
        .map(|s| s.to_string())
        .ok_or_else(|| TeraboxError::ExtractionError("No dlink found in download response".to_string()))
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::net::TcpListener;
    use std::net::TcpStream;
    use std::io::Write;

    #[test]
    fn test_regex_for_basic() {
        let text = "jsToken = \"abc123def456\"";
        let result = regex_for(text, r#"jsToken\s*[:=]\s*["']?([^"',&\s]+)["']?"#);
        assert_eq!(result, Some("abc123def456".to_string()));
    }

    #[test]
    fn test_regex_for_no_match() {
        let text = "no jsToken here";
        let result = regex_for(text, r#"jsToken\s*[:=]\s*["']?([^"',&\s]+)["']?"#);
        assert!(result.is_none());
    }

    #[test]
    fn test_extract_terabox_params_all_present() {
        let html = r#"jsToken = "token123";
dp-logid = "dp456";
shareid = "share789";
uk = "uk012";
fs_id = "fs345";"#;
        let result = extract_terabox_params(html);
        assert!(result.is_some());
        let (js, dp, share, uk, fs) = result.unwrap();
        assert_eq!(js, "token123");
        assert_eq!(dp, "dp456");
        assert_eq!(share, "share789");
        assert_eq!(uk, "uk012");
        assert_eq!(fs, "fs345");
    }

    #[test]
    fn test_extract_terabox_params_missing() {
        let html = r#"jsToken = "token123";
dp-logid = "dp456";"#;
        let result = extract_terabox_params(html);
        assert!(result.is_none());
    }
}