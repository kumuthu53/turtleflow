# Flatpak packaging

| File | Purpose |
| --- | --- |
| `com.kumuthu.turtleflow.local.yml` | Builds from your working copy, for local testing. |
| `com.kumuthu.turtleflow.yml` | Builds from a git tag. This is the one submitted to Flathub. |
| `cargo-sources.json`, `node-sources.json` | Offline copies of every Rust and npm dependency. Flathub builds have no network access. **Regenerate whenever `Cargo.lock` or `package-lock.json` changes.** |
| `../linux/*.desktop`, `*.metainfo.xml`, `*.mime.xml` | Desktop entry, AppStream metadata and the `.turtle` MIME type, installed by both manifests. |
| `../screenshots/` | Screenshots referenced by the metainfo file (through the `v0.1.0` tag). |

All commands below run from the repository root.

## 1. One-time setup

```sh
flatpak install --user -y flathub org.flatpak.Builder

pipx install "git+https://github.com/flatpak/flatpak-builder-tools.git#subdirectory=node"
git clone --depth 1 https://github.com/flatpak/flatpak-builder-tools.git ~/.local/share/flatpak-builder-tools
```

## 2. Generate the dependency lists

Run this again whenever a lockfile changes:

```sh
# Rust crates
uv run --with aiohttp --with tomlkit \
  python ~/.local/share/flatpak-builder-tools/cargo/flatpak-cargo-generator.py \
  src-tauri/Cargo.lock -o packaging/flatpak/cargo-sources.json

# npm packages. The generator must not see a node_modules folder, so run it on a copy of the lockfile.
tmp=$(mktemp -d) && cp package-lock.json "$tmp/" && \
  flatpak-node-generator npm "$tmp/package-lock.json" -o packaging/flatpak/node-sources.json
```

## 3. Build and install locally

```sh
flatpak run org.flatpak.Builder --force-clean --user --install \
  --install-deps-from=flathub --state-dir=.flatpak-builder \
  build-dir packaging/flatpak/com.kumuthu.turtleflow.local.yml
```

The first run downloads the GNOME 51 SDK and the Rust and Node extensions, which takes a while.

## 4. Test it

```sh
flatpak run com.kumuthu.turtleflow                           # start screen
flatpak run com.kumuthu.turtleflow ~/Documents/test.turtle   # open a board directly
```

Check that:

- **Create New Board…** and **Open Existing Board…** show the native file chooser.
- Changes survive closing and reopening a board, including boards in folders other than `~/Documents`.
- TurtleFlow appears in **Activities** with the turtle icon.
- In Files, a `.turtle` file shows the type "TurtleFlow board", and double-clicking it (or **Open With → TurtleFlow**) opens it. You can also check this from the command line:
  ```sh
  xdg-mime query filetype ~/Documents/test.turtle         # application/vnd.kumuthu.turtleflow
  xdg-mime query default application/vnd.kumuthu.turtleflow  # com.kumuthu.turtleflow.desktop
  ```
  If the file association doesn't show up straight away, log out and back in.

Troubleshooting:

```sh
flatpak run --env=RUST_BACKTRACE=1 com.kumuthu.turtleflow       # Rust backtraces
flatpak run --env=WEBKIT_DISABLE_DMABUF_RENDERER=1 com.kumuthu.turtleflow  # blank window (often NVIDIA)
flatpak run --command=sh com.kumuthu.turtleflow                 # shell inside the sandbox
flatpak uninstall --user com.kumuthu.turtleflow                 # remove
```

## 5. Run Flathub's checks locally

These use Flathub's own build and lint tools on the release manifest. The manifest builds from the git tag, so do this after step 6.

```sh
flatpak run --command=flathub-build org.flatpak.Builder --install packaging/flatpak/com.kumuthu.turtleflow.yml
flatpak run --command=flatpak-builder-lint org.flatpak.Builder manifest packaging/flatpak/com.kumuthu.turtleflow.yml
flatpak run --command=flatpak-builder-lint org.flatpak.Builder repo repo
```

To share a test build without Flathub:
`flatpak build-bundle repo turtleflow.flatpak com.kumuthu.turtleflow`.

## 6. Making a release

1. Bump the version in `package.json`, `src-tauri/Cargo.toml` and `src-tauri/tauri.conf.json`.
2. Add a `<release>` entry at the top of `<releases>` in the metainfo file.
3. Commit, then tag and push:
   ```sh
   git tag v0.1.0 && git push origin main v0.1.0
   ```
4. In `com.kumuthu.turtleflow.yml`, set `tag:` and `commit:` (from `git rev-parse v0.1.0`).
