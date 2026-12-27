//! Passerelle HTTP du bureau : liste blanche d'hôtes, cache TTL borné, délai maximal.
//! Le jeton public AlecaFrame peut apparaître dans l'URL : aucune erreur réseau ne relaie l'URL.

use std::collections::hash_map::DefaultHasher;
use std::collections::HashMap;
use std::hash::{Hash, Hasher};
use std::sync::Mutex;
use std::time::{Duration, Instant};

use base64::engine::general_purpose::STANDARD;
use base64::Engine as _;
use reqwest::header::{HeaderMap, HeaderName, HeaderValue, ACCEPT, CONTENT_TYPE, USER_AGENT};
use reqwest::redirect::Policy;
use reqwest::{Client, Url};
use serde::Serialize;
use tauri::State;

const USER_AGENT_VALUE: &str = "TennoScope/0.1 (compagnon communautaire Warframe)";
const REQUEST_TIMEOUT: Duration = Duration::from_secs(20);
const CONNECT_TIMEOUT: Duration = Duration::from_secs(8);
const DEFAULT_TTL_SECS: u64 = 60;
const MAX_TTL_SECS: u64 = 86_400;
const MAX_CACHE_ENTRIES: usize = 256;
const MAX_CACHE_BYTES: usize = 64 * 1024 * 1024;
const MAX_SINGLE_CACHE_BYTES: usize = 24 * 1024 * 1024;

/// Hôtes HTTPS autorisés. Toute autre destination est refusée avant tout appel réseau.
const ALLOWED_HOSTS: [&str; 4] = [
    "api.warframestat.us",
    "api.warframe.market",
    "stats.alecaframe.com",
    "cdn.jsdelivr.net",
];

/// En-têtes transmis par l'interface. Les autres (cookies, proxy, hôte…) sont ignorés.
const ALLOWED_HEADERS: [&str; 5] = [
    "accept",
    "accept-language",
    "language",
    "platform",
    "crossplay",
];

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct RawApiResponse {
    pub status: u16,
    /// Texte brut pour JSON/texte/XML, base64 pour les contenus binaires.
    pub body: String,
    pub content_type: String,
    pub base64: bool,
    pub from_cache: bool,
}

struct CacheEntry {
    response: RawApiResponse,
    expires_at: Instant,
    stored_at: Instant,
    size: usize,
}

pub struct ApiState {
    client: Client,
    cache: Mutex<HashMap<String, CacheEntry>>,
}

impl ApiState {
    pub fn new() -> Result<Self, String> {
        // Les plateformes non-PC de WarframeStatus redirigent (301) vers /pc/.
        // On suit uniquement les redirections HTTPS vers un hôte de la liste blanche.
        let client = Client::builder()
            .timeout(REQUEST_TIMEOUT)
            .connect_timeout(CONNECT_TIMEOUT)
            .redirect(Policy::custom(|attempt| {
                if attempt.previous().len() >= 3 {
                    return attempt.stop();
                }
                let url = attempt.url();
                let host_allowed = url
                    .host_str()
                    .map(|host| ALLOWED_HOSTS.contains(&host.to_ascii_lowercase().as_str()))
                    .unwrap_or(false);
                let port_allowed = url.port().map(|port| port == 443).unwrap_or(true);
                if url.scheme() == "https" && host_allowed && port_allowed {
                    attempt.follow()
                } else {
                    attempt.stop()
                }
            }))
            .user_agent(USER_AGENT_VALUE)
            .build()
            .map_err(|_| "Impossible d'initialiser le client HTTP du bureau.".to_string())?;
        Ok(Self {
            client,
            cache: Mutex::new(HashMap::new()),
        })
    }
}

