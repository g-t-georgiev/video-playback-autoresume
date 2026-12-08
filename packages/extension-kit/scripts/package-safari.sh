#!/usr/bin/env bash
# Wraps an extension built for Safari in a macOS app with Xcode, which is the
# only way to run a Safari Web Extension. Needs macOS with Xcode (used locally
# and in CI). Run it from the extension's package directory:
#
#   package-safari.sh <app name> <bundle id> [extension dir]
#
# The extension dir defaults to dist/extension/safari, built with
# `bun run build:extension` when missing.
#
# Output: dist/safari/<app name>.app (ad-hoc signed, for local use).
# To load it: open the app once, then in Safari enable Settings > Developer >
# "Allow unsigned extensions" and turn the extension on in Settings > Extensions.
set -euo pipefail

if [[ $# -lt 2 ]]; then
  echo "Usage: $0 <app name> <bundle id> [extension dir]" >&2
  exit 2
fi

APP_NAME="$1"
BUNDLE_ID="$2"
EXTENSION_DIR="${3:-dist/extension/safari}"
PROJECT_DIR="dist/safari-xcode"
OUT_DIR="dist/safari"
BUILD_LOG="$PROJECT_DIR/xcodebuild.log"

if [[ "$(uname)" != "Darwin" ]]; then
  echo "Safari packaging needs macOS with Xcode. Use the 'safari' job in CI instead." >&2
  exit 1
fi

[[ -f "$EXTENSION_DIR/manifest.json" ]] || bun run build:extension

rm -rf "$PROJECT_DIR" "$OUT_DIR"
mkdir -p "$PROJECT_DIR"

xcrun safari-web-extension-converter "$EXTENSION_DIR" \
  --project-location "$PROJECT_DIR" \
  --app-name "$APP_NAME" \
  --bundle-identifier "$BUNDLE_ID" \
  --macos-only \
  --swift \
  --copy-resources \
  --no-open \
  --no-prompt \
  --force

# The converter derives the extension's bundle ID on its own, and it isn't always
# prefixed with --bundle-identifier, which Xcode rejects ("Embedded binary's bundle
# identifier is not prefixed with the parent app's bundle identifier"). Force
# "<app id>.Extension" everywhere the converter wrote its own ID: the Xcode project
# and the app's Swift code, which uses it to show the extension's state.
PROJECT_FILES="$PROJECT_DIR/$APP_NAME"
PBXPROJ="$PROJECT_FILES/$APP_NAME.xcodeproj/project.pbxproj"
EXT_BUNDLE_ID="$BUNDLE_ID.Extension"

bundle_ids() {
  sed -nE 's/.*PRODUCT_BUNDLE_IDENTIFIER = "?([^";]+)"?;.*/\1/p' "$PBXPROJ" | sort -u
}

echo "Bundle IDs from the converter:"
bundle_ids | sed 's/^/  /'

{ bundle_ids | grep -vxF -e "$BUNDLE_ID" -e "$EXT_BUNDLE_ID" || true; } |
  while IFS= read -r old; do
    echo "Renaming extension bundle ID: $old -> $EXT_BUNDLE_ID"
    { grep -rlF -- "$old" "$PROJECT_FILES" || true; } | while IFS= read -r file; do
      OLD="$old" NEW="$EXT_BUNDLE_ID" perl -pi -e 's/\Q$ENV{OLD}\E/$ENV{NEW}/g' "$file"
    done
  done

if bundle_ids | grep -vxF -e "$BUNDLE_ID" -e "$EXT_BUNDLE_ID" | grep -q .; then
  echo "Unexpected bundle IDs remain in $PBXPROJ:" >&2
  bundle_ids >&2
  exit 1
fi

# Build unsigned: with no Apple Developer team, Xcode's own signing makes the app
# and its embedded extension fail ValidateEmbeddedBinary. Both are signed
# consistently below instead.
if ! xcodebuild \
  -project "$PROJECT_DIR/$APP_NAME/$APP_NAME.xcodeproj" \
  -scheme "$APP_NAME" \
  -configuration Release \
  -derivedDataPath "$PROJECT_DIR/DerivedData" \
  CODE_SIGNING_ALLOWED=NO \
  CODE_SIGNING_REQUIRED=NO \
  CODE_SIGN_IDENTITY="" \
  build >"$BUILD_LOG" 2>&1; then
  echo "xcodebuild failed. Errors (full log: $BUILD_LOG):" >&2
  grep -E "error:|\*\* BUILD FAILED \*\*" "$BUILD_LOG" >&2 || tail -n 50 "$BUILD_LOG" >&2
  exit 1
fi

APP="$PROJECT_DIR/DerivedData/Build/Products/Release/$APP_NAME.app"
APPEX="$APP/Contents/PlugIns/$APP_NAME Extension.appex"

# Safari only loads sandboxed extensions, so sign with the converter's entitlements.
# Inside-out: the extension first, then the app that contains it.
APP_ENTITLEMENTS="$(find "$PROJECT_DIR/$APP_NAME" -name "*.entitlements" ! -name "*Extension*" | head -n 1)"
EXT_ENTITLEMENTS="$(find "$PROJECT_DIR/$APP_NAME" -name "*Extension*.entitlements" | head -n 1)"

sign() {
  local entitlements="$1" target="$2"
  local args=(--force --sign - --timestamp=none)
  [[ -n "$entitlements" ]] && args+=(--entitlements "$entitlements")
  codesign "${args[@]}" "$target"
}

sign "$EXT_ENTITLEMENTS" "$APPEX"
sign "$APP_ENTITLEMENTS" "$APP"
codesign --verify --deep --strict --verbose=2 "$APP"

mkdir -p "$OUT_DIR"
cp -R "$APP" "$OUT_DIR/"
echo "Built $OUT_DIR/$APP_NAME.app"
