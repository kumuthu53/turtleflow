#!/usr/bin/env bash
# Bump the app version everywhere, commit, tag and push.
#
# Usage:
#   ./scripts/release.sh 0.2.0        # explicit version
#   ./scripts/release.sh patch        # 0.1.0 -> 0.1.1
#   ./scripts/release.sh minor        # 0.1.0 -> 0.2.0
#   ./scripts/release.sh major        # 0.1.0 -> 1.0.0
#
# Options:
#   --no-push   commit and tag locally, but don't push
#   -y, --yes   skip the confirmation prompt

set -euo pipefail

cd "$(git rev-parse --show-toplevel)"

push=1
assume_yes=0
arg=""
for a in "$@"; do
  case "$a" in
    --no-push) push=0 ;;
    -y|--yes) assume_yes=1 ;;
    -h|--help) sed -n '2,13p' "$0" | sed 's/^# \{0,1\}//'; exit 0 ;;
    -*) echo "Unknown option: $a" >&2; exit 1 ;;
    *) [[ -z "$arg" ]] || { echo "Only one version argument allowed" >&2; exit 1; }; arg="$a" ;;
  esac
done
[[ -n "$arg" ]] || { echo "Usage: $0 <X.Y.Z|patch|minor|major> [--no-push] [-y]" >&2; exit 1; }

current=$(node -p "require('./package.json').version")
IFS=. read -r maj min pat <<<"$current"

case "$arg" in
  patch) next="$maj.$min.$((pat + 1))" ;;
  minor) next="$maj.$((min + 1)).0" ;;
  major) next="$((maj + 1)).0.0" ;;
  *) next="${arg#v}" ;;
esac

if ! [[ "$next" =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]]; then
  echo "Invalid version '$next' (expected X.Y.Z)" >&2
  exit 1
fi

tag="v$next"

# --- Safety checks ---------------------------------------------------------
branch=$(git rev-parse --abbrev-ref HEAD)
if [[ "$branch" != "main" ]]; then
  echo "You're on '$branch'. Releases should be cut from 'main'." >&2
  exit 1
fi

if [[ -n "$(git status --porcelain)" ]]; then
  echo "Working tree is not clean. Commit or stash your changes first." >&2
  exit 1
fi

if git rev-parse -q --verify "refs/tags/$tag" >/dev/null; then
  echo "Tag $tag already exists." >&2
  exit 1
fi

if (( push )); then
  git fetch --quiet origin main --tags
  if git rev-parse -q --verify "refs/tags/$tag" >/dev/null; then
    echo "Tag $tag already exists on origin." >&2
    exit 1
  fi
  if [[ -n "$(git rev-list HEAD..origin/main)" ]]; then
    echo "Local main is behind origin/main. Pull first." >&2
    exit 1
  fi
fi

echo "Current version: $current"
echo "New version:     $next  (tag $tag)"
(( push )) && echo "Will push the commit and tag to origin." || echo "Will NOT push (--no-push)."
if (( ! assume_yes )); then
  read -r -p "Continue? [y/N] " reply
  [[ "$reply" =~ ^[Yy]$ ]] || { echo "Aborted."; exit 1; }
fi

# --- Bump versions ---------------------------------------------------------
# package.json + package-lock.json
npm version "$next" --no-git-tag-version --allow-same-version >/dev/null

# tauri.conf.json, Cargo.toml, Cargo.lock: targeted replacements that keep formatting
node - "$next" <<'EOF'
const fs = require('fs');
const v = process.argv[2];

function replaceOnce(file, re, replacement) {
  const src = fs.readFileSync(file, 'utf8');
  if (!re.test(src)) throw new Error(`Version field not found in ${file}`);
  fs.writeFileSync(file, src.replace(re, replacement));
}

replaceOnce('src-tauri/tauri.conf.json',
  /("version"\s*:\s*")[^"]*(")/, `$1${v}$2`);
replaceOnce('src-tauri/Cargo.toml',
  /(\[package\][\s\S]*?\nversion\s*=\s*")[^"]*(")/, `$1${v}$2`);
replaceOnce('src-tauri/Cargo.lock',
  /(name = "turtleslate"\nversion = ")[^"]*(")/, `$1${v}$2`);
EOF

# --- Commit, tag, push -----------------------------------------------------
git add package.json package-lock.json \
  src-tauri/tauri.conf.json src-tauri/Cargo.toml src-tauri/Cargo.lock
if git diff --cached --quiet; then
  # Version was already $next (e.g. tagging the first release): tag HEAD as-is.
  echo "Version files already at $next; tagging the current commit."
  committed=0
else
  git commit -m "🔖 $tag"
  committed=1
fi
git tag -a "$tag" -m "$tag"

if (( push )); then
  (( committed )) && git push origin main
  git push origin "$tag"
  echo "Released $tag."
else
  echo "Created $tag locally. Push with: git push origin main && git push origin $tag"
fi
