# The Elites Group – Next of Kin Register

React (Vite) + Firebase (Auth + Firestore) + Bootstrap 5 + Bootstrap Icons.

Members register their parents, one wife and their children, preview/download a branded PDF, and edit or delete
within a limited allowance. Members see only their own record; admins see everything.

## Rules built in

| Rule | Value | Where to change |
|---|---|---|
| Edits per record | 3 | `LIMITS.maxEdits` in `src/config.js` **and** `maxEdits == 3` in `firestore.rules` |
| Deletions per record | 1 | `LIMITS.maxDeletes` in `src/config.js` **and** `maxDeletes == 1` in `firestore.rules` |
| Max children | 15 | `MAX_CHILDREN` in `src/config.js` **and** `size() <= 15` in `firestore.rules` |
| Idle sign-out | 15 min | `IDLE_TIMEOUT_MS` in `src/config.js` |

* One record per member (document id = member's Firebase UID). One wife only.
* One whole-form save = one edit. Registering for the first time is not an edit.
* A member "delete" erases the personal data but keeps the counters, so deleting and re-registering cannot be used
  to dodge the edit limit. Re-registering after a delete does not reset the counters.
* **Email is the username.** After every successful sign-in the app saves a profile (`users/{uid}`): email (the username),
  name, photo, sign-in method (Google / email+password), joined date and last sign-in.
* **Email is verified automatically before login completes.** Google accounts are verified instantly. For email+password
  accounts the app sends the verification email by itself (on sign-up, or on the first sign-in of an unverified account),
  holds the person on a "Verify your email" screen, and continues on its own as soon as the link has been opened (it
  re-checks every 5 seconds and whenever the tab regains focus). Verified emails carry a green **Verified** badge
  (top bar, your record, and the admin Users page/CSV). If your site address is not under Firebase → Authentication →
  Settings → Authorized domains, the email still works but its "Continue" button will not return to the app.
* **Three admins**, fixed by email: `kevinmuindi10@gmail.com`, `kelvinmuindi10@gmail.com`, `itsmuindi10@gmail.com`
  (they must sign in with a verified email; Google sign-in is the easiest). Admins can:
  * see every user and every record (**All records** and **Users** tabs), search and filter them, export users to CSV;
  * preview/download **one PDF with every member's data** (summary, member directory, one page per member, and a list of
    records members deleted) from the **All records** and **Users** pages;
  * preview/download any single member's PDF, edit any record (does not use the member's edits), grant +1 edit / +1 deletion;
  * **suspend / reactivate** any member (a suspended member is locked out of the app);
  * permanently delete a record, or remove a user (profile + record).
* The limits and admin powers are enforced by `firestore.rules` (server side), not just by the UI.

## Signatures

Two different people sign, in two different places.

* **The member signs on the registration / edit form** (the "Your signature" box at the bottom of the page where they fill in
  their data). They draw it (finger, stylus or mouse), type their name in one of six template styles, or upload a photo/scan
  (the paper background is removed automatically). **The form cannot be saved without a signature.** If the member already has
  one it is pre-attached and they can keep or change it. The signature is saved **in the same transaction as the record**
  (`saveRecord` in `src/services/records.js`), so a record never exists without one and a refused edit never changes it. Each
  member save re-stamps the date printed under the signature. The old "My signature" create/replace/remove card is gone: the
  dashboard only shows the signature read-only. Admins editing a member's record see the member's signature but cannot sign for
  them.
