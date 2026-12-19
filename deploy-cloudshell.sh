#!/usr/bin/env bash
set -euo pipefail

PROJECT_ID="pearl-of-morong"
REGION="asia-east1"
SERVICE_NAME="pearl-of-morong-api"

echo "=== Pearl of Morong — Cloud Shell Deployment ==="
echo "Target Firebase / GCP Project: ${PROJECT_ID}"
echo "Cloud Run Region & Service:    ${REGION} / ${SERVICE_NAME}"

# 1. Load .env if present
if [[ -f ".env" ]]; then
  echo "Loading configuration from .env ..."
  set -a
  # shellcheck disable=SC1091
  source .env
  set +a
else
  echo "No .env file found. Creating one from .env.example ..."
  cp .env.example .env
fi

if [[ -z "${SESSION_SECRET:-}" ]]; then
  SESSION_SECRET="$(node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))")"
  export SESSION_SECRET
fi

# 2. Verify tooling
if ! command -v gcloud >/dev/null 2>&1; then
  echo "ERROR: gcloud CLI not found. Run this script inside Google Cloud Shell."
  exit 1
fi

if ! command -v firebase >/dev/null 2>&1; then
  echo "Installing firebase-tools into ~/.npm-global ..."
  mkdir -p "${HOME}/.npm-global"
  npm config set prefix "${HOME}/.npm-global"
  npm install -g firebase-tools
  export PATH="${HOME}/.npm-global/bin:${PATH}"
fi

# 3. Enable free Firebase Hosting & Firestore APIs
gcloud config set project "${PROJECT_ID}" >/dev/null 2>&1 || true
echo "Enabling Firebase Hosting & Firestore APIs..."
gcloud services enable firebasehosting.googleapis.com firestore.googleapis.com || true

# 4. Install dependencies and build Vite production bundle (dist/)
echo "Installing npm packages and building Vite production bundle..."
npm install --no-audit --no-fund --legacy-peer-deps
npm run build

# 5. Check whether billing is enabled for optional Cloud Run API backend
BILLING_ENABLED="$(gcloud billing projects describe "${PROJECT_ID}" --format='value(billingEnabled)' 2>/dev/null || echo 'False')"

if [[ "${BILLING_ENABLED}" == "True" || "${BILLING_ENABLED}" == "true" ]]; then
  echo "Billing is enabled. Deploying Cloud Run backend (${SERVICE_NAME})..."
  gcloud services enable \
    run.googleapis.com \
    cloudbuild.googleapis.com \
    artifactregistry.googleapis.com

  TMP_ENV_YAML="$(mktemp /tmp/pom-env-XXXXXX.yaml)"
  trap 'rm -f "${TMP_ENV_YAML}"' EXIT

  node -e '
  const fs = require("node:fs");
  const keys = [
    "GOOGLE_SCRIPT_URL",
    "VITE_GOOGLE_SCRIPT_URL",
    "DESIGNATED_BOOKING_EMAILS",
    "ADMIN_PANEL_PASSWORD",
    "RECEPTIONIST_PANEL_PASSWORD",
    "SESSION_SECRET"
  ];
  const lines = ["NODE_ENV: \"production\""];
  for (const k of keys) {
    const val = process.env[k];
    if (val && val.trim()) {
      lines.push(`${k}: ${JSON.stringify(val.trim())}`);
    }
  }
  fs.writeFileSync(process.argv[1], lines.join("\n") + "\n", { mode: 0o600 });
  ' "${TMP_ENV_YAML}"

  gcloud run deploy "${SERVICE_NAME}" \
    --source . \
    --region "${REGION}" \
    --platform managed \
    --allow-unauthenticated \
    --port 8080 \
    --env-vars-file "${TMP_ENV_YAML}"

  node -e '
  const fs = require("node:fs");
  const cfg = JSON.parse(fs.readFileSync("firebase.json", "utf8"));
  cfg.hosting.rewrites = [
    { source: "/api/**", run: { serviceId: "'"${SERVICE_NAME}"'", region: "'"${REGION}"'" } },
    { source: "**", destination: "/index.html" }
  ];
  fs.writeFileSync("firebase.json", JSON.stringify(cfg, null, 2) + "\n");
  '
else
  echo "No GCP billing account linked — using free Spark-tier Firebase Hosting + Firestore + Apps Script mode."
fi

# 6. Deploy Firebase Hosting and Firestore rules
echo "Deploying Firebase Hosting and Firestore rules..."
firebase deploy --only hosting,firestore:rules --project "${PROJECT_ID}"

echo ""
echo "=== Deployment Complete ==="
echo "Hosting URL: https://${PROJECT_ID}.web.app"
echo "Alt URL:     https://${PROJECT_ID}.firebaseapp.com"
