use std::collections::HashMap;

use keyring::Entry;

const SERVICE: &str = "com.melia.app";

/// Single keychain entry holding every secret as JSON: macOS asks for access entry by entry,
/// so one entry means one prompt instead of one per secret.
const ENTRY_NAME: &str = "secrets";

/// Only these keys can be stored.
const SECRET_KEYS: [&str; 4] = ["RADARR_API_KEY", "SONARR_API_KEY", "TMDB_API_KEY", "MEDIA_SERVER_PASSWORD"];

fn open_entry(name: &str) -> Result<Entry, String> {
    Entry::new(SERVICE, name).map_err(|e| e.to_string())
}

/// Parses the stored JSON, keeping only whitelisted keys with non-empty values.
fn parse_secrets(json: &str) -> HashMap<String, String> {
    let parsed: HashMap<String, String> = serde_json::from_str(json).unwrap_or_default();
    filter_secrets(parsed)
}

fn filter_secrets(values: HashMap<String, String>) -> HashMap<String, String> {
    values
        .into_iter()
        .filter(|(key, value)| SECRET_KEYS.contains(&key.as_str()) && !value.is_empty())
        .collect()
}

async fn run_blocking<T, F>(task: F) -> Result<T, String>
where
    T: Send + 'static,
    F: FnOnce() -> Result<T, String> + Send + 'static,
{
    tokio::task::spawn_blocking(task).await.map_err(|e| e.to_string())?
}

/// A refused access is an error, never an empty set: the caller would overwrite the stored secrets.
fn read_entry(entry: &Entry) -> Result<HashMap<String, String>, String> {
    match entry.get_password() {
        Ok(json) => Ok(parse_secrets(&json)),
        Err(keyring::Error::NoEntry) => Ok(HashMap::new()),
        Err(e) => Err(e.to_string()),
    }
}

fn delete_entry(entry: &Entry) -> Result<(), String> {
    match entry.delete_credential() {
        Ok(()) | Err(keyring::Error::NoEntry) => Ok(()),
        Err(e) => Err(e.to_string()),
    }
}

fn write_entry(entry: &Entry, values: HashMap<String, String>) -> Result<(), String> {
    let secrets = filter_secrets(values);
    if secrets.is_empty() {
        return delete_entry(entry);
    }
    let json = serde_json::to_string(&secrets).map_err(|e| e.to_string())?;
    entry.set_password(&json).map_err(|e| e.to_string())
}

fn read_legacy(open: impl Fn(&str) -> Result<Entry, String>) -> Result<HashMap<String, String>, String> {
    let mut found = HashMap::new();
    for key in SECRET_KEYS {
        match open(key)?.get_password() {
            Ok(value) if !value.is_empty() => {
                found.insert(key.to_string(), value);
            }
            Ok(_) | Err(keyring::Error::NoEntry) => {}
            Err(e) => return Err(e.to_string()),
        }
    }
    Ok(found)
}

fn delete_legacy(open: impl Fn(&str) -> Result<Entry, String>) -> Result<(), String> {
    for key in SECRET_KEYS {
        delete_entry(&open(key)?)?;
    }
    Ok(())
}

/// One keychain read for all the secrets.
#[tauri::command]
pub async fn get_secrets() -> Result<HashMap<String, String>, String> {
    run_blocking(|| read_entry(&open_entry(ENTRY_NAME)?)).await
}

/// One keychain write for all the secrets. An empty set removes the entry.
#[tauri::command]
pub async fn set_secrets(values: HashMap<String, String>) -> Result<(), String> {
    run_blocking(move || write_entry(&open_entry(ENTRY_NAME)?, values)).await
}

/// Migration: secrets stored by older versions, one keychain entry per secret.
#[tauri::command]
pub async fn read_legacy_secrets() -> Result<HashMap<String, String>, String> {
    run_blocking(|| read_legacy(open_entry)).await
}

/// Migration: removes the old per-secret entries once their values are in the single entry.
#[tauri::command]
pub async fn delete_legacy_secrets() -> Result<(), String> {
    run_blocking(|| delete_legacy(open_entry)).await
}

#[cfg(test)]
mod tests {
    use super::*;
    use keyring::mock::MockCredential;

    /// In memory only: the tests never reach the keychain of the machine.
    fn mock_entry(stored: Option<&str>) -> Entry {
        let entry = Entry::new_with_credential(Box::new(MockCredential::default()));
        if let Some(value) = stored {
            entry.set_password(value).unwrap();
        }
        entry
    }

    /// The next call on this entry fails, as when the user denies the access prompt.
    fn refuse(entry: &Entry) {
        let mock: &MockCredential = entry.get_credential().downcast_ref().unwrap();
        mock.set_error(keyring::Error::NoStorageAccess("refused".into()));
    }