fn validate_url(raw: &str) -> Result<Url, String> {
    let url = Url::parse(raw.trim()).map_err(|_| "URL invalide.".to_string())?;
    if url.scheme() != "https" {
        return Err("Seules les URL HTTPS sont autorisées.".to_string());
    }
    if !url.username().is_empty() || url.password().is_some() {
        return Err("Les URL avec identifiants intégrés sont refusées.".to_string());
    }
    let host = url
        .host_str()
        .ok_or_else(|| "URL sans hôte.".to_string())?
        .to_ascii_lowercase();
    if !ALLOWED_HOSTS.contains(&host.as_str()) {
        return Err(format!(
            "Hôte non autorisé : {host}. Hôtes acceptés : WarframeStatus, Warframe Market, AlecaFrame Stats et jsDelivr (WFCD)."
        ));
    }
    if let Some(port) = url.port() {
        if port != 443 {
            return Err("Seul le port HTTPS standard (443) est autorisé.".to_string());
        }
    }
    Ok(url)
}

fn sanitize_headers(input: Option<HashMap<String, String>>) -> Vec<(String, String)> {
    let mut entries: Vec<(String, String)> = input
        .unwrap_or_default()
        .into_iter()
        .filter_map(|(key, value)| {
            let name = key.trim().to_ascii_lowercase();
            let value = value.trim().to_string();
            if !ALLOWED_HEADERS.contains(&name.as_str()) {
                return None;
            }
            if value.is_empty() || value.len() > 256 || value.contains(['\r', '\n', '\0']) {
                return None;
            }
            Some((name, value))
        })
        .collect();
    entries.sort();
    entries.dedup_by(|a, b| a.0 == b.0);
    entries
}

fn cache_key(url: &str, headers: &[(String, String)]) -> String {
    let mut hasher = DefaultHasher::new();
    url.hash(&mut hasher);
    for (name, value) in headers {
        name.hash(&mut hasher);
        value.hash(&mut hasher);
    }
    format!("{:016x}", hasher.finish())
}

fn is_textual(content_type: &str) -> bool {
    let lower = content_type.to_ascii_lowercase();
    lower.starts_with("text/")
        || lower.contains("json")
        || lower.contains("xml")
        || lower.contains("javascript")
        || lower.contains("ecmascript")
        || lower.contains("x-www-form-urlencoded")
}

fn network_error_message(error: &reqwest::Error) -> String {
    // Ne jamais inclure l'URL : un jeton public peut y figurer.
    if error.is_timeout() {
        "Délai dépassé : le service distant n'a pas répondu à temps.".to_string()
    } else if error.is_connect() {
        "Connexion impossible au service distant. Vérifiez votre accès Internet.".to_string()
    } else if error.is_body() || error.is_decode() {
        "La réponse du service distant est illisible.".to_string()
    } else {
        "Échec de la requête réseau.".to_string()
    }
}

fn store_in_cache(state: &ApiState, key: String, response: &RawApiResponse, ttl_secs: u64) {
    let size = response.body.len();
    if size == 0 || size > MAX_SINGLE_CACHE_BYTES {
        return;
    }
    let Ok(mut cache) = state.cache.lock() else {
        return;
    };
    let now = Instant::now();
    cache.retain(|_, entry| entry.expires_at > now);

    let mut total_bytes: usize = cache.values().map(|entry| entry.size).sum();
    while cache.len() >= MAX_CACHE_ENTRIES || total_bytes.saturating_add(size) > MAX_CACHE_BYTES {
        let Some(oldest_key) = cache
            .iter()
            .min_by_key(|(_, entry)| entry.stored_at)
            .map(|(entry_key, _)| entry_key.clone())
        else {
            break;
        };
        if let Some(removed) = cache.remove(&oldest_key) {
            total_bytes = total_bytes.saturating_sub(removed.size);
        }
    }

    cache.insert(
        key,
        CacheEntry {
            response: response.clone(),
            expires_at: now + Duration::from_secs(ttl_secs),
            stored_at: now,
            size,
        },
    );
}

