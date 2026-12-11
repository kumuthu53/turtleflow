//! Storage for `.turtle` files. A `.turtle` file is an SQLite database; every
//! change is committed straight away so the file on disk is always current.

use std::{collections::HashMap, path::Path};

use rusqlite::{Connection, OpenFlags, OptionalExtension, Result, Transaction, params};
use rusqlite_migration::{Error as MigrationError, M, MigrationDefinitionError, Migrations};
use serde::Serialize;

/// Stored in `PRAGMA application_id` so TurtleSlate can recognise its files.
const APPLICATION_ID: i32 = 0x5475_7274; // "Turt"

const DEFAULT_COLUMNS: [&str; 3] = ["backlog", "in-progress", "done"];

/// Schema migrations, applied in order. `rusqlite_migration` records how many
/// have run in `PRAGMA user_version`. To change the schema, append a new `M`;
/// never edit or reorder one that has shipped.
const MIGRATIONS: Migrations<'static> = Migrations::from_slice(MIGRATION_LIST);
const MIGRATION_LIST: &[M<'static>] = &[M::up(SCHEMA_V1)];

const SCHEMA_V1: &str = "
CREATE TABLE settings (
    key   TEXT PRIMARY KEY,
    value TEXT NOT NULL
);
CREATE TABLE columns (
    id       INTEGER PRIMARY KEY,
    name     TEXT NOT NULL,
    position INTEGER NOT NULL
);
CREATE TABLE cards (
    id          INTEGER PRIMARY KEY,
    column_id   INTEGER NOT NULL REFERENCES columns(id) ON DELETE CASCADE,
    title       TEXT NOT NULL DEFAULT '',
    description TEXT NOT NULL DEFAULT '',
    position    INTEGER NOT NULL,
    created_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    updated_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE INDEX cards_column ON cards(column_id, position);
CREATE TABLE checklist_items (
    id       INTEGER PRIMARY KEY,
    card_id  INTEGER NOT NULL REFERENCES cards(id) ON DELETE CASCADE,
    text     TEXT NOT NULL DEFAULT '',
    done     INTEGER NOT NULL DEFAULT 0,
    position INTEGER NOT NULL
);
CREATE INDEX checklist_card ON checklist_items(card_id, position);
";

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Board {
    pub path: String,
    pub name: String,
    pub settings: HashMap<String, String>,
    pub columns: Vec<Column>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Column {
    pub id: i64,
    pub name: String,
    pub cards: Vec<CardSummary>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct CardSummary {
    pub id: i64,
    pub title: String,
    pub has_description: bool,
    pub checklist_total: i64,
    pub checklist_done: i64,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct CardDetail {
    pub id: i64,
    pub column_id: i64,
    pub title: String,
    pub description: String,
    pub checklist: Vec<ChecklistItem>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ChecklistItem {
    pub id: i64,
    pub text: String,
    pub done: bool,
}

fn configure(conn: &Connection) -> Result<()> {
    conn.pragma_update(None, "foreign_keys", true)?;
    conn.busy_timeout(std::time::Duration::from_secs(5))?;
    Ok(())
}

/// Creates a fresh board file at `path`, replacing any existing file (the
/// native save dialog has already asked the user about overwriting).
pub fn create(path: &Path) -> std::result::Result<(), String> {
    if path.exists() {
        std::fs::remove_file(path).map_err(|e| e.to_string())?;
    }
    init(path).inspect_err(|_| {
        // Don't leave a half-made board behind.
        let _ = std::fs::remove_file(path);
    })
}

fn init(path: &Path) -> std::result::Result<(), String> {
    let mut conn = Connection::open(path).map_err(|e| e.to_string())?;
    configure(&conn).map_err(|e| e.to_string())?;
    MIGRATIONS.to_latest(&mut conn).map_err(|e| e.to_string())?;
    seed(&mut conn).map_err(|e| e.to_string())
}

/// Marks a freshly migrated file as a board and fills in the defaults.
fn seed(conn: &mut Connection) -> Result<()> {
    let tx = conn.transaction()?;
    tx.pragma_update(None, "application_id", APPLICATION_ID)?;
    for (i, name) in DEFAULT_COLUMNS.iter().enumerate() {
        tx.execute(
            "INSERT INTO columns (name, position) VALUES (?1, ?2)",
            params![name, i as i64],
        )?;
    }
    tx.execute(
        "INSERT INTO settings (key, value) VALUES ('theme', 'dark')",
        [],
    )?;
    tx.commit()
}

/// Opens an existing board file, checking that it really is one.
pub fn open(path: &Path) -> std::result::Result<Connection, String> {
    let mut conn = Connection::open_with_flags(
        path,
        OpenFlags::SQLITE_OPEN_READ_WRITE | OpenFlags::SQLITE_OPEN_NO_MUTEX,
    )
    .map_err(|e| e.to_string())?;
    let app_id: i32 = conn
        .pragma_query_value(None, "application_id", |r| r.get(0))
        .map_err(|_| "this is not a TurtleSlate board".to_string())?;
    if app_id != APPLICATION_ID {
        return Err("this is not a TurtleSlate board".into());
    }
    configure(&conn).map_err(|e| e.to_string())?;
    MIGRATIONS.to_latest(&mut conn).map_err(|e| match e {
        MigrationError::MigrationDefinition(MigrationDefinitionError::DatabaseTooFarAhead) => {
            "it was made by a newer version of TurtleSlate".to_string()
        }
        e => format!("could not upgrade it: {e}"),
    })?;
    Ok(conn)
}

pub fn load_board(conn: &Connection, path: &Path) -> Result<Board> {
    let settings = conn
        .prepare("SELECT key, value FROM settings")?
        .query_map([], |r| Ok((r.get(0)?, r.get(1)?)))?
        .collect::<Result<HashMap<String, String>>>()?;

    let mut columns: Vec<Column> = conn
        .prepare("SELECT id, name FROM columns ORDER BY position, id")?
        .query_map([], |r| {
            Ok(Column {
                id: r.get(0)?,
                name: r.get(1)?,
                cards: Vec::new(),
            })
        })?
        .collect::<Result<_>>()?;

    let mut stmt = conn.prepare(
        "SELECT c.id, c.title, c.description <> '',
                (SELECT COUNT(*) FROM checklist_items i WHERE i.card_id = c.id),
                (SELECT COUNT(*) FROM checklist_items i WHERE i.card_id = c.id AND i.done)
         FROM cards c WHERE c.column_id = ?1 ORDER BY c.position, c.id",
    )?;
    for column in &mut columns {
        column.cards = stmt
            .query_map([column.id], |r| {
                Ok(CardSummary {
                    id: r.get(0)?,
                    title: r.get(1)?,
                    has_description: r.get(2)?,
                    checklist_total: r.get(3)?,
                    checklist_done: r.get(4)?,
                })
            })?
            .collect::<Result<_>>()?;
    }

    Ok(Board {
        path: path.to_string_lossy().into_owned(),
        name: path
            .file_stem()
            .map(|s| s.to_string_lossy().into_owned())
            .unwrap_or_default(),
        settings,
        columns,
    })
}

pub fn set_setting(conn: &mut Connection, key: &str, value: &str) -> Result<()> {
    conn.execute(
        "INSERT INTO settings (key, value) VALUES (?1, ?2)
         ON CONFLICT(key) DO UPDATE SET value = excluded.value",
        params![key, value],
    )?;
    Ok(())
}

// --- columns ----------------------------------------------------------------

pub fn add_column(conn: &mut Connection, name: &str) -> Result<Column> {
    conn.execute(
        "INSERT INTO columns (name, position)
         VALUES (?1, (SELECT COALESCE(MAX(position) + 1, 0) FROM columns))",
        [name],
    )?;
    Ok(Column {
        id: conn.last_insert_rowid(),
        name: name.to_string(),
        cards: Vec::new(),
    })
}

pub fn rename_column(conn: &mut Connection, id: i64, name: &str) -> Result<()> {
    conn.execute(
        "UPDATE columns SET name = ?1 WHERE id = ?2",
        params![name, id],
    )?;
    Ok(())
}

pub fn delete_column(conn: &mut Connection, id: i64) -> Result<()> {
    let tx = conn.transaction()?;
    tx.execute("DELETE FROM columns WHERE id = ?1", [id])?;
    let ids: Vec<i64> = tx
        .prepare("SELECT id FROM columns ORDER BY position, id")?
        .query_map([], |r| r.get(0))?
        .collect::<Result<_>>()?;
    set_positions(&tx, "columns", &ids)?;
    tx.commit()
}

pub fn reorder_columns(conn: &mut Connection, ids: &[i64]) -> Result<()> {
    let tx = conn.transaction()?;
    set_positions(&tx, "columns", ids)?;
    tx.commit()
}

// --- cards ------------------------------------------------------------------

pub fn add_card(conn: &mut Connection, column_id: i64, title: &str) -> Result<CardSummary> {
    conn.execute(
        "INSERT INTO cards (column_id, title, position)
         VALUES (?1, ?2, (SELECT COALESCE(MAX(position) + 1, 0) FROM cards WHERE column_id = ?1))",
        params![column_id, title],
    )?;
    Ok(CardSummary {
        id: conn.last_insert_rowid(),
        title: title.to_string(),
        has_description: false,
        checklist_total: 0,
        checklist_done: 0,
    })
}

pub fn get_card(conn: &mut Connection, id: i64) -> Result<CardDetail> {
    let mut card = conn.query_row(
        "SELECT id, column_id, title, description FROM cards WHERE id = ?1",
        [id],
        |r| {
            Ok(CardDetail {
                id: r.get(0)?,
                column_id: r.get(1)?,
                title: r.get(2)?,
                description: r.get(3)?,
                checklist: Vec::new(),
            })
        },
    )?;
    card.checklist = conn
        .prepare(
            "SELECT id, text, done FROM checklist_items WHERE card_id = ?1 ORDER BY position, id",
        )?
        .query_map([id], |r| {
            Ok(ChecklistItem {
                id: r.get(0)?,
                text: r.get(1)?,
                done: r.get(2)?,
            })
        })?
        .collect::<Result<_>>()?;
    Ok(card)
}

pub fn update_card(
    conn: &mut Connection,
    id: i64,
    title: Option<&str>,
    description: Option<&str>,
) -> Result<()> {
    conn.execute(
        "UPDATE cards SET title = COALESCE(?1, title), description = COALESCE(?2, description),
                updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
         WHERE id = ?3",
        params![title, description, id],
    )?;
    Ok(())
}

/// Moves a card to `index` within `column_id` (which may be its own column).
pub fn move_card(conn: &mut Connection, id: i64, column_id: i64, index: usize) -> Result<()> {
    let tx = conn.transaction()?;
    let old_column: i64 = tx.query_row("SELECT column_id FROM cards WHERE id = ?1", [id], |r| {
        r.get(0)
    })?;
    let mut ids = card_ids(&tx, column_id, Some(id))?;
    ids.insert(index.min(ids.len()), id);
    tx.execute(
        "UPDATE cards SET column_id = ?1 WHERE id = ?2",
        params![column_id, id],
    )?;
    set_positions(&tx, "cards", &ids)?;
    if old_column != column_id {
        let old_ids = card_ids(&tx, old_column, None)?;
        set_positions(&tx, "cards", &old_ids)?;
    }
    tx.commit()
}

pub fn delete_card(conn: &mut Connection, id: i64) -> Result<()> {
    let tx = conn.transaction()?;
    let column: Option<i64> = tx
        .query_row("SELECT column_id FROM cards WHERE id = ?1", [id], |r| {
            r.get(0)
        })
        .optional()?;
    tx.execute("DELETE FROM cards WHERE id = ?1", [id])?;
    if let Some(column) = column {
        let ids = card_ids(&tx, column, None)?;
        set_positions(&tx, "cards", &ids)?;
    }
    tx.commit()
}

fn card_ids(tx: &Transaction, column_id: i64, except: Option<i64>) -> Result<Vec<i64>> {
    tx.prepare("SELECT id FROM cards WHERE column_id = ?1 AND id IS NOT ?2 ORDER BY position, id")?
        .query_map(params![column_id, except], |r| r.get(0))?
        .collect()
}

// --- checklist items --------------------------------------------------------

pub fn add_checklist_item(
    conn: &mut Connection,
    card_id: i64,
    index: usize,
    text: &str,
) -> Result<ChecklistItem> {
    let tx = conn.transaction()?;
    let mut ids = checklist_ids(&tx, card_id)?;
    tx.execute(
        "INSERT INTO checklist_items (card_id, text, position) VALUES (?1, ?2, 0)",
        params![card_id, text],
    )?;
    let id = tx.last_insert_rowid();
    ids.insert(index.min(ids.len()), id);
    set_positions(&tx, "checklist_items", &ids)?;
    tx.commit()?;
    Ok(ChecklistItem {
        id,
        text: text.to_string(),
        done: false,
    })
}

pub fn update_checklist_item(
    conn: &mut Connection,
    id: i64,
    text: Option<&str>,
    done: Option<bool>,
) -> Result<()> {
    conn.execute(
        "UPDATE checklist_items SET text = COALESCE(?1, text), done = COALESCE(?2, done) WHERE id = ?3",
        params![text, done, id],
    )?;
    Ok(())
}

pub fn delete_checklist_item(conn: &mut Connection, id: i64) -> Result<()> {
    let tx = conn.transaction()?;
    let card: Option<i64> = tx
        .query_row(
            "SELECT card_id FROM checklist_items WHERE id = ?1",
            [id],
            |r| r.get(0),
        )
        .optional()?;
    tx.execute("DELETE FROM checklist_items WHERE id = ?1", [id])?;
    if let Some(card) = card {
        let ids = checklist_ids(&tx, card)?;
        set_positions(&tx, "checklist_items", &ids)?;
    }
    tx.commit()
}

fn checklist_ids(tx: &Transaction, card_id: i64) -> Result<Vec<i64>> {
    tx.prepare("SELECT id FROM checklist_items WHERE card_id = ?1 ORDER BY position, id")?
        .query_map([card_id], |r| r.get(0))?
        .collect()
}

/// Writes `position = index` for each id. `table` is always a literal from
/// this module, never user input.
fn set_positions(tx: &Transaction, table: &str, ids: &[i64]) -> Result<()> {
    let mut stmt = tx.prepare(&format!("UPDATE {table} SET position = ?1 WHERE id = ?2"))?;
    for (i, id) in ids.iter().enumerate() {
        stmt.execute(params![i as i64, id])?;
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn temp_board() -> (tempdir::Dir, Connection) {
        let dir = tempdir::Dir::new();
        let path = dir.0.join("test.turtle");
        create(&path).unwrap();
        let conn = open(&path).unwrap();
        (dir, conn)
    }

    mod tempdir {
        pub struct Dir(pub std::path::PathBuf);
        impl Dir {
            pub fn new() -> Self {
                let p = std::env::temp_dir().join(format!(
                    "turtleslate-test-{}-{}",
                    std::process::id(),
                    std::time::SystemTime::now()
                        .duration_since(std::time::UNIX_EPOCH)
                        .unwrap()
                        .as_nanos()
                ));
                std::fs::create_dir_all(&p).unwrap();
                Dir(p)
            }
        }
        impl Drop for Dir {
            fn drop(&mut self) {
                let _ = std::fs::remove_dir_all(&self.0);
            }
        }
    }

    fn names(conn: &Connection) -> Vec<String> {
        load_board(conn, Path::new("x.turtle"))
            .unwrap()
            .columns
            .into_iter()
            .map(|c| c.name)
            .collect()
    }

    #[test]
    fn new_board_has_default_columns_and_dark_theme() {
        let (_d, conn) = temp_board();
        let b = load_board(&conn, Path::new("x.turtle")).unwrap();
        assert_eq!(names(&conn), ["backlog", "in-progress", "done"]);
        assert_eq!(b.settings.get("theme").map(String::as_str), Some("dark"));
    }

    #[test]
    fn migrations_are_valid() {
        MIGRATIONS.validate().unwrap();
    }

    #[test]
    fn rejects_boards_from_newer_versions() {
        let d = tempdir::Dir::new();
        let p = d.0.join("future.turtle");
        create(&p).unwrap();
        Connection::open(&p)
            .unwrap()
            .pragma_update(None, "user_version", 999)
            .unwrap();
        let err = open(&p).unwrap_err();
        assert!(err.contains("newer version"), "{err}");
    }

    #[test]
    fn rejects_non_turtle_files() {
        let d = tempdir::Dir::new();
        let p = d.0.join("plain.db");
        Connection::open(&p)
            .unwrap()
            .execute_batch("CREATE TABLE t(x)")
            .unwrap();
        assert!(open(&p).is_err());
        let p2 = d.0.join("text.turtle");
        std::fs::write(&p2, "hello, this is not sqlite at all").unwrap();
        assert!(open(&p2).is_err());
    }

    #[test]
    fn columns_and_cards() {
        let (_d, mut conn) = temp_board();
        let cols: Vec<i64> = load_board(&conn, Path::new("x"))
            .unwrap()
            .columns
            .iter()
            .map(|c| c.id)
            .collect();
        let a = add_card(&mut conn, cols[0], "a").unwrap().id;
        let b = add_card(&mut conn, cols[0], "b").unwrap().id;
        let c = add_card(&mut conn, cols[0], "c").unwrap().id;
        move_card(&mut conn, c, cols[0], 0).unwrap();
        move_card(&mut conn, a, cols[2], 0).unwrap();
        let board = load_board(&conn, Path::new("x")).unwrap();
        let ids = |i: usize| {
            board.columns[i]
                .cards
                .iter()
                .map(|c| c.id)
                .collect::<Vec<_>>()
        };
        assert_eq!(ids(0), [c, b]);
        assert_eq!(ids(2), [a]);

        reorder_columns(&mut conn, &[cols[2], cols[0], cols[1]]).unwrap();
        assert_eq!(names(&conn), ["done", "backlog", "in-progress"]);
        rename_column(&mut conn, cols[1], "doing").unwrap();
        add_column(&mut conn, "review").unwrap();
        assert_eq!(names(&conn), ["done", "backlog", "doing", "review"]);
        delete_column(&mut conn, cols[0]).unwrap();
        assert_eq!(names(&conn), ["done", "doing", "review"]);
        assert!(
            get_card(&mut conn, b).is_err(),
            "cards of a deleted column are deleted"
        );
    }

    #[test]
    fn card_detail_and_checklist() {
        let (_d, mut conn) = temp_board();
        let col = load_board(&conn, Path::new("x")).unwrap().columns[0].id;
        let id = add_card(&mut conn, col, "task").unwrap().id;
        assert!(get_card(&mut conn, id).unwrap().checklist.is_empty());
        update_card(&mut conn, id, None, Some("line1\nline2")).unwrap();
        update_card(&mut conn, id, Some("renamed"), None).unwrap();
        let one = add_checklist_item(&mut conn, id, 0, "one").unwrap().id;
        let three = add_checklist_item(&mut conn, id, 1, "three").unwrap().id;
        let two = add_checklist_item(&mut conn, id, 1, "two").unwrap().id;
        update_checklist_item(&mut conn, two, None, Some(true)).unwrap();
        let card = get_card(&mut conn, id).unwrap();
        assert_eq!(card.title, "renamed");
        assert_eq!(card.description, "line1\nline2");
        assert_eq!(
            card.checklist.iter().map(|i| i.id).collect::<Vec<_>>(),
            [one, two, three]
        );
        assert!(card.checklist[1].done);
        let summary = &load_board(&conn, Path::new("x")).unwrap().columns[0].cards[0];
        assert_eq!(
            (
                summary.checklist_done,
                summary.checklist_total,
                summary.has_description
            ),
            (1, 3, true)
        );
        delete_checklist_item(&mut conn, one).unwrap();
        assert_eq!(get_card(&mut conn, id).unwrap().checklist.len(), 2);
        delete_card(&mut conn, id).unwrap();
        assert!(get_card(&mut conn, id).is_err());
    }
}
