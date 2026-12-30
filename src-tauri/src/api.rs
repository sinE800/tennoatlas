//! Passerelle HTTP du bureau : liste blanche d'hôtes, cache TTL borné, délai maximal.
//! Les URL peuvent contenir des paramètres : aucune erreur réseau ne relaie l'URL.
//! Les requêtes authentifiées (en-tête Authorization) ne sont jamais mises en cache.

use std::collections::hash_map::DefaultHasher;
use std::collections::HashMap;
use std::hash::{Hash, Hasher};
use std::sync::Mutex;
use std::time::{Duration, Instant};

use base64::engine::general_purpose::STANDARD;
use base64::Engine as _;
use reqwest::header::{HeaderMap, HeaderName, HeaderValue, ACCEPT, CONTENT_TYPE, USER_AGENT};
use reqwest::redirect::Policy;
use reqwest::{Client, Method, Url};
use serde::Serialize;
use tauri::State;

const USER_AGENT_VALUE: &str = "TennoAtlas/0.0.2 (compagnon communautaire Warframe)";
const REQUEST_TIMEOUT: Duration = Duration::from_secs(20);
const CONNECT_TIMEOUT: Duration = Duration::from_secs(8);
const DEFAULT_TTL_SECS: u64 = 60;
const MAX_TTL_SECS: u64 = 86_400;
const MAX_CACHE_ENTRIES: usize = 256;
const MAX_CACHE_BYTES: usize = 64 * 1024 * 1024;
const MAX_SINGLE_CACHE_BYTES: usize = 24 * 1024 * 1024;
const MAX_BODY_BYTES: usize = 65_536;
const MAX_RESPONSE_BYTES: usize = 32 * 1024 * 1024;
const MAX_AUTHORIZATION_LEN: usize = 4096;
const MAX_HEADER_VALUE_LEN: usize = 256;
const MARKET_HOST: &str = "api.warframe.market";

/// Hôtes HTTPS autorisés. Toute autre destination est refusée avant tout appel réseau.
const ALLOWED_HOSTS: [&str; 3] = [
    "api.warframestat.us",
    "api.warframe.market",
    "cdn.jsdelivr.net",
];

/// En-têtes transmis par l'interface. Les autres (cookies, proxy, hôte…) sont ignorés.
const ALLOWED_HEADERS: [&str; 7] = [
    "accept",
    "accept-language",
    "language",
    "platform",
    "crossplay",
    "authorization",
    "content-type",
];

/// En-têtes de réponse recopiés vers l'interface (jamais de cookie ni d'en-tête de proxy).
const FORWARDED_RESPONSE_HEADERS: [&str; 3] = ["authorization", "retry-after", "content-type"];

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct RawApiResponse {
    pub status: u16,
    /// Texte brut pour JSON/texte/XML, base64 pour les contenus binaires.
    pub body: String,
    pub content_type: String,
    pub base64: bool,
    pub from_cache: bool,
    /// En-têtes de réponse sélectionnés, clés en minuscules.
    pub headers: HashMap<String, String>,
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
            "Hôte non autorisé : {host}. Hôtes acceptés : WarframeStatus, Warframe Market et jsDelivr (WFCD)."
        ));
    }
    if let Some(port) = url.port() {
        if port != 443 {
            return Err("Seul le port HTTPS standard (443) est autorisé.".to_string());
        }
    }
    Ok(url)
}

fn parse_method(raw: Option<&str>) -> Result<Method, String> {
    let normalized = raw.unwrap_or("GET").trim().to_ascii_uppercase();
    let method = match normalized.as_str() {
        "GET" => Method::GET,
        "POST" => Method::POST,
        "PUT" => Method::PUT,
        "PATCH" => Method::PATCH,
        "DELETE" => Method::DELETE,
        _ => return Err("Méthode HTTP non autorisée.".to_string()),
    };
    Ok(method)
}

/// Les écritures (et toute méthode autre que GET) sont réservées à Warframe Market.
fn validate_method_for_url(method: &Method, url: &Url) -> Result<(), String> {
    if *method == Method::GET {
        return Ok(());
    }
    let host = url
        .host_str()
        .map(|value| value.to_ascii_lowercase())
        .unwrap_or_default();
    if host != MARKET_HOST {
        return Err("Seul Warframe Market accepte les requêtes d'écriture.".to_string());
    }
    Ok(())
}

