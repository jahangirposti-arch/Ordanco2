#!/usr/bin/env bash
# Builds an unsigned, Release, arm64 device IPA for Ondarco. Runs on macOS with Xcode and CocoaPods
# (GitHub Actions `macos-26`, or a local Mac). The IPA is signed later by Sideloadly / AltStore / SideStore.
#
#   bash scripts/build-unsigned-ipa.sh          # from the project root, after `npm ci`
#
# Environment (all optional):
#   BUILD_NUMBER   CFBundleVersion written into the app, and what the version in app.json goes up by
#                  (default: 1, or the GitHub run number in CI)
#   OUTPUT_DIR     where the IPA is written (default: build/ios)
#   SKIP_PREBUILD  set to 1 to reuse an existing ios/ directory
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"

[[ "$(uname -s)" == "Darwin" ]] || { echo "error: iOS builds need macOS and Xcode (use the GitHub Actions workflow)." >&2; exit 1; }

OUTPUT_DIR="${OUTPUT_DIR:-$ROOT/build/ios}"
DERIVED="$ROOT/build/ios-derived"
BUILD_NUMBER="${BUILD_NUMBER:-${GITHUB_RUN_NUMBER:-1}}"
APP_NAME="$(node -p "require('./app.json').expo.name")"
# The version in app.json. One of three numbers takes the build number too; one of two stays, and CFBundleVersion tells the builds apart.
APP_VERSION="$(node scripts/bump-version.mjs --by "$BUILD_NUMBER")"
SAFE_NAME="$(printf '%s' "$APP_NAME" | tr -cs 'A-Za-z0-9._-' '-')"
IPA="$OUTPUT_DIR/${SAFE_NAME}-${APP_VERSION}-${BUILD_NUMBER}-unsigned.ipa"

group() { [[ -n "${GITHUB_ACTIONS:-}" ]] && echo "::group::$*" || echo "==> $*"; }
endgroup() { [[ -n "${GITHUB_ACTIONS:-}" ]] && echo "::endgroup::" || true; }
warn() { [[ -n "${GITHUB_ACTIONS:-}" ]] && echo "::warning::$*" || echo "warning: $*" >&2; }
fail() { [[ -n "${GITHUB_ACTIONS:-}" ]] && echo "::error::$*" || echo "error: $*" >&2; exit 1; }

group "Toolchain"
xcodebuild -version
echo "Node $(node --version) · CocoaPods $(pod --version)"
echo "Building $APP_NAME $APP_VERSION ($BUILD_NUMBER)"
endgroup

# 1. Native project (CNG): ios/ is generated from app.json, config plugins and modules/, never committed.
if [[ "${SKIP_PREBUILD:-0}" != "1" ]]; then
  group "expo prebuild (ios)"
  npx expo prebuild --platform ios --clean --no-install
  endgroup
fi

PLIST="$(find ios -maxdepth 2 -name Info.plist -not -path '*/Pods/*' -not -path '*/Tests/*' | head -n 1)"
[[ -f "$PLIST" ]] || fail "Info.plist not found under ios/"
/usr/libexec/PlistBuddy -c "Set :CFBundleVersion $BUILD_NUMBER" "$PLIST"
/usr/libexec/PlistBuddy -c "Set :CFBundleShortVersionString $APP_VERSION" "$PLIST"

# 2. Entitlements audit: these keys need a paid Apple Developer Program membership and break free-Apple-ID signing.
group "Entitlements audit"
PAID_ONLY='aps-environment|com\.apple\.developer\.(icloud|ubiquity|associated-domains|applesignin|in-app-payments|healthkit|homekit|siri|networking|nfc|pass-type|usernotifications\.(critical|time-sensitive)|carplay|game-center|weatherkit|family-controls)|com\.apple\.security\.application-groups'
for entitlements in $(find ios -maxdepth 2 -name '*.entitlements' -not -path '*/Pods/*'); do
  echo "$entitlements:"; cat "$entitlements"; echo
  if grep -Eq "<key>($PAID_ONLY)" "$entitlements"; then
    warn "$entitlements requests capabilities a free Apple ID cannot sign: $(grep -Eo "<key>($PAID_ONLY)[^<]*" "$entitlements" | sed 's/<key>//' | tr '\n' ' ')"
  fi
done
endgroup

# 3. Native dependencies.
group "pod install"
# Most failures here are the download server's, and pass at the second try.
(cd ios && { pod install || { warn "pod install failed: trying again"; sleep 10; pod install --repo-update; }; })
endgroup

# 4. Workspace or project, and the app scheme.
WORKSPACE="$(find ios -maxdepth 1 -name '*.xcworkspace' | head -n 1)"
PROJECT="$(find ios -maxdepth 1 -name '*.xcodeproj' | head -n 1)"
if [[ -n "$WORKSPACE" ]]; then CONTAINER=(-workspace "$WORKSPACE"); elif [[ -n "$PROJECT" ]]; then CONTAINER=(-project "$PROJECT"); else fail "No Xcode workspace or project in ios/"; fi
SCHEME="$(xcodebuild -list -json "${CONTAINER[@]}" 2>/dev/null | node -e '
  const list = JSON.parse(require("fs").readFileSync(0, "utf8"));
  const schemes = (list.workspace || list.project).schemes || [];
  const want = process.argv[1];
  process.stdout.write(schemes.find(s => s === want) || schemes.find(s => !/^Pods|^React|^Expo|^hermes/i.test(s)) || "");
