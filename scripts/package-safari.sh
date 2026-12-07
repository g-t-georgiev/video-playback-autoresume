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

if [[ "$(uname)" != "Darwin" ]]; then
  echo "Safari packaging needs macOS with Xcode. Use the 'safari' job in CI instead." >&2
  exit 1
fi

[[ -f "$EXTENSION_DIR/manifest.json" ]] || bun run build:extension

rm -rf "$PROJECT_DIR" "$OUT_DIR"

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

xcodebuild \
  -project "$PROJECT_DIR/$APP_NAME/$APP_NAME.xcodeproj" \
  -scheme "$APP_NAME" \
  -configuration Release \
  -derivedDataPath "$PROJECT_DIR/DerivedData" \
  CODE_SIGN_IDENTITY="-" \
  CODE_SIGN_STYLE=Manual \
  DEVELOPMENT_TEAM="" \
  build

mkdir -p "$OUT_DIR"
cp -R "$PROJECT_DIR/DerivedData/Build/Products/Release/$APP_NAME.app" "$OUT_DIR/"
echo "Built $OUT_DIR/$APP_NAME.app"
