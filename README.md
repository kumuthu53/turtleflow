<p align="center">
  <img src="src/assets/turtleslate-icon.svg" alt="TurtleSlate icon" width="128" height="128">
</p>

# TurtleSlate

A desktop Kanban app built with Tauri 2, React and SQLite. Each board is a single `.turtle` file, and every change is written to it straight away.

## Documentation

The user guide is on Read the Docs: <https://turtleslate.readthedocs.io/en/latest/>

## File format

A `.turtle` file is an SQLite 3 database. It is marked with `PRAGMA application_id = 0x54757274` ("Turt") and versioned with `PRAGMA user_version`. The tables are `settings`, `columns`, `cards` and `checklist_items` (see `src-tauri/src/db.rs`). When the schema changes, bump `SCHEMA_VERSION` and add a migration in `db::open`.

## Development

```sh
npm install
npm run tauri dev      # run the app
npm run tauri build    # build release bundles
cd src-tauri && cargo test   # storage tests
```

