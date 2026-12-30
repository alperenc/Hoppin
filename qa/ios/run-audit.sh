#!/usr/bin/env bash
# Use an existing generic simulator; never create or clone a Hoppin-specific one.
set -euo pipefail
cd "$(dirname "$0")/../.."
: "${HOPPIN_QA_SIMULATOR_ID:?Set the UDID of the existing generic simulator}"
MODE="${1:-offline}"
THEME="${2:-light}"
[[ "$MODE" = offline || "$MODE" = auth ]]
[[ "$THEME" = light || "$THEME" = dark ]]
SIM="$HOPPIN_QA_SIMULATOR_ID"
xcrun simctl list devices booted | grep -F "$SIM" >/dev/null
original="$(xcrun simctl ui "$SIM" appearance)"
trap 'if [[ "$original" = light || "$original" = dark ]]; then xcrun simctl ui "$SIM" appearance "$original" || true; fi' EXIT
xcrun simctl ui "$SIM" appearance "$THEME"
args=( -workspace ios/HoppinDev.xcworkspace -scheme HoppinInteractionAudit
  -configuration Release -destination "platform=iOS Simulator,id=$SIM"
  -derivedDataPath "$PWD/ios/DerivedDataSimulator" -parallel-testing-enabled NO
  -maximum-concurrent-test-simulator-destinations 1 -jobs 3
  -resultBundlePath "${TMPDIR:-/tmp}/hoppin-audit-$MODE-$THEME-$(date +%s).xcresult" )
export HOPPIN_PERSONAL_BUILD=1
if [[ "$MODE" = auth ]]; then
  unset EXPO_NO_DOTENV
  xcodebuild "${args[@]}" -only-testing:HoppinInteractionUITests/HoppinInteractionUITests/testSignedOutAuth test
else
  export EXPO_NO_DOTENV=1
  unset EXPO_PUBLIC_SUPABASE_URL EXPO_PUBLIC_SUPABASE_ANON_KEY EXPO_PUBLIC_HOPPIN_PLACES_PROXY_URL
  xcodebuild "${args[@]}" -only-testing:HoppinInteractionUITests/HoppinInteractionUITests/testOfflineCoreScreens -only-testing:HoppinInteractionUITests/HoppinInteractionUITests/testOfflineComposerDrafts -only-testing:HoppinInteractionUITests/HoppinInteractionUITests/testOfflinePostSaveRitual test
fi