fn validate_body(method: &Method, body: Option<String>) -> Result<Option<String>, String> {
    if *method == Method::GET {
        return Ok(None);
    }
    let Some(payload) = body else {
        return Ok(None);
    };
    if payload.len() > MAX_BODY_BYTES {
        return Err("Corps de requête trop volumineux.".to_string());
    }
    Ok(Some(payload))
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
            let max_len = if name == "authorization" {
                MAX_AUTHORIZATION_LEN
            } else {
                MAX_HEADER_VALUE_LEN
            };
            if value.is_empty() || value.len() > max_len || value.contains(['\r', '\n', '\0']) {
                return None;
            }
            if name == "content-type" && !value.to_ascii_lowercase().starts_with("application/json")
            {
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
    // Ne jamais inclure l'URL : elle peut contenir des paramètres sensibles.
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
    method: Option<String>,
    body: Option<String>,
    state: State<'_, ApiState>,
) -> Result<RawApiResponse, String> {
    let parsed = validate_url(&url)?;
    let http_method = parse_method(method.as_deref())?;
    validate_method_for_url(&http_method, &parsed)?;
    let payload = validate_body(&http_method, body)?;
    let mut safe_headers = sanitize_headers(headers);
    // Le jeton Warframe Market n’est envoyé qu’à api.warframe.market.
    let is_market_host = parsed
        .host_str()
        .map(|host| host.eq_ignore_ascii_case(MARKET_HOST))
        .unwrap_or(false);
    if !is_market_host {
        safe_headers.retain(|(name, _)| name != "authorization");
    }
    let has_authorization = safe_headers.iter().any(|(name, _)| name == "authorization");
    let requested_ttl = ttl_seconds.unwrap_or(DEFAULT_TTL_SECS).min(MAX_TTL_SECS);
    // Jamais de cache pour une écriture ou une requête authentifiée.
    let ttl = if http_method == Method::GET && !has_authorization {
        requested_ttl
    } else {
        0
    };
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
    let mut has_content_type = false;
    for (name, value) in &safe_headers {
        let Ok(header_name) = HeaderName::from_bytes(name.as_bytes()) else {
            continue;
        };
        let Ok(header_value) = HeaderValue::from_str(value) else {
            continue;
        };
        if name == "content-type" {
            has_content_type = true;
        }
        request_headers.insert(header_name, header_value);
    }
    if payload.is_some() && !has_content_type {
        request_headers.insert(CONTENT_TYPE, HeaderValue::from_static("application/json"));
    }

    let mut request = state
        .client
        .request(http_method, parsed)
        .headers(request_headers);
    if let Some(data) = payload {
        request = request.body(data);
    }
    let mut response = request
        .send()
        .await
        .map_err(|error| network_error_message(&error))?;

    let status = response.status().as_u16();
    if response
        .content_length()
        .map(|length| length as usize > MAX_RESPONSE_BYTES)
        .unwrap_or(false)
    {
        return Err("Réponse du service distant trop volumineuse.".to_string());
    }
    let response_header = |name: &str| -> Option<String> {
        response
            .headers()
            .get(name)
            .and_then(|value| value.to_str().ok())
            .map(|value| value.trim().to_string())
            .filter(|value| !value.is_empty() && value.len() <= MAX_AUTHORIZATION_LEN)
    };
    let content_type =
        response_header("content-type").unwrap_or_else(|| "application/octet-stream".to_string());
    let mut forwarded_headers = HashMap::new();
    for name in FORWARDED_RESPONSE_HEADERS {
        if let Some(value) = response_header(name) {
            forwarded_headers.insert(name.to_string(), value);
        }
    }

    // Lecture bornée par morceaux : une réponse anormalement grosse n'épuise pas la mémoire.
    let mut bytes: Vec<u8> = Vec::new();
    loop {
        match response.chunk().await {
            Ok(Some(chunk)) => {
                if bytes.len().saturating_add(chunk.len()) > MAX_RESPONSE_BYTES {
                    return Err("Réponse du service distant trop volumineuse.".to_string());
                }
                bytes.extend_from_slice(&chunk);
            }
            Ok(None) => break,
            Err(error) => return Err(network_error_message(&error)),
        }
    }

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
        headers: forwarded_headers,
    };

    // Seules les réponses 2xx des GET non authentifiés sont mises en cache.
    if ttl > 0 && (200..300).contains(&status) {
        store_in_cache(&state, key, &result, ttl);
    }

    Ok(result)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn accepte_les_trois_hotes_https() {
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
    fn autorise_authorization_et_content_type_json() {
        let mut headers = HashMap::new();
        headers.insert("Authorization".to_string(), "Bearer jeton-test".to_string());
        headers.insert(
            "Content-Type".to_string(),
            "application/json; charset=utf-8".to_string(),
        );
        let safe = sanitize_headers(Some(headers));
        assert!(safe.contains(&("authorization".to_string(), "Bearer jeton-test".to_string())));
        assert!(safe
            .iter()
            .any(|(name, value)| name == "content-type" && value.starts_with("application/json")));
    }

    #[test]
    fn refuse_content_type_non_json_et_jeton_trop_long() {
        let mut headers = HashMap::new();
        headers.insert("Content-Type".to_string(), "text/plain".to_string());
        headers.insert(
            "Authorization".to_string(),
            format!("Bearer {}", "x".repeat(5000)),
        );
        headers.insert("Authorization2".to_string(), "Bearer ok".to_string());
        assert!(sanitize_headers(Some(headers)).is_empty());
    }

    #[test]
    fn methodes_et_ecritures_limitees() {
        assert_eq!(parse_method(None).unwrap(), Method::GET);
        assert_eq!(parse_method(Some("post")).unwrap(), Method::POST);
        assert!(parse_method(Some("TRACE")).is_err());
        assert!(parse_method(Some("CONNECT")).is_err());

        let market = Url::parse("https://api.warframe.market/v1/auth/signin").unwrap();
        let status = Url::parse("https://api.warframestat.us/pc/").unwrap();
        assert!(validate_method_for_url(&Method::GET, &status).is_ok());
        assert!(validate_method_for_url(&Method::POST, &market).is_ok());
        assert!(validate_method_for_url(&Method::POST, &status).is_err());
        assert!(validate_method_for_url(&Method::DELETE, &status).is_err());
    }

    #[test]
    fn corps_limite_aux_ecritures_et_a_64_ko() {
        assert_eq!(
            validate_body(&Method::GET, Some("{}".to_string())).unwrap(),
            None
        );
        assert_eq!(
            validate_body(&Method::POST, Some("{\"a\":1}".to_string())).unwrap(),
            Some("{\"a\":1}".to_string())
        );
        let big = "x".repeat(MAX_BODY_BYTES + 1);
        assert!(validate_body(&Method::POST, Some(big)).is_err());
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
