# Laan — Every peso has a purpose.

Personal expense and budget tracker with an international trip planner. Existing Stitch interface retained; HTML, CSS and JavaScript are separate. Express hosts the frontend and the REST API; Supabase Auth and PostgreSQL store user-specific data. Frankfurter v2 supplies reference currency rates.

## Start here (Windows / VS Code)

1. Back up your existing project folder and your Supabase data. Extract this ZIP into a new folder, and open the **laan-budget-tracker** folder (the one containing `package.json`) in VS Code. Stop the old server first (Ctrl+C).
2. In the existing Supabase project, open **SQL Editor → New query**. Open `database/setup.sql` from this ZIP, copy its entire contents, paste into SQL Editor and click **Run**. This supports the four-table schema used in our previous instructions, or a new project. Do not run the previous schema again. If you have a different custom schema, compare it before running. The script replaces policies on the four Laan tables and adds account ownership. It does not delete old records; old records without `user_id` will be invisible to normal accounts. Back up first. Don't assign records to users unless you know their rightful owner.
3. Open **Project Settings → API Keys** in Supabase. Copy the **publishable key** (`sb_publishable_...`) or the legacy `anon` key. This version does not use the old `service_role` / `sb_secret_...` key. The publishable key works with authenticated user tokens and RLS.
4. Copy your private `.env` from your old project into this new folder (never share or commit it). Update it as follows, using your own values:

   ```env
   SUPABASE_URL=https://YOUR_PROJECT.supabase.co
   SUPABASE_PUBLISHABLE_KEY=sb_publishable_YOUR_KEY
   APP_URL=http://localhost:3000
   PORT=3000
   ```

   `.env.example` is just a template. If using a legacy anon key, its value can go in `SUPABASE_PUBLISHABLE_KEY` or `SUPABASE_ANON_KEY`. You can remove the unused `SUPABASE_SECRET_KEY` from this project. Leave `.env` outside `public/`. Check that `.gitignore` ignores it.
5. In Supabase **Authentication → Sign In / Providers**, enable Email and allow new user signups. In **Authentication → URL Configuration**, set Site URL `http://localhost:3000` and add redirect URL `http://localhost:3000/login.html`.
6. Email confirmation is recommended. If enabled, signup will tell you to confirm your email, then return to Laan and sign in. Supabase's built-in email service has delivery restrictions (including approved/team addresses) and rate limits; configure a supported custom SMTP provider for general public signup. For a classroom-only demonstration, you can temporarily turn off **Confirm email** under the Email provider; this makes new accounts immediately sign in but does not verify that they own their email. Do not use that setting for a public production service. Use fictional financial information for the class demonstration.
7. In VS Code Terminal, run:

   ```powershell
   npm ci
   npm run check
   npm test
   npm start
   ```

   `npm test` uses in-memory test doubles, never your actual Supabase database. The ZIP does not contain `node_modules` or `.env`.
8. Visit http://localhost:3000 (through Express, not Live Server or double-clicking the HTML). Use Get started to create an account, or select a protected tab to open the login dialog. After signing in, the selected tab opens. Add a transaction, set a budget, and create a trip. Refresh to confirm the data persists. Sign out and sign in with a second account to verify isolation. Check the Supabase **Authentication → Users** and **Table Editor** screens.

## What is implemented

- Signup, login, sign out, authenticated session cookies, and per-user database access. No custom password table; Supabase Auth manages passwords.
- Transactions: create, list, search/filter, edit and delete. Income/expenses update balance and monthly dashboard.
- Monthly budget: create/update the current Philippine-calendar month. Remaining budget and spending by category use that month's transactions. Available balance uses all recorded dates.
- Trips: create/list/delete, add/delete estimated expenses, compute peso equivalents from current Frankfurter reference rates. Planned trip expenses do not affect the personal balance. Estimates may change with exchange rates; they are not paid transactions or historical exchange-rate records.
- No sample transactions or sample currency rates in the running app. If Frankfurter is unavailable, the app shows unavailable or explicitly last-fetched rates. Rates cached for up to one hour in Express memory; no key required.
- User-scoped access through Supabase publishable key + user access token, owner filters, and SQL Row Level Security policies. Authentication required for all database endpoints. Public health and currency endpoints do not expose financial data.

## Project layout

```
laan-budget-tracker/
  config/supabase.js          Supabase client factory
  middleware/auth.js         Session validation and cookies
  routes/auth.js              Signup/login/logout/profile
  routes/data.js              Transactions, budgets, trips, expenses
  routes/currency.js          Frankfurter v2 and conversion
  database/setup.sql          Schema and RLS migration
  public/index.html           Shared app shell, landing page, dashboard and login/signup dialog
  public/dashboard.html       Compatibility redirect to shared app shell
  public/login.html           Email confirmation redirect to login dialog
  public/css/style.css        Dashboard CSS
  public/css/auth.css         Landing page and authentication modal CSS
  public/js/app.js            Application logic and API requests
  public/js/auth.js           Login/signup logic
  public/js/tailwind-config.js
  public/assets/laan-logo.png
  tests/offline.test.js        Offline API integration checks
  tests/mock-supabase.js       Test-only database/Auth double
  docs/Laan.postman_collection.json
  docs/PROJECT_REPORT.md       Cloud justification and submission guide
  docs/architecture.svg        System architecture diagram
  .env.example
  .gitignore
  package.json
  package-lock.json
  server.js
```

## REST endpoints

