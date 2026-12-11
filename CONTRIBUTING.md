# Contributing to TurtleSlate

## Setup

You need Node.js (LTS), a Rust toolchain and the [Tauri 2 prerequisites](https://tauri.app/start/prerequisites/) for your platform.

```sh
npm install
npm run tauri dev      # run the app
npm run tauri build    # build release bundles
cd src-tauri && cargo test   # storage tests
```

## Layout

- `src/`: the React front end.
- `src-tauri/src/lib.rs`: the Tauri commands the front end calls.
- `src-tauri/src/db.rs`: everything that reads or writes `.turtle` files, plus its tests.
- `docs/`: the user guide, built with MkDocs and published on Read the Docs.

## Changing the schema

A `.turtle` file is an SQLite database (see [File format](README.md#file-format)). Schema changes are migrations run by [`rusqlite_migration`](https://crates.io/crates/rusqlite_migration), which records how many have run in `PRAGMA user_version`. Every board is brought up to date when it's opened.

To change the schema:

1. Add a new `M::up("...")` to the end of `MIGRATION_LIST` in `src-tauri/src/db.rs`. Put its SQL in its own constant, such as `SCHEMA_V2`.
2. Never edit, reorder or remove a migration that has shipped in a release. Users' boards have already run it, so a change there won't reach them.
3. Add a test that opens a board made with the previous schema and checks the upgraded result.

A board whose `user_version` is higher than the number of migrations was made by a newer TurtleSlate, and `db::open` refuses it.

## Docs

```sh
pip install -r docs/requirements.txt
mkdocs serve
```

## Releases

`scripts/release.sh <X.Y.Z|patch|minor|major>` bumps the version everywhere, commits, tags and pushes. Pushing a `vX.Y.Z` tag starts `.github/workflows/release.yml`, which builds and publishes the Tauri bundles. Run `scripts/release.sh --help` for its options.
