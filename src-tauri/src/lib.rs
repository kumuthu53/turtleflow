mod db;
mod preferences;

use std::{
    collections::HashMap,
    path::{Path, PathBuf},
    sync::{
        Mutex,
        atomic::{AtomicUsize, Ordering},
    },
};

use rusqlite::Connection;
use tauri::{
    AppHandle, Emitter, Manager, State, WebviewUrl, WebviewWindow, WebviewWindowBuilder, Window,
};

use db::{Board, CardDetail, CardSummary, ChecklistItem, Column};

type CmdResult<T> = Result<T, String>;

fn err<E: std::fmt::Display>(e: E) -> String {
    e.to_string()
}

/// A board that is open in a window.
struct OpenBoard {
    path: PathBuf,
    conn: Connection,
}

#[derive(Default)]
struct AppState {
    /// Open boards, keyed by window label. One window == one board.
    boards: Mutex<HashMap<String, OpenBoard>>,
    /// Files that a window should open as soon as its frontend is ready.
    pending: Mutex<HashMap<String, PathBuf>>,
}

static WINDOW_COUNTER: AtomicUsize = AtomicUsize::new(0);

fn new_window(app: &AppHandle, file: Option<PathBuf>) -> tauri::Result<WebviewWindow> {
    let label = format!("board-{}", WINDOW_COUNTER.fetch_add(1, Ordering::SeqCst));
    if let Some(file) = file {
        let state = app.state::<AppState>();
        state.pending.lock().unwrap().insert(label.clone(), file);
    }
    WebviewWindowBuilder::new(app, &label, WebviewUrl::default())
        .title("TurtleSlate")
        .inner_size(1200.0, 780.0)
        .min_inner_size(560.0, 420.0)
        // Native file drops would swallow the HTML drag events used for cards.
        .disable_drag_drop_handler()
        .build()
}

/// Returns the label of the window that already has `path` open, if any.
fn window_with_file(state: &AppState, path: &Path) -> Option<String> {
    state
        .boards
        .lock()
        .unwrap()
        .iter()
        .find(|(_, b)| b.path == path)
        .map(|(label, _)| label.clone())
}

fn focus(app: &AppHandle, label: &str) {
    if let Some(w) = app.get_webview_window(label) {
        let _ = w.unminimize();
        let _ = w.show();
        let _ = w.set_focus();
    }
}

fn canonical(path: &str) -> CmdResult<PathBuf> {
    std::fs::canonicalize(path).map_err(|e| format!("Could not open {path}: {e}"))
}

fn with_board<T>(
    state: &State<AppState>,
    window: &Window,
    f: impl FnOnce(&mut Connection) -> rusqlite::Result<T>,
) -> CmdResult<T> {
    let mut boards = state.boards.lock().unwrap();
    let board = boards
        .get_mut(window.label())
        .ok_or_else(|| "No board is open in this window".to_string())?;
    f(&mut board.conn).map_err(err)
}

fn board_title(path: &Path) -> String {
    path.file_stem()
        .map(|s| s.to_string_lossy().into_owned())
        .unwrap_or_else(|| "Untitled".into())
}

// ---------------------------------------------------------------------------
// File / window commands
// ---------------------------------------------------------------------------

/// Creates a new, empty board file at `path` and returns the final path
/// (with the `.turtle` extension added if it was missing).
#[tauri::command]
fn create_board_file(path: String) -> CmdResult<String> {
    let mut path = PathBuf::from(path);
    if path.extension().and_then(|e| e.to_str()) != Some("turtle") {
        let mut name = path.file_name().unwrap_or_default().to_os_string();
        name.push(".turtle");
        path.set_file_name(name);
    }
    db::create(&path).map_err(err)?;
    Ok(path.to_string_lossy().into_owned())
}

