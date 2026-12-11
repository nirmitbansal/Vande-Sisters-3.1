#!/bin/bash
set -e

BASE_URL="https://raw.githubusercontent.com/nirmitbansal/Vande-Sister-3.1/main/extension"
TARGET_DIR="$HOME/Vande-Sister-3.1"

echo "============================================"
echo "  Updating Vande Sister 3.1 Chrome Extension"
echo "============================================"
echo ""

mkdir -p "$TARGET_DIR"

for FILE in manifest.json background.js content.js bridge.js popup.html popup.js icon.png; do
  echo "Downloading $FILE..."
  if ! curl -fsSL "$BASE_URL/$FILE" -o "$TARGET_DIR/$FILE"; then
    echo ""
    echo "[ERROR] Failed to download $FILE."
    echo "Check your internet connection or confirm the GitHub repo is live and public."
    read -n 1 -s -r -p "Press any key to close..."
    exit 1
  fi
done

echo ""
echo "============================================"
echo "  Update Complete!"
echo "  Folder: $TARGET_DIR"
echo ""
echo "  Next: Open chrome://extensions and click"
echo "  Reload on \"Vande Sister 3.1\"."
echo "============================================"
read -n 1 -s -r -p "Press any key to close..."