//! Per-user preferences (as opposed to per-board settings, which live in the
//! `.turtle` file). Stored as JSON in the platform's config directory, e.g.
//! `~/.config/com.kumuthu.turtleslate/preferences.json` on Linux.

use std::{fs, path::PathBuf, sync::Mutex};

use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Emitter, Manager, State};

pub const MIN_ZOOM: f64 = 0.5;
pub const MAX_ZOOM: f64 = 2.0;

/// Sent to every window when a preference changes, so all open boards update.
const CHANGED_EVENT: &str = "preferences-changed";

#[derive(Serialize, Deserialize, Clone, Debug, PartialEq)]
#[serde(default, rename_all = "camelCase")]
pub struct Preferences {
    /// Zoom factor of the board area (columns, cards and the card form).
    pub zoom: f64,
}

impl Default for Preferences {
    fn default() -> Self {
        Self { zoom: 1.0 }
    }
}

/// Serialises read-modify-write cycles of the preferences file.
#[derive(Default)]
pub struct PreferencesLock(Mutex<()>);

fn file(app: &AppHandle) -> Result<PathBuf, String> {
    Ok(app
        .path()
        .app_config_dir()
        .map_err(|e| e.to_string())?
        .join("preferences.json"))
}

fn load(app: &AppHandle) -> Preferences {
    let Ok(path) = file(app) else {
        return Preferences::default();
    };
    // A missing or unreadable file just means "use the defaults".
    let mut prefs: Preferences = fs::read_to_string(path)
        .ok()
        .and_then(|text| serde_json::from_str(&text).ok())
        .unwrap_or_default();
    if !prefs.zoom.is_finite() {
        prefs.zoom = 1.0;
    }
    prefs.zoom = prefs.zoom.clamp(MIN_ZOOM, MAX_ZOOM);
    prefs
}

fn save(app: &AppHandle, prefs: &Preferences) -> Result<(), String> {
    let path = file(app)?;
    if let Some(dir) = path.parent() {
        fs::create_dir_all(dir).map_err(|e| e.to_string())?;
    }
    // Write to a temporary file and rename it, so a crash never leaves a
    // half-written preferences file.
    let tmp = path.with_extension("json.tmp");
    let json = serde_json::to_string_pretty(prefs).map_err(|e| e.to_string())?;
    fs::write(&tmp, json).map_err(|e| e.to_string())?;
    fs::rename(&tmp, &path).map_err(|e| e.to_string())
}

#[tauri::command]
pub fn get_preferences(app: AppHandle) -> Preferences {
    load(&app)
}

#[tauri::command]
pub fn set_zoom(
    app: AppHandle,
    lock: State<PreferencesLock>,
    zoom: f64,
) -> Result<Preferences, String> {
    if !zoom.is_finite() {
        return Err("Invalid zoom level".into());
    }
    let _guard = lock.0.lock().unwrap();
    let mut prefs = load(&app);
    prefs.zoom = zoom.clamp(MIN_ZOOM, MAX_ZOOM);
    save(&app, &prefs)?;
    let _ = app.emit(CHANGED_EVENT, &prefs);
    Ok(prefs)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn missing_fields_fall_back_to_defaults() {
        let prefs: Preferences = serde_json::from_str("{}").unwrap();
        assert_eq!(prefs, Preferences::default());
        let prefs: Preferences = serde_json::from_str(r#"{"zoom": 1.25, "future": true}"#).unwrap();
        assert_eq!(prefs.zoom, 1.25);
    }
}
