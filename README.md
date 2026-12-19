# Pearl of Morong — Resort Website & Booking Platform

Coastal beachfront resort website for **Pearl of Morong** (Morong, Bataan, Philippines) featuring curated accommodations, an interactive floorplan booking wizard (deposit-only online transfers + pay-at-counter Pencil Bookings), a Google Apps Script mail sender (`POM_MailDeliverySystem`), password-locked Receptionist & Administrator portals (`/portal`), and Firebase Hosting + Cloud Run deployment.

## Tech Stack
- **Frontend**: React 19, TypeScript, Vite 8, Tailwind CSS v4, Lucide Icons, Google Maps Platform
- **Backend API**: Express (`server.ts` on Node 22) for `/api/bookings` and `/api/staff/*`
- **Database & Hosting**: Firebase Firestore (`pearl-of-morong` / DB `ai-studio-52dde185-93a0-4679-9c78-ab6ec2e50766`), Firebase Hosting, Google Cloud Run (`asia-east1`)
- **Email Automation**: Google Apps Script Web App (`google-apps-script/BookingMailSender.gs`)

## 1. Deploy from a Downloaded GitHub ZIP in Google Cloud Shell

1. Download the repository ZIP from GitHub and upload it into **Google Cloud Shell** (three-dots menu → **Upload**).
2. Extract the ZIP and enter the folder:
   ```bash
   unzip pearl-of-morong-*.zip
   cd pearl-of-morong-*
   ```
3. Create your `.env` file from `.env.example` and fill in your credentials:
   ```bash
   cp .env.example .env
   nano .env
   ```
   Key values to set in `.env`:
   - `VITE_GOOGLE_MAPS_API_KEY`: Google Maps JavaScript / Places API key (optional)
   - `GOOGLE_SCRIPT_URL`: Your **POM_MailDeliverySystem** Web App `/exec` URL
   - `DESIGNATED_BOOKING_EMAILS`: Comma-separated resort desk emails
   - `ADMIN_PANEL_PASSWORD` & `RECEPTIONIST_PANEL_PASSWORD`: Distinct staff portal passwords
4. Sign in to Firebase CLI inside Cloud Shell (once per session):
   ```bash
   firebase login --no-localhost
   ```
5. Run the automated Cloud Shell deployment script (builds `dist/`, deploys `/api/**` to Cloud Run `asia-east1`, and publishes Firebase Hosting + Firestore rules):
   ```bash
   bash deploy-cloudshell.sh
   ```

## 2. Deploy or Update Google Apps Script (`POM_MailDeliverySystem`)

1. Open [script.google.com](https://script.google.com) and open **POM_MailDeliverySystem**.
2. Replace everything in `Code.gs` with the contents of `google-apps-script/BookingMailSender.gs`.
3. Click **Deploy → Manage deployments → Edit → Version: New version → Deploy**.
4. Keep the `/exec` URL saved in `GOOGLE_SCRIPT_URL` in `.env` (or Settings → Secrets).

## 3. Payment & Staff Portal Rules
- **Deposit-Only & Pay at Counter**: Guests may only send a partial reservation deposit online (GCash or BDO/BPI Bank Transfer) or pay at the resort counter upon arrival (logged as a tentative Pencil Booking). Full online payments are disabled.
- **Staff & Admin Portal (`/portal`)**: Click the top Pearl of Morong emblem in the header to reveal the portal link. Receptionists can confirm bookings (which emails check-in steps to the guest) and send custom guest notifications; Administrators verify payment deposit receipts.
