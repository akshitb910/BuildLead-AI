#!/usr/bin/env bash
set -euo pipefail

# Builds, aligns, and signs the BuildLead AI Android Release APK directly using
# the local Android SDK (aapt2, javac, d8, zipalign, apksigner) — zero Maven downloads required.
#
# Required env vars for signing:
#   BUILDLEAD_KEYSTORE_PATH
#   BUILDLEAD_KEYSTORE_PASSWORD
#   BUILDLEAD_KEY_ALIAS
#   BUILDLEAD_KEY_PASSWORD

ROOT_DIR="$(cd "$(dirname "$0")/.." && pwd)"
SDK_DIR="${ANDROID_HOME:-/opt/android-sdk}"
BUILD_TOOLS="${SDK_DIR}/build-tools/35.0.0"
PLATFORM_JAR="${SDK_DIR}/platforms/android-35/android.jar"

WORK_DIR="${ROOT_DIR}/android/app/build/sdk-release"
OUT_DIR="${ROOT_DIR}/android/app/build/outputs/apk/release"
RES_DIR="${ROOT_DIR}/android/app/src/main/res"
MANIFEST="${ROOT_DIR}/android/app/src/main/AndroidManifest.xml"
JAVA_SRC="${ROOT_DIR}/android/app/src/main/java/com/akshitb/buildleadai/MainActivity.java"

rm -rf "$WORK_DIR"
mkdir -p "$WORK_DIR/compiled-res" "$WORK_DIR/gen" "$WORK_DIR/classes" "$WORK_DIR/dex" "$OUT_DIR"

echo "1/5 Compiling Android resources with aapt2..."
"${BUILD_TOOLS}/aapt2" compile --dir "$RES_DIR" -o "$WORK_DIR/compiled-res/res.zip"

echo "2/5 Linking APK resources & manifest..."
"${BUILD_TOOLS}/aapt2" link \
  -o "$WORK_DIR/unsigned.apk" \
  -I "$PLATFORM_JAR" \
  --manifest "$MANIFEST" \
  --java "$WORK_DIR/gen" \
  --min-sdk-version 23 \
  --target-sdk-version 35 \
  --version-code 1 \
  --version-name "1.0.0" \
  "$WORK_DIR/compiled-res/res.zip"

echo "3/5 Compiling Java sources..."
javac -source 11 -target 11 \
  -classpath "$PLATFORM_JAR" \
  -d "$WORK_DIR/classes" \
  "$JAVA_SRC" \
  "$WORK_DIR/gen/com/akshitb/buildleadai/R.java"

echo "4/5 Converting bytecode to Android DEX with d8..."
"${BUILD_TOOLS}/d8" \
  --release \
  --min-api 23 \
  --lib "$PLATFORM_JAR" \
  --output "$WORK_DIR/dex" \
  $(find "$WORK_DIR/classes" -name "*.class")

(cd "$WORK_DIR/dex" && zip -q -u "$WORK_DIR/unsigned.apk" classes.dex)

echo "5/5 Aligning & signing release APK..."
"${BUILD_TOOLS}/zipalign" -f -p 4 "$WORK_DIR/unsigned.apk" "$WORK_DIR/aligned.apk"

FINAL_APK="${OUT_DIR}/app-release.apk"
"${BUILD_TOOLS}/apksigner" sign \
  --ks "${BUILDLEAD_KEYSTORE_PATH}" \
  --ks-pass "pass:${BUILDLEAD_KEYSTORE_PASSWORD}" \
  --ks-key-alias "${BUILDLEAD_KEY_ALIAS}" \
  --key-pass "pass:${BUILDLEAD_KEY_PASSWORD}" \
  --v1-signing-enabled true \
  --v2-signing-enabled true \
  --v3-signing-enabled true \
  --out "$FINAL_APK" \
  "$WORK_DIR/aligned.apk"

"${BUILD_TOOLS}/apksigner" verify --verbose "$FINAL_APK"
ls -lh "$FINAL_APK"