/// Opens `path` in the calling window. If another window already shows the
/// file, that window is focused instead and `null` is returned.
#[tauri::command]
fn open_board(
    app: AppHandle,
    state: State<AppState>,
    window: Window,
    path: String,
) -> CmdResult<Option<Board>> {
    let path = canonical(&path)?;
    if let Some(label) = window_with_file(&state, &path)
        && label != window.label()
    {
        focus(&app, &label);
        return Ok(None);
    }
    let conn = db::open(&path).map_err(|e| format!("Could not open {}: {e}", path.display()))?;
    let board = db::load_board(&conn, &path).map_err(err)?;
    let _ = window.set_title(&format!("{} — TurtleSlate", board_title(&path)));
    state
        .boards
        .lock()
        .unwrap()
        .insert(window.label().to_string(), OpenBoard { path, conn });
    Ok(Some(board))
}

/// Opens `path` in a new window (or focuses the window that already has it).
/// Async because creating windows from a sync command deadlocks on Windows.
#[tauri::command]
async fn open_board_window(app: AppHandle, path: String) -> CmdResult<()> {
    let path = canonical(&path)?;
    let state = app.state::<AppState>();
    if let Some(label) = window_with_file(&state, &path) {
        focus(&app, &label);
        return Ok(());
    }
    new_window(&app, Some(path)).map_err(err)?;
    Ok(())
}

/// The file this window was asked to open (from the command line, the OS, or
/// another window), if any. Consumed on read.
#[tauri::command]
fn take_pending_file(state: State<AppState>, window: Window) -> Option<String> {
    state
        .pending
        .lock()
        .unwrap()
        .remove(window.label())
        .map(|p| p.to_string_lossy().into_owned())
}

#[tauri::command]
fn get_board(state: State<AppState>, window: Window) -> CmdResult<Board> {
    let boards = state.boards.lock().unwrap();
    let b = boards
        .get(window.label())
        .ok_or_else(|| "No board is open in this window".to_string())?;
    db::load_board(&b.conn, &b.path).map_err(err)
}

#[tauri::command]
fn set_setting(
    state: State<AppState>,
    window: Window,
    key: String,
    value: String,
) -> CmdResult<()> {
    with_board(&state, &window, |c| db::set_setting(c, &key, &value))
}

// ---------------------------------------------------------------------------
// Columns
// ---------------------------------------------------------------------------

#[tauri::command]
fn add_column(state: State<AppState>, window: Window, name: String) -> CmdResult<Column> {
    with_board(&state, &window, |c| db::add_column(c, &name))
}

#[tauri::command]
fn rename_column(state: State<AppState>, window: Window, id: i64, name: String) -> CmdResult<()> {
    with_board(&state, &window, |c| db::rename_column(c, id, &name))
}

#[tauri::command]
fn delete_column(state: State<AppState>, window: Window, id: i64) -> CmdResult<()> {
    with_board(&state, &window, |c| db::delete_column(c, id))
}

#[tauri::command]
fn reorder_columns(state: State<AppState>, window: Window, ids: Vec<i64>) -> CmdResult<()> {
    with_board(&state, &window, |c| db::reorder_columns(c, &ids))
}

// ---------------------------------------------------------------------------
// Cards
// ---------------------------------------------------------------------------

#[tauri::command]
fn add_card(
    state: State<AppState>,
    window: Window,
    column_id: i64,
    title: String,
) -> CmdResult<CardSummary> {
    with_board(&state, &window, |c| db::add_card(c, column_id, &title))
}

#[tauri::command]
fn get_card(state: State<AppState>, window: Window, id: i64) -> CmdResult<CardDetail> {
    with_board(&state, &window, |c| db::get_card(c, id))
}

#[tauri::command]
fn update_card(
    state: State<AppState>,
    window: Window,
    id: i64,
    title: Option<String>,
    description: Option<String>,
) -> CmdResult<()> {
    with_board(&state, &window, |c| {
        db::update_card(c, id, title.as_deref(), description.as_deref())
    })
}

#[tauri::command]
fn move_card(
    state: State<AppState>,
    window: Window,
    id: i64,
    column_id: i64,
    index: usize,
) -> CmdResult<()> {
    with_board(&state, &window, |c| db::move_card(c, id, column_id, index))
}