| Method | Path | Expected success |
| --- | --- | --- |
| GET | /api/health | 200 |
| POST | /api/auth/signup | 201 (may require email confirmation) |
| POST | /api/auth/login | 200 (sets cookies) |
| GET | /api/auth/me | 200 |
| POST | /api/auth/logout | 200 |
| GET | /api/database-test | 200 after login |
| GET / POST | /api/transactions | 200 / 201 |
| PUT / DELETE | /api/transactions/:id | 200 |
| GET / POST | /api/budgets | 200 / 201 (upsert) |
| GET / POST | /api/trips | 200 / 201 |
| DELETE | /api/trips/:id | 200 |
| GET / POST | /api/trips/:id/expenses | 200 / 201 |
| DELETE | /api/trips/:id/expenses/:expenseId | 200 |
| GET | /api/currency/rates | 200 |
| GET | /api/currency/convert?from=JPY&to=PHP&amount=500 | 200 |

Invalid input: 400. Missing/invalid session: 401. Wrong origin for browser mutations: 403. Missing/not-owned record: 404 (GET trip expenses returns an empty list when not owned). Unexpected database error: 500. Exchange provider unavailable: 502.

## Postman

Import `docs/Laan.postman_collection.json`. Create a confirmed test account using Laan first. Set the collection's `baseUrl` to `http://localhost:3000`, and fill the `email` and `password` variables locally. Do not export credentials to GitHub. Run Login first so Postman saves the `laan_access` and `laan_refresh` cookies; keep the same host for the remaining requests. Run the collection in order to create test data, retrieve it, test validation, edit/delete the test transaction, and check currency rates. Take actual screenshots of 201, 200 and 400 with the status visible. Run the same tests against the deployed HTTPS URL. For account isolation, sign out, sign in as a different account, and confirm the first user's records aren't visible. The collection has no real test credentials or fabricated screenshots.

## GitHub and Render

1. Create a new empty **public** GitHub repository (or use your existing repo and copy these files into it while retaining `.git`). Confirm `.env` is ignored using `git check-ignore .env`. Check `git status` before committing. If a secret ever was committed, rotate it; ignoring a file does not remove its Git history.
2. For a new repository:
   ```powershell
   git init
   git add .
   git status
   git commit -m "Complete Laan budget tracker"
   git branch -M main
   git remote add origin https://github.com/YOUR_USERNAME/laan-budget-tracker.git
   git push -u origin main
   ```
3. Render Dashboard → New → Web Service → connect your repository. Runtime: Node. Branch: main. Build Command: `npm ci`. Start Command: `npm start`. Root directory: blank when `package.json` is at the repo root. Choose the Free instance if available for your project. Enable automatic deployments. Do not set the PORT environment variable on Render; the app reads Render's assigned port.
4. Add `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, and `NODE_ENV=production` in Render Environment. Set `APP_URL` to the exact assigned public HTTPS origin (no path). The app can also fall back to `RENDER_EXTERNAL_URL` on Render. Remove any local `.env` or local APP_URL from the hosting configuration. Save/redeploy.
5. In Supabase Authentication → URL Configuration, set Site URL to the assigned Render URL; add `https://YOUR-SERVICE.onrender.com/login.html` and keep `http://localhost:3000/login.html` in the redirect allowlist for local development.
6. Open the public URL. Test signup, login, transactions and trip converter. Add a test record, refresh, verify it in Supabase. Take screenshots of successful Render deployment logs and the public website. Push a harmless update and confirm an automated build if required. Free hosting can have startup delays and service limits.

## Verification and limitations

The offline Node API integration test uses mocked Supabase and Frankfurter responses. It validates route behavior (including ownership filtering) but does not prove the actual cloud RLS policy, email delivery, or live currency endpoint. These must be tested with your project after applying SQL. Browser navigation was blocked in the packaging environment; visually check the interface locally. The original dashboard uses Tailwind via CDN and Google Fonts; internet is needed and a production deployment should compile/self-host assets, add fuller security monitoring, password recovery, account lifecycle management, pagination and automated cloud tests. This version targets an academic demonstration, not a production financial service. It has no banking/payment integration. Do not enter sensitive real financial data for class tests.

## Official references

- Supabase Auth: https://supabase.com/docs/guides/auth
- Supabase keys: https://supabase.com/docs/guides/getting-started/api-keys
- Supabase RLS: https://supabase.com/docs/guides/database/postgres/row-level-security
- Authentication redirect URLs: https://supabase.com/docs/guides/auth/redirect-urls
- Render Express: https://render.com/docs/deploy-node-express-app
- Frankfurter API: https://frankfurter.dev/

### Public home and authentication
The root URL is public. Overview, Transactions and Plan a Trip require a session; a guest sees the login/signup dialog with a blurred backdrop. Direct dashboard links redirect unauthenticated visitors to the dialog. All private data endpoints retain server-side authentication and RLS. The existing `/login.html` confirmation redirect remains supported. No database migration or environment variable change is needed if upgrading from the complete version.

### Shared navigation update
Home and the three private tabs now share a single document and header. Private data loads once per signed-in session and is refreshed after mutations. The first private view displays skeleton cards while fetching; a full reload or new login starts a fresh load. No database migration is required for this update.

### Home page motion
Home-only styling and one-time scroll animations live in `public/css/home.css` and `public/js/home.js`. No new packages or database changes are required. The sample balance is illustrative, not user data. Reduced-motion preferences disable animations.

### Mobile layout
At widths up to 700px, the shared navigation moves to a fixed bottom tab bar with safe-area padding. The brand and sign-in/sign-out controls remain at the top. The desktop transaction table becomes stacked rows with visible amounts and edit/delete controls. Mobile CSS is isolated in `public/css/mobile.css`. No database migration is required for this update.

Test at 320, 360, 390, and 430px widths, including long transaction descriptions, large peso amounts, trip expense forms, login/signup, and the bottom navigation while scrolling.
