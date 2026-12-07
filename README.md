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

## 1. Run locally

Requires Node.js 18+ (20 recommended).

```bash
npm install
cp .env.example .env        # Windows: copy .env.example .env   then fill in the values (step 2)
npm run dev                 # http://localhost:5173
npm test                    # validation + PDF checks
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
src/pages/        AuthPage, Dashboard (member), RecordForm (register/edit), AdminDashboard, AdminUsers
src/services/     records.js (Firestore + transactions), profiles.js (user profiles), auth.js
src/utils/        validators.js, pdf.js (PDF layout), format.js, counties.js
firestore.rules   Server-side access + edit/delete limits
```