#[tauri::command]
fn delete_card(state: State<AppState>, window: Window, id: i64) -> CmdResult<()> {
    with_board(&state, &window, |c| db::delete_card(c, id))
}

// ---------------------------------------------------------------------------
// Checklist items
// ---------------------------------------------------------------------------

#[tauri::command]
fn add_checklist_item(
    state: State<AppState>,
    window: Window,
    card_id: i64,
    index: usize,
    text: String,
) -> CmdResult<ChecklistItem> {
    with_board(&state, &window, |c| {
        db::add_checklist_item(c, card_id, index, &text)
    })
}

#[tauri::command]
fn update_checklist_item(
    state: State<AppState>,
    window: Window,
    id: i64,
    text: Option<String>,
    done: Option<bool>,
) -> CmdResult<()> {
    with_board(&state, &window, |c| {
        db::update_checklist_item(c, id, text.as_deref(), done)
    })
}

#[tauri::command]
fn delete_checklist_item(state: State<AppState>, window: Window, id: i64) -> CmdResult<()> {
    with_board(&state, &window, |c| db::delete_checklist_item(c, id))
}

/// Files passed on the command line (e.g. "Open with TurtleSlate" on Linux and
/// Windows).
fn files_from_args() -> Vec<PathBuf> {
    std::env::args_os()
        .skip(1)
        .map(PathBuf::from)
        .filter(|p| !p.to_string_lossy().starts_with('-') && p.is_file())
        .filter_map(|p| std::fs::canonicalize(p).ok())
        .collect()
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let app = tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .manage(AppState::default())
        .manage(preferences::PreferencesLock::default())
        .setup(|app| {
            let files = files_from_args();
            if files.is_empty() {
                // On macOS a double-clicked file arrives later through
                // RunEvent::Opened and is handed to this window.
                new_window(app.handle(), None)?;
            } else {
                for file in files {
                    new_window(app.handle(), Some(file))?;
                }
            }
            Ok(())
        })
        .on_window_event(|window, event| {
            if let tauri::WindowEvent::Destroyed = event {
                let state = window.state::<AppState>();
                state.boards.lock().unwrap().remove(window.label());
                state.pending.lock().unwrap().remove(window.label());
            }
        })
        .invoke_handler(tauri::generate_handler![
            create_board_file,
            open_board,
            open_board_window,
            take_pending_file,
            get_board,
            set_setting,
            add_column,
            rename_column,
            delete_column,
            reorder_columns,
            add_card,
            get_card,
            update_card,
            move_card,
            delete_card,
            add_checklist_item,
            update_checklist_item,
            delete_checklist_item,
            preferences::get_preferences,
            preferences::set_zoom,
        ])
        .build(tauri::generate_context!())
        .expect("error while building TurtleSlate");

    app.run(|_app, _event| {
        #[cfg(any(target_os = "macos", target_os = "ios"))]
        if let tauri::RunEvent::Opened { urls } = &_event {
            for path in urls.iter().filter_map(|u| u.to_file_path().ok()) {
                open_from_os(_app, path);
            }
        }
    });
}

/// Opens a file handed to us by the OS while running: reuse an empty
/// (launcher) window if there is one, otherwise open a new window.
#[allow(dead_code)]
fn open_from_os(app: &AppHandle, path: PathBuf) {
    let Ok(path) = std::fs::canonicalize(path) else {
        return;
    };
    let state = app.state::<AppState>();
    if let Some(label) = window_with_file(&state, &path) {
        focus(app, &label);
        return;
    }
    let empty = {
        let boards = state.boards.lock().unwrap();
        let pending = state.pending.lock().unwrap();
        app.webview_windows()
            .into_keys()
            .find(|l| !boards.contains_key(l) && !pending.contains_key(l))
    };
    match empty {
        Some(label) => {
            state.pending.lock().unwrap().insert(label.clone(), path);
            let _ = app.emit_to(label.as_str(), "pending-file", ());
            focus(app, &label);
        }
        None => {
            let _ = new_window(app, Some(path));
        }
    }
}
