#!/usr/bin/env bash
# Wraps dist/extension/safari in a macOS app with Xcode, which is the only way
# to run a Safari Web Extension. Needs macOS with Xcode (used locally and in CI).
#
# Output: dist/safari/Video Playback Autoresume.app (ad-hoc signed, for local use).
# To load it: open the app once, then in Safari enable Settings > Developer >
# "Allow unsigned extensions" and turn the extension on in Settings > Extensions.
set -euo pipefail

APP_NAME="Video Playback Autoresume"
BUNDLE_ID="io.github.g-t-georgiev.video-playback-autoresume"
EXTENSION_DIR="dist/extension/safari"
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
