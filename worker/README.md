# Gemini KTP OCR — Shabar Tour

Standalone OCR API for the Shabar Tour jemaah application. It runs on Cloudflare Workers and calls the Gemini Developer API directly with the KTP image. It does not use Firebase Cloud Functions, Document AI, Tesseract.js, PaddleOCR, or Firebase Storage.

## Request flow

1. The browser compresses the selected KTP photo to JPEG (maximum 6 MB).
2. The browser obtains a fresh Firebase Authentication ID token.
3. The browser sends the photo and ID token to this Worker over HTTPS.
4. The Worker validates the token through Firebase Authentication, reads `users/{uid}` through the Firestore REST API using the same user token, and permits only active Admin/Staff profiles.
5. The Worker sends the image directly to Gemini 3.5 Flash-Lite and requests structured JSON.
6. The Worker returns the extracted fields to the browser. It does not write the image or the OCR result to Firestore, Cloud Storage, Cloudflare storage, or logs.

The existing Firebase callable functions for Admin user provisioning are separate and are not changed by this OCR migration.

## Prerequisites

- A Cloudflare account with Workers enabled.
- A Gemini API key from [Google AI Studio](https://aistudio.google.com/).
- A Firebase Web API key for project `umroh-app-database` (the same public key configured in the current Firebase web app).

For KTP and other sensitive identity documents, use a Gemini API Paid Tier project. Google's Gemini API pricing documentation states that Paid Tier prompts and responses are not used to improve Google products; Free Tier content may be used to improve products. See [Gemini API pricing and data use](https://ai.google.dev/gemini-api/docs/pricing).

## Configure and deploy

From the repository root:

```bash
cd worker
npx wrangler@latest login
npx wrangler@latest secret put GEMINI_API_KEY
npx wrangler@latest secret put FIREBASE_API_KEY
npx wrangler@latest deploy
```

Paste the values when prompted. Do not commit API keys or place them in `wrangler.toml`.

The Worker uses these non-secret settings from `wrangler.toml`:

- `FIREBASE_PROJECT_ID=umroh-app-database`
- `GEMINI_MODEL=gemini-3.5-flash-lite`
- `ALLOWED_ORIGINS=https://shabartour.github.io` plus localhost origins for development

After deployment, Wrangler prints a URL similar to:

`https://shabar-tour-ktp-ocr.<your-cloudflare-subdomain>.workers.dev`

The OCR endpoint is:

`https://shabar-tour-ktp-ocr.<your-cloudflare-subdomain>.workers.dev/api/ktp/scan`

## Connect the GitHub Pages frontend

Open `assets/ocr-config.js` and replace the empty endpoint with the deployed endpoint, including `/api/ktp/scan`:

```js
window.SHABAR_OCR_API_URL = "https://shabar-tour-ktp-ocr.<your-cloudflare-subdomain>.workers.dev/api/ktp/scan";
```

Commit the change to `main`. GitHub Pages will publish the updated application.

## Local checks

From the repository root:

```bash
npm test --prefix worker
node --check worker/src/index.js
node --check worker/src/ktp.js
```

To run the Worker locally after configuring Wrangler secrets:

```bash
cd worker
npx wrangler@latest dev
```

The local web origin must be included in `ALLOWED_ORIGINS`.

## Security and privacy

- Gemini API key and Firebase API key are encrypted Cloudflare Worker secrets. They are never exposed to the browser.
- A Firebase ID token is required. Firebase Auth validates the token, including expiry and account status.
- Firestore Rules enforce the user's permission to read their own `users/{uid}` profile. The Worker independently checks `aktif === true` and role Admin/Staff.
- CORS allows only configured web origins. CORS is not an authentication mechanism; Firebase token and role checks are mandatory.
- Only JPEG and PNG images are accepted. MIME type, Base64 format, image signature, and a 6 MB decoded-size limit are checked.
- Requests and responses use `Cache-Control: no-store`. The Worker does not log request bodies, images, ID tokens, Gemini responses, or extracted KTP fields.
- Images are sent to Gemini for inference only; this Worker contains no upload or persistence logic. Review Gemini Paid Tier data-use terms and organizational privacy requirements before production.
- The Worker includes a per-staff rate-limit binding (10 scans per 60-second window, approximate per Cloudflare edge location). It is a protective throttle, not a strict global quota.
- Configure Gemini API quotas and budget alerts in Google AI Studio/Cloud billing. Cloudflare Workers Free has a separate daily request limit; check current limits before production use.
- AI output can be inaccurate. Staff must verify NIK, name, date of birth, and address against the original KTP before saving.

## Error handling

- `401`: login expired or token invalid.
- `403`: profile is inactive, role is not Admin/Staff, or origin is not allowed.
- `413`: image exceeds the request or 6 MB image limit.
- `429`: Gemini API quota reached.
- `502/503`: Gemini or upstream service error; retry after checking AI Studio status and quota.

## Important scope note

This change removes Firebase Cloud Functions from the **KTP OCR request path**. The current Admin user-management UI still calls the existing Firebase callable functions (`adminCreateUser`, `adminSetUserActive`, and `adminDeleteUser`). Those separate account-management operations are not migrated here.