#[tauri::command]
pub async fn api_fetch(
    url: String,
    headers: Option<HashMap<String, String>>,
    ttl_seconds: Option<u64>,
    state: State<'_, ApiState>,
) -> Result<RawApiResponse, String> {
    let parsed = validate_url(&url)?;
    let safe_headers = sanitize_headers(headers);
    let ttl = ttl_seconds.unwrap_or(DEFAULT_TTL_SECS).min(MAX_TTL_SECS);
    let key = cache_key(parsed.as_str(), &safe_headers);

    if ttl > 0 {
        if let Ok(mut cache) = state.cache.lock() {
            let now = Instant::now();
            if let Some(entry) = cache.get(&key) {
                if entry.expires_at > now {
                    let mut response = entry.response.clone();
                    response.from_cache = true;
                    return Ok(response);
                }
            }
            cache.remove(&key);
        }
    }

    let mut request_headers = HeaderMap::new();
    request_headers.insert(ACCEPT, HeaderValue::from_static("application/json"));
    request_headers.insert(USER_AGENT, HeaderValue::from_static(USER_AGENT_VALUE));
    for (name, value) in &safe_headers {
        let Ok(header_name) = HeaderName::from_bytes(name.as_bytes()) else {
            continue;
        };
        let Ok(header_value) = HeaderValue::from_str(value) else {
            continue;
        };
        request_headers.insert(header_name, header_value);
    }

    let response = state
        .client
        .get(parsed)
        .headers(request_headers)
        .send()
        .await
        .map_err(|error| network_error_message(&error))?;

    let status = response.status().as_u16();
    let content_type = response
        .headers()
        .get(CONTENT_TYPE)
        .and_then(|value| value.to_str().ok())
        .unwrap_or("application/octet-stream")
        .to_string();

    let bytes = response
        .bytes()
        .await
        .map_err(|error| network_error_message(&error))?;

    let textual = is_textual(&content_type);
    let (body, base64) = if textual {
        (String::from_utf8_lossy(&bytes).into_owned(), false)
    } else {
        (STANDARD.encode(&bytes), true)
    };

    let result = RawApiResponse {
        status,
        body,
        content_type,
        base64,
        from_cache: false,
    };

    // Seules les réponses 2xx sont mises en cache ; les erreurs (jeton invalide, 429…) restent relançables.
    if ttl > 0 && (200..300).contains(&status) {
        store_in_cache(&state, key, &result, ttl);
    }

    Ok(result)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn accepte_les_quatre_hotes_https() {
        for host in ALLOWED_HOSTS {
            let url = format!("https://{host}/chemin?x=1");
            assert!(validate_url(&url).is_ok(), "{host} devrait être accepté");
        }
    }

    #[test]
    fn refuse_http_les_autres_hotes_et_les_identifiants() {
        assert!(validate_url("http://api.warframestat.us/pc/").is_err());
        assert!(validate_url("https://evil.example/pc/").is_err());
        assert!(validate_url("https://user:pass@api.warframestat.us/pc/").is_err());
        assert!(validate_url("https://api.warframestat.us:8443/pc/").is_err());
        assert!(validate_url("https://api.warframestat.us.evil.example/pc/").is_err());
        assert!(validate_url("javascript:alert(1)").is_err());
        assert!(validate_url("https://api.warframestat.us:443/pc/").is_ok());
    }

    #[test]
    fn filtre_les_en_tetes() {
        let mut headers = HashMap::new();
        headers.insert("Language".to_string(), "fr".to_string());
        headers.insert("Cookie".to_string(), "secret=1".to_string());
        headers.insert("X-Forwarded-For".to_string(), "127.0.0.1".to_string());
        headers.insert("Accept".to_string(), "application/json\r\nX: y".to_string());
        let safe = sanitize_headers(Some(headers));
        assert_eq!(safe, vec![("language".to_string(), "fr".to_string())]);
    }

    #[test]
    fn detecte_les_types_textuels() {
        assert!(is_textual("application/json; charset=utf-8"));
        assert!(is_textual("application/problem+json"));
        assert!(is_textual("text/plain"));
        assert!(!is_textual("application/octet-stream"));
        assert!(!is_textual("image/png"));
    }
}