' "$(basename "${PROJECT:-x}" .xcodeproj)")"
[[ -n "$SCHEME" ]] || fail "Could not determine the app scheme"
echo "Container: ${CONTAINER[*]} · Scheme: $SCHEME"

# 5. Release build for physical devices, with code signing disabled.
group "xcodebuild (Release, iphoneos, arm64, unsigned)"
rm -rf "$DERIVED"
mkdir -p "$OUTPUT_DIR"
LOG="$OUTPUT_DIR/xcodebuild.log"
set +e
xcodebuild "${CONTAINER[@]}" \
  -scheme "$SCHEME" \
  -configuration Release \
  -sdk iphoneos \
  -destination 'generic/platform=iOS' \
  -derivedDataPath "$DERIVED" \
  -skipPackagePluginValidation -skipMacroValidation \
  ARCHS=arm64 ONLY_ACTIVE_ARCH=NO \
  CODE_SIGNING_ALLOWED=NO CODE_SIGNING_REQUIRED=NO CODE_SIGN_IDENTITY="" \
  DEVELOPMENT_TEAM="" PROVISIONING_PROFILE_SPECIFIER="" \
  COMPILER_INDEX_STORE_ENABLE=NO \
  build > "$LOG" 2>&1
STATUS=$?
set -e
{ grep -E '(warning|error): ' "$LOG" | grep -v '/Pods/' | sort -u | tail -n 40; } || true
if [[ $STATUS -ne 0 ]]; then
  echo "---- errors ----"; { grep -E 'error:|\*\* BUILD FAILED|Command .* failed' "$LOG" | sed -n '1,80p'; } || true
  echo "---- last lines ----"; tail -n 120 "$LOG"
  fail "xcodebuild failed (full log: $LOG)"
fi
tail -n 3 "$LOG"
endgroup

# 6. Package Payload/<App>.app into an IPA.
group "Package IPA"
APP="$(find "$DERIVED/Build/Products/Release-iphoneos" -maxdepth 1 -name '*.app' -type d | head -n 1)"
[[ -d "$APP" ]] || fail "No .app bundle in $DERIVED/Build/Products/Release-iphoneos"
STAGE="$(mktemp -d)"
mkdir -p "$STAGE/Payload"
ditto "$APP" "$STAGE/Payload/$(basename "$APP")"
rm -f "$IPA"
(cd "$STAGE" && zip -qry -X "$IPA" Payload)
rm -rf "$STAGE"
ls -lh "$IPA"
endgroup

# 7. Validate structure, architecture and platform.
group "Validate IPA"
EXE="$(/usr/libexec/PlistBuddy -c 'Print :CFBundleExecutable' "$APP/Info.plist")"
APP_DIR="Payload/$(basename "$APP")"
LISTING="$(unzip -l "$IPA")"
grep -q " $APP_DIR/$EXE$" <<<"$LISTING" || fail "IPA is missing $APP_DIR/$EXE"
grep -q " $APP_DIR/Info.plist$" <<<"$LISTING" || fail "IPA is missing $APP_DIR/Info.plist"
[[ -f "$APP/main.jsbundle" ]] || fail "main.jsbundle is not embedded: the Release app would look for a Metro server"
ARCHS_FOUND="$(lipo -archs "$APP/$EXE")"
[[ " $ARCHS_FOUND " == *" arm64 "* ]] || fail "Executable architectures are '$ARCHS_FOUND', expected arm64"
BUILD_INFO="$(xcrun vtool -show-build "$APP/$EXE")"
grep -Eq 'platform[[:space:]]+IOS([[:space:]]|$)' <<<"$BUILD_INFO" || fail "Executable is not built for the iOS device platform"
for framework in "$APP"/Frameworks/*.framework; do
  [[ -d "$framework" ]] || continue
  binary="$framework/$(/usr/libexec/PlistBuddy -c 'Print :CFBundleExecutable' "$framework/Info.plist" 2>/dev/null || basename "$framework" .framework)"
  if [[ -f "$binary" ]]; then
    [[ " $(lipo -archs "$binary") " == *" arm64 "* ]] || fail "$(basename "$framework") has no arm64 slice"
  fi
done
if codesign -dv "$APP" >/dev/null 2>&1; then warn "The app bundle carries a signature; signers will replace it"; else echo "Signature: none (unsigned, ready for external signing)"; fi
echo "Bundle id:   $(/usr/libexec/PlistBuddy -c 'Print :CFBundleIdentifier' "$APP/Info.plist")"
echo "Version:     $(/usr/libexec/PlistBuddy -c 'Print :CFBundleShortVersionString' "$APP/Info.plist") ($(/usr/libexec/PlistBuddy -c 'Print :CFBundleVersion' "$APP/Info.plist"))"
echo "Minimum iOS: $(/usr/libexec/PlistBuddy -c 'Print :MinimumOSVersion' "$APP/Info.plist")"
echo "Executable:  $EXE ($ARCHS_FOUND, iOS device)"
echo "Background:  $(/usr/libexec/PlistBuddy -c 'Print :UIBackgroundModes' "$APP/Info.plist" | tr -d '\n ')"
echo "Size:        $(du -sh "$APP" | cut -f1) app, $(du -h "$IPA" | cut -f1) IPA"
endgroup

echo "IPA: $IPA"
if [[ -n "${GITHUB_OUTPUT:-}" ]]; then
  { echo "ipa=$IPA"; echo "name=$(basename "$IPA" .ipa)"; echo "log=$LOG"; } >> "$GITHUB_OUTPUT"
fi
