//! Remembers which version of a server file each local file was downloaded from, so that a resume
//! never appends the end of a replaced file to the beginning of the old one.
//! Kept in the app data folder: nothing extra appears next to the downloads.

use std::collections::HashMap;
use std::path::{Path, PathBuf};
use std::sync::{Mutex, MutexGuard, PoisonError};

use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Manager};

use super::system::canonicalize_lenient;

/// Several downloads update the same file in parallel.
static LOCK: Mutex<()> = Mutex::new(());

#[derive(Serialize, Deserialize, Clone, Debug, Default, PartialEq)]
pub struct RemoteIdentity {
    pub etag: Option<String>,
    pub last_modified: Option<String>,
    /// Size of the whole file on the server.
    pub size: Option<u64>,
}

impl RemoteIdentity {
    /// `If-Range` value: a weak ETag is not allowed there.
    pub fn if_range(&self) -> Option<&str> {
        self.etag
            .as_deref()
            .filter(|etag| !etag.starts_with("W/"))
            .or(self.last_modified.as_deref())
    }

    /// True when a response announces a validator that differs from the remembered one.
    pub fn contradicts(&self, response: &RemoteIdentity) -> bool {
        let differs = |known: &Option<String>, seen: &Option<String>| {
            matches!((known, seen), (Some(a), Some(b)) if a != b)
        };
        differs(&self.etag, &response.etag) || differs(&self.last_modified, &response.last_modified)
    }
}

pub type Identities = HashMap<String, RemoteIdentity>;

/// Same key whether the path comes from the downloader, the folder scan or a delete request.
pub fn identity_key(path: &Path) -> String {
    canonicalize_lenient(path).to_string_lossy().into_owned()
}

#[derive(Clone)]
pub struct ResumeStore {
    /// `None` when the app data folder is unknown: every file is then of unknown origin.
    file: Option<PathBuf>,
}

impl ResumeStore {
    pub fn new(file: Option<PathBuf>) -> Self {
        Self { file }
    }

    pub fn for_app(app: &AppHandle) -> Self {
        Self::new(app.path().app_data_dir().ok().map(|dir| dir.join("downloads.json")))
    }

    /// A missing or corrupted file reads as empty.
    pub fn load(&self) -> Identities {
        let _lock = lock();
        self.read()
    }

    pub fn get(&self, path: &Path) -> Option<RemoteIdentity> {
        self.load().remove(&identity_key(path))
    }

    pub fn set(&self, path: &Path, identity: RemoteIdentity) {
        let key = identity_key(path);
        self.update(|entries| {
            entries.insert(key, identity);
            true
        });
    }

    pub fn remove(&self, path: &Path) {
        let key = identity_key(path);
        self.update(|entries| entries.remove(&key).is_some());
    }

    /// Best effort: losing an entry only means that a later resume starts over.
    fn update(&self, change: impl FnOnce(&mut Identities) -> bool) {
        let Some(file) = &self.file else { return };
        let _lock = lock();
        let mut entries = self.read();
        if !change(&mut entries) {
            return;
        }
        let Ok(json) = serde_json::to_vec(&entries) else { return };
        if let Some(parent) = file.parent() {
            let _ = std::fs::create_dir_all(parent);
        }
        let temporary = file.with_extension("json.tmp");
        if std::fs::write(&temporary, json).is_ok() {
            let _ = std::fs::rename(&temporary, file);
        }
    }

    fn read(&self) -> Identities {
        self.file
            .as_ref()
            .and_then(|file| std::fs::read(file).ok())
            .and_then(|bytes| serde_json::from_slice(&bytes).ok())
            .unwrap_or_default()
    }
}

fn lock() -> MutexGuard<'static, ()> {
    LOCK.lock().unwrap_or_else(PoisonError::into_inner)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn identity(etag: &str) -> RemoteIdentity {
        RemoteIdentity {
            etag: Some(etag.to_string()),
            last_modified: Some("Mon, 01 Jan 2024 00:00:00 GMT".to_string()),
            size: Some(10),
        }
    }

    #[test]
    fn stores_removes_and_survives_corruption() {
        let dir = std::env::temp_dir().join(format!("melia-resume-{}", std::process::id()));
        let store = ResumeStore::new(Some(dir.join("downloads.json")));
        let first = dir.join("a.mkv");
        let second = dir.join("b.mkv");

        store.set(&first, identity("\"a\""));
        store.set(&second, identity("\"b\""));
        assert_eq!(store.get(&first), Some(identity("\"a\"")));
        store.remove(&first);
        assert_eq!(store.get(&first), None);
        assert_eq!(store.get(&second), Some(identity("\"b\"")));

        std::fs::write(dir.join("downloads.json"), "{ broken").unwrap();
        assert_eq!(store.get(&second), None);
        store.set(&first, identity("\"c\""));
        assert_eq!(store.get(&first), Some(identity("\"c\"")));
        std::fs::remove_dir_all(dir).unwrap();
    }

    #[test]
    fn weak_etags_are_never_sent_in_if_range() {
        assert_eq!(identity("\"a\"").if_range(), Some("\"a\""));
        assert_eq!(identity("W/\"a\"").if_range(), Some("Mon, 01 Jan 2024 00:00:00 GMT"));
        let weak_only = RemoteIdentity {
            etag: Some("W/\"a\"".to_string()),
            ..Default::default()
        };
        assert_eq!(weak_only.if_range(), None);
    }
}