* **Only admins attach the Secretary signature, and only to the final PDF.** Admins create it once (All records page →
  *Secretary signature*: same tool plus the Secretary's printed name; stored in `settings/secretary`). It is attached to every
  PDF an admin previews or downloads (one member's PDF, or the all-records PDF). A member's own PDF always keeps the
  "Secretary signature" line blank, ready to be signed by the Secretary. This is enforced by `firestore.rules` too: members
  cannot read `settings/secretary` at all.
* A line with no signature stays blank, so a PDF can still be printed and signed by hand.
* **The rules enforce it server side.** A member cannot create, edit or re-register a record unless a signature will exist once
  the write completes (`existsAfter` in `firestore.rules`). Admin edits are not affected.
* Existing records made before this change have no signature until the member edits the record once and signs. The dashboard
  shows a warning until then (an admin can grant +1 edit if the member has none left).
* **After updating, publish the rules once:** `firebase deploy --only firestore:rules`.

## PDF watermark and page numbers

Every page of every PDF (a member's record and the all-records register) carries a faint diagonal **CONFIDENTIAL / THE ELITES
GROUP** watermark and "Page X of Y" in the footer. Change the wording, strength or angle in `WATERMARK` in `src/config.js`
(`opacity` 0.09 is subtle on screen but visible on a printout or photocopy). The all-records PDF also ends every member's page
with the member's signature and the Secretary's.

## Pagination

Long lists are shown page by page: **All records**, **Users** and **System logs** (10, 10 and 25 rows per page; the member can
choose 10 / 25 / 50 / 100). Changing the search or a filter goes back to page 1, and a live list that shrinks keeps you on a valid
page. On phones the page numbers collapse into *Previous · Page 3 of 12 · Next*. CSV exports still include **every** matching
row, not just the visible page. The PDF preview has its own page navigator (previous / next, a "go to page" box and a live
"Page 3 of 22" indicator), which matters for the all-records PDF.

## System logs (two people only)

A **System logs** tab in the top bar shows who did what and when, newest first, updating live. It is visible **only** to
`kevinmuindi10@gmail.com` and `kelvinmuindi10@gmail.com` (verified email). Members and the third admin
(`itsmuindi10@gmail.com`) do not see the tab, and typing `/#/admin/logs` sends them back to the home page.

* **Enforced server side.** The `systemLogs` collection in `firestore.rules` can be *read* only by `isLogViewer()`, so even a
  hand-made request from another account is refused. The tab and route guard in the app are just the visible half.
* **Append-only.** Entries can be created but never edited or deleted (`allow update, delete: if false`). Each entry's actor
  (uid + email) must equal the signed-in person, and `admin_*` / `logs_*` events are accepted only from admins / log viewers.
* **What is recorded:** account created, sign-in (Google or email), sign-out, idle sign-out, record registered / edited /
  deleted / re-registered, signature saved / removed, PDF downloads (own, other member's, all-records), users CSV export,
  every admin action (edit a record, +1 edit, +1 deletion, delete a record, suspend / reactivate, remove a user, Secretary
  signature) and exports of the logs themselves.
* **What is not recorded:** failed sign-in attempts (nobody is signed in yet), page views, PDF previews, and any personal record
  data. Entries hold only the event, who did it, who it was about (email) and a short note such as "Edit 2 of 3".
* **Page features:** search, category and period filters, pagination, "Load 200 older" (loads more from the server), CSV export (the export itself is logged).
* **Changing who can see it:** edit `LOG_VIEWER_EMAILS` in `src/config.js` **and** `isLogViewer()` in `firestore.rules`, then
  `firebase deploy --only firestore:rules`. `npm test` fails if the two lists differ, or if the action list in
  `src/utils/logActions.js` and the rule drift apart.
* **After updating, publish the rules once** (`firebase deploy --only firestore:rules`). Until you do, the app still works but
  no log entries are stored and the page shows a "not allowed" message.
* **Limit to know about:** entries are written by the app in the browser. They cannot be edited or deleted afterwards, but a
  technically skilled signed-in member could add a *false entry about their own actions*. Fully tamper-proof logging needs
  Cloud Functions (Firebase Blaze plan).

## 1. Run locally

Requires Node.js 18+ (20 recommended).

```bash
npm install
cp .env.example .env        # Windows: copy .env.example .env   then fill in the values (step 2)
npm run dev                 # http://localhost:5173
npm test                    # validation, PDF, signature, pagination and rules checks
```

**Mobile PDF preview.** Phone browsers cannot show a PDF inside an `<iframe>`, so the preview draws each page onto a
canvas with pdf.js (`src/components/PdfCanvasViewer.jsx`). It works on Android and iOS, has zoom buttons, and the
**Open** / **Download PDF** buttons stay available as a fallback.

## 2. Firebase setup (once)

1. https://console.firebase.google.com → **Add project**.
2. **Build → Authentication → Get started → Sign-in method**: enable **Email/Password** and **Google**.
3. **Build → Firestore Database → Create database** (production mode, any region, e.g. `europe-west1`/`africa-south1` if offered).
4. **Project settings → General → Your apps → Web (</>)** → register an app → copy the config values into `.env`:

```
VITE_FIREBASE_API_KEY=...
VITE_FIREBASE_AUTH_DOMAIN=...
VITE_FIREBASE_PROJECT_ID=...
VITE_FIREBASE_STORAGE_BUCKET=...
VITE_FIREBASE_MESSAGING_SENDER_ID=...
VITE_FIREBASE_APP_ID=...
```

5. Install the CLI, log in, link the project, and publish the security rules:

```bash
npm install -g firebase-tools
firebase login
firebase use --add                    # pick your project, alias: default
firebase deploy --only firestore:rules
```

6. **Admins need no setup.** The three admin emails are written into `firestore.rules` (and `src/config.js`). Sign in with
   one of them (verified email) and the **All records** and **Users** tabs appear. To change the admins, edit the list in
   **both** files and run `firebase deploy --only firestore:rules`.

## 3a. Deploy to Firebase Hosting

```bash
npm run build
firebase deploy --only hosting
# or everything at once (rules + hosting):
npm run deploy:firebase
```

The site is live at `https://<project-id>.web.app`. That domain is already authorised for sign-in.

## 3b. Deploy to GitHub Pages (automatic on every push)

```bash
git init
git add .
git commit -m "Elites next of kin register"
git branch -M main
git remote add origin https://github.com/<your-username>/<repo>.git
git push -u origin main
```

Then on GitHub:

1. **Settings → Pages → Build and deployment → Source: GitHub Actions**.
2. **Settings → Secrets and variables → Actions → New repository secret** – add the six values from `.env`
   with the same names (`VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_AUTH_DOMAIN`, `VITE_FIREBASE_PROJECT_ID`,
   `VITE_FIREBASE_STORAGE_BUCKET`, `VITE_FIREBASE_MESSAGING_SENDER_ID`, `VITE_FIREBASE_APP_ID`).
3. Re-run the workflow (Actions tab) or push again. The site appears at `https://<your-username>.github.io/<repo>/`.
4. In Firebase: **Authentication → Settings → Authorized domains → Add domain** → `<your-username>.github.io`
   (needed for Google sign-in and password-reset links).

Firebase web config values are not secrets (they identify the project); your data is protected by `firestore.rules`.

## Project layout

```
src/pages/        AuthPage, Dashboard (member), RecordForm (register/edit + signature), AdminDashboard, AdminUsers, SystemLogs
src/components/   SignatureField (signing on the form), Pager (pagination bar), PdfCanvasViewer (preview + page navigator)
src/hooks/        usePagination
src/utils/        paginate.js, pdfWatermark.js, pdfSignatures.js (shared PDF parts)
src/services/     records.js (Firestore + transactions), profiles.js (user profiles), auth.js
src/utils/        validators.js, pdf.js (PDF layout), format.js, counties.js
src/pages/SystemLogs.jsx, src/services/logs.js, src/utils/logActions.js   System logs (two viewers only)
firestore.rules   Server-side access + edit/delete limits + the systemLogs rule
```