    fn secrets(pairs: &[(&str, &str)]) -> HashMap<String, String> {
        pairs.iter().map(|(k, v)| (k.to_string(), v.to_string())).collect()
    }

    #[test]
    fn a_missing_entry_is_an_empty_set() {
        assert_eq!(read_entry(&mock_entry(None)), Ok(HashMap::new()));
    }

    #[test]
    fn a_refused_read_is_an_error() {
        let entry = mock_entry(Some(r#"{"RADARR_API_KEY":"a"}"#));
        refuse(&entry);
        assert!(read_entry(&entry).is_err());
        assert_eq!(read_entry(&entry), Ok(secrets(&[("RADARR_API_KEY", "a")])));
    }

    #[test]
    fn a_damaged_entry_reads_as_empty_and_can_be_rewritten() {
        let entry = mock_entry(Some("{ broken"));
        assert_eq!(read_entry(&entry), Ok(HashMap::new()));
        write_entry(&entry, secrets(&[("SONARR_API_KEY", "b")])).unwrap();
        assert_eq!(read_entry(&entry), Ok(secrets(&[("SONARR_API_KEY", "b")])));
    }

    #[test]
    fn writing_an_empty_set_removes_the_entry() {
        let entry = mock_entry(Some(r#"{"RADARR_API_KEY":"a"}"#));
        write_entry(&entry, secrets(&[("RADARR_API_KEY", ""), ("EVIL", "x")])).unwrap();
        assert!(matches!(entry.get_password(), Err(keyring::Error::NoEntry)));
        // Removing what is already gone is not a failure.
        assert_eq!(write_entry(&entry, HashMap::new()), Ok(()));
    }

    #[test]
    fn a_refused_write_or_removal_is_reported() {
        let entry = mock_entry(Some(r#"{"RADARR_API_KEY":"a"}"#));
        refuse(&entry);
        assert!(write_entry(&entry, secrets(&[("RADARR_API_KEY", "new")])).is_err());
        refuse(&entry);
        assert!(write_entry(&entry, HashMap::new()).is_err());
        assert_eq!(read_entry(&entry), Ok(secrets(&[("RADARR_API_KEY", "a")])));
    }

    #[test]
    fn legacy_entries_are_read_one_by_one() {
        let found = read_legacy(|key| {
            Ok(match key {
                "RADARR_API_KEY" => mock_entry(Some("a")),
                "SONARR_API_KEY" => mock_entry(Some("")),
                _ => mock_entry(None),
            })
        });
        assert_eq!(found, Ok(secrets(&[("RADARR_API_KEY", "a")])));
        assert_eq!(delete_legacy(|_| Ok(mock_entry(None))), Ok(()));
    }

    #[test]
    fn a_refused_legacy_entry_fails_the_migration() {
        let locked = |key: &str| {
            let entry = mock_entry(Some("a"));
            if key == "TMDB_API_KEY" {
                refuse(&entry);
            }
            Ok(entry)
        };
        assert!(read_legacy(locked).is_err());
        assert!(delete_legacy(locked).is_err());
    }

    #[test]
    fn keeps_only_whitelisted_keys_with_values() {
        let parsed = parse_secrets(
            r#"{"RADARR_API_KEY":"a","SONARR_API_KEY":"","EVIL":"x","MEDIA_SERVER_PASSWORD":"p"}"#,
        );
        assert_eq!(parsed.len(), 2);
        assert_eq!(parsed.get("RADARR_API_KEY").map(String::as_str), Some("a"));
        assert_eq!(parsed.get("MEDIA_SERVER_PASSWORD").map(String::as_str), Some("p"));
    }

    #[test]
    fn corrupted_json_gives_no_secrets() {
        assert!(parse_secrets("not json").is_empty());
        assert!(parse_secrets(r#"{"RADARR_API_KEY": 42}"#).is_empty());
    }

    #[test]
    fn round_trips_through_json() {
        let values = HashMap::from([
            ("RADARR_API_KEY".to_string(), "clé \"spéciale\" é".to_string()),
            ("SONARR_API_KEY".to_string(), "b".to_string()),
        ]);
        let json = serde_json::to_string(&filter_secrets(values.clone())).unwrap();
        assert_eq!(parse_secrets(&json), values);
    }

    #[test]
    fn the_secrets_stay_far_below_the_windows_entry_limit() {
        let long = "x".repeat(200);
        let values = SECRET_KEYS.iter().map(|k| (k.to_string(), long.clone())).collect();
        let json = serde_json::to_string(&filter_secrets(values)).unwrap();
        assert!(json.len() < 2500);
    }
}
