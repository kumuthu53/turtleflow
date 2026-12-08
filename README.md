# TurtleFlow

A desktop Kanban app built with Tauri 2, React and SQLite. Each board is a single `.turtle` file, and every change is written to it straight away.

## Using it

- **Launch without a file**: TurtleFlow shows a start screen with **Create New Board…** and **Open Existing Board…**. Both use the system's native file dialog.
- **Open a `.turtle` file** (double-click, "Open With", or `turtleflow path/to/board.turtle`): the board opens in its own window.
- Each window shows one board. **New Board** and **Open Board** in a board's header open the other board in a new window. If a board is already open, its window comes to the front.
- New boards start with three columns: `backlog`, `in-progress` and `done`.
- **Columns**: add one with **Add Column**. Rename by double-clicking the name or from the **⋯** menu, and delete from the same menu. Drag a column by its header to reorder it.
- **Cards**: add one with **Add Card**. Drag cards within a column or to another column. Click a card to open its full form: title, description and checklist.
- **Checklist**: click the square to tick an item, which puts a cross in it. Press **Enter** in an item to add a new item below it. Press **Backspace** in an empty item to remove it.
- **Settings** (gear button, top right):
  - **Dark Mode**: on by default. The choice is saved in the board file.
  - **Zoom**: scales the board and card form, but not the header. **Ctrl +** / **Ctrl −** zoom in and out, and **Ctrl 0** resets (⌘ on macOS). Zoom is a per-user preference that applies to every board. It's saved to `preferences.json` in the app's config folder: `~/.config/com.kumuthu.turtleflow/` on Linux, or `~/.var/app/com.kumuthu.turtleflow/config/com.kumuthu.turtleflow/` under Flatpak.

## File format

A `.turtle` file is an SQLite 3 database. It is marked with `PRAGMA application_id = 0x54757274` ("Turt") and versioned with `PRAGMA user_version`. The tables are `settings`, `columns`, `cards` and `checklist_items` (see `src-tauri/src/db.rs`). When the schema changes, bump `SCHEMA_VERSION` and add a migration in `db::open`.

## Development

```sh
npm install
npm run tauri dev      # run the app
npm run tauri build    # build release bundles
cd src-tauri && cargo test   # storage tests
```

The app icons in `src-tauri/icons` are generated from `src/assets/turtleflow-icon.svg` (the logo on a rounded square with a transparent margin):

```sh
npx tauri icon src/assets/turtleflow-icon.svg
```

The UI font is Adwaita Sans. The system copy is used when it is installed (GNOME). Otherwise the bundled copy in `src/assets/fonts` is used (SIL Open Font License, see `LICENSE-AdwaitaSans.txt`).

## Packaging

- **Linux / Flatpak**: see [`packaging/flatpak/README.md`](packaging/flatpak/README.md). The manifests install the desktop entry, AppStream metadata, icons and the `application/vnd.kumuthu.turtleflow` MIME type from `packaging/linux/`. The sandbox has `--filesystem=home` because SQLite writes a `-journal` file next to the board while saving. Access to just the one picked file isn't enough for that.
- **Windows / macOS**: the `.turtle` file association is declared in `tauri.conf.json` (`bundle.fileAssociations`). On macOS, files opened from Finder arrive through `RunEvent::Opened`, which is handled in `src-tauri/src/lib.rs`.
