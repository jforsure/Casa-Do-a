# Casa Doña Private Resort — Malolos, Bulacan

Minimal, elegant private resort website for **Casa Doña Private Resort** (Malolos, Bulacan · Near NLEX Exit), featuring real resort photography, Unlimited Pax Promo showcase, all 7 verified amenities, a one-page reservation inquiry builder with Messenger copy summary and downloadable QR pass, and a clean Admin Panel (`/admin`).

## Local Development

```bash
npm install
npm run dev
```

Open `http://localhost:3000` for the guest site and `http://localhost:3000/admin` for the Admin Panel.

## Deploy to Firebase Hosting (`casadona.web.app`)

```bash
gcloud config set project casadona
gcloud services enable firebasehosting.googleapis.com
firebase login --no-localhost
firebase use casadona
npm run build
firebase deploy --only hosting --project casadona
```

Or run `./deploy-casa-dona.sh` directly.

## Key Routes

- `/` — Casa Doña Private Resort public showcase & reservation inquiry form
- `/admin` (or `/portal`) — Admin Panel with 3 sample bookings, inquiry status tracking, Messenger replies, CSV export, QR pass viewer, and Resort Info editor
