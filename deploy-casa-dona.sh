#!/usr/bin/env bash
set -euo pipefail

PROJECT_ID="casadona"
SITE_ID="casadona"

echo "=== Casa Doña Private Resort — Firebase Hosting Deploy ==="
echo "Firebase project: ${PROJECT_ID} (307830935082)"
echo "Live URL:         https://${SITE_ID}.web.app"

if ! command -v firebase >/dev/null 2>&1; then
  echo "Installing firebase-tools globally..."
  npm install -g firebase-tools
fi

echo "Building production bundle (dist/)..."
npm run build

echo "Deploying to Firebase Hosting (${SITE_ID}.web.app)..."
firebase deploy --only "hosting:${SITE_ID}" --project "${PROJECT_ID}"

echo ""
echo "Done! Live URL: https://${SITE_ID}.web.app"
