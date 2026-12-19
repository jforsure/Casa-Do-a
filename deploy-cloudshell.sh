#!/usr/bin/env bash
set -euo pipefail

PROJECT_ID="casadona"
SITE_ID="casadona"

echo "=== Casa Doña Private Resort — Cloud Shell Deployment ==="
echo "Target Firebase Project: ${PROJECT_ID}"
echo "Live Hosting URL:        https://${SITE_ID}.web.app"

gcloud config set project "${PROJECT_ID}"
gcloud services enable firebasehosting.googleapis.com

if ! command -v firebase >/dev/null 2>&1; then
  npm install -g firebase-tools
fi

npm install --no-audit --no-fund --legacy-peer-deps
npm run build
firebase deploy --only hosting --project "${PROJECT_ID}"

echo ""
echo "=== Deployment Complete ==="
echo "Hosting URL: https://${SITE_ID}.web.app"
echo "Alt URL:     https://${SITE_ID}.firebaseapp.com"
