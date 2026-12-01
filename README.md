# Laan — Personal Budget Tracker

**Student project source-code reconstruction** based on a shared ChatGPT project discussion. This is **not the original ZIP** from the previous chat; it is a new, complete starting implementation to prepare for GitHub and Render.

Laan is a lightweight PHP budget tracker with a public landing page, sign-in/sign-up, expense and income tracking, spending overview, monthly spending budget, trip planning, and live reference-rate currency conversion using Frankfurter.

## Stack

- Frontend: separate HTML, CSS, and vanilla JavaScript files
- Backend: Node.js 20+ with Express
- Authentication: Supabase Auth (email/password)
- Cloud database: Supabase PostgreSQL with Row Level Security (RLS)
- External service: Frankfurter currency API
- Hosting: Render **Web Service**, source hosted on GitHub

## 1. Prepare Supabase

1. Create or open a Supabase project.
2. Open **SQL Editor** and run the entire `supabase/schema.sql` file to create tables and ownership/RLS policies. Important: the SQL is intended for a new project; if your original app already has tables, compare schemas before running it.
3. Go to **Project Settings → API** (or the **Connect** panel, depending on the UI). Copy the project URL and its `sb_publishable_...` key, or the older anon key. **Never use the secret/service-role key in `.env` for this app**.
4. In **Authentication → Providers**, enable Email.
5. In **Authentication → URL Configuration**, configure the Site URL and Redirect URLs. For local development use `http://localhost:3000`. Add your real `https://YOUR-SERVICE.onrender.com` URL when deployed.
6. If email confirmation is enabled, sign-ups must confirm their email before login. For a classroom demo, use a properly configured email provider or preconfirmed test accounts.

## 2. Configure and run locally

Requirements: Node.js 20 or later, npm, Git.

```bash
npm install
```

Create a file named `.env` beside `server.js` based on `.env.example`:

```env
SUPABASE_URL=https://YOUR_PROJECT_REF.supabase.co
SUPABASE_PUBLISHABLE_KEY=YOUR_SUPABASE_PUBLISHABLE_KEY
PORT=3000
```

Then run:

```bash
npm run check
npm start
```

Visit **http://localhost:3000**.

- Health endpoint: `http://localhost:3000/api/health`
- Public currency example: `http://localhost:3000/api/currency?from=PHP&to=JPY&amount=1000`
- Authenticated user endpoints require a valid Supabase access token (`Authorization: Bearer <access_token>`).

## 3. Project structure

```text
laan-budget-tracker/
├── .env.example
├── .gitignore
├── package.json
├── server.js
├── config/
│   └── supabase.js
├── lib/
│   └── validation.js
├── routes/
│   ├── currency.js
│   └── data.js
├── public/
│   ├── index.html
│   ├── css/style.css
│   └── js/app.js
├── supabase/schema.sql
├── tests/validation.test.js
├── render.yaml
└── README.md
```

## 4. Upload to GitHub

Do **not** upload your `.env` file, `node_modules`, your Supabase secret key, or any real user data.

Create a **new empty** public repository, e.g. `laan-budget-tracker`, then open a terminal in the extracted folder:

```bash
git init
git add .
git commit -m "Laan starter app"
git branch -M main
git remote add origin https://github.com/YOUR_USERNAME/laan-budget-tracker.git
git push -u origin main
```

Replace `YOUR_USERNAME` with your GitHub username. If the folder is already a Git repository, adapt accordingly.

## 5. Deploy on Render

1. Visit [Render Dashboard](https://dashboard.render.com/) → **New → Web Service**.
2. Connect your GitHub account and select the repository you just pushed.
3. Runtime: **Node**; branch: **main**.
4. Build command: `npm install`.
5. Start command: `npm start`.
6. Add these two **environment variables** in Render:
   - `SUPABASE_URL`
   - `SUPABASE_PUBLISHABLE_KEY`
7. Deploy and open your `https://YOUR-SERVICE.onrender.com` URL.
8. Add that URL to Supabase Authentication → URL Configuration and test signup/login on the live site.
9. In the Render Logs, confirm startup; in Supabase Table Editor, verify records are inserted.

Optional: Render can read the included `render.yaml` for a Blueprint deployment, but you still have to populate its environment variables.

## 6. API endpoints for your school rubric

| Method | Endpoint | Result | Authentication |
|---|---|---|---|
| GET | `/api/health` | `200` JSON | None |
| GET | `/api/transactions` | `200` and user records | Required |
| POST | `/api/transactions` | `201` and saved record, or `400` validation error | Required |
| DELETE | `/api/transactions/:id` | `200` or `404` | Required |
| GET | `/api/trips` | `200` and user trips | Required |
| POST | `/api/trips` | `201` and saved trip, or `400` | Required |
| DELETE | `/api/trips/:id` | `200` or `404` | Required |
| GET | `/api/budget` | `200` spending limit | Required |
| PUT | `/api/budget` | `200` or `400` | Required |
| GET | `/api/currency?from=PHP&to=JPY&amount=1000` | `200`, `400` or `502` | None |

Example JSON for `POST /api/transactions`:

```json
{
  "kind": "expense",
  "amount": 125.50,
  "category": "Food & Drinks",
  "note": "Lunch",
  "occurred_on": "2026-12-01"
}
```

For Postman screenshots, use an authenticated user's access token. You can get it temporarily using the browser developer console after login (`(await window.supabase...)` will not work because the client lives in app.js closure). The simpler route is to copy the `Authorization: Bearer ...` header from a legitimate request in **your own app's** Network tab. **Do not include the token in public screenshots or share it.** You can also use Supabase Auth sign-in via Postman to obtain a temporary access token. Capture: successful GET `200`, successful POST `201`, invalid POST `400`, and a record persisting after browser refresh.

## 7. Architecture / Shared Responsibility Model

```text
[User's browser]
       |
       v
[Render Web Service: static HTML/CSS/JS + Express REST API]
       |                  |
       |                  +-----> [Frankfurter public exchange-rate API]
       |
       +-----> [Supabase Auth + managed PostgreSQL database]
                      (RLS: per-user ownership)
```

**Why PaaS instead of IaaS?** Render handles much of the hosting infrastructure (underlying machine management, OS/runtime deployment environment, network routing, process orchestration) so the team can focus on application logic and secure configuration. The team remains responsible for its own code, dependencies, environment settings, user authentication, authorization, data handling, and database access rules. Supabase manages the hosted database service; the team must still design schemas, enforce RLS, protect access keys, and back up important information.

## 8. Important notes

- The public `SUPABASE_PUBLISHABLE_KEY` is not a secret; Supabase RLS and per-user JWT verification protect data. Never put a **service_role** or `sb_secret_...` key in client-side code.
- Monthly budget is the **expense limit for the current month**, whereas balance/income/expenses are totals across recorded transactions.
- Currency rates are reference values, not guaranteed exchange prices. They rely on Frankfurter being online; API calls can fail if that service is unavailable.
- The browser loads Supabase's library and fonts from public CDNs; those resources also require internet access.
- Free Render Web Services may sleep after inactivity; allow a new request to wake them.
- After installing dependencies, automated tests cover validation and the public health route. They do **not** verify a live Supabase project, external currency network calls, email confirmation, mobile appearance, or actual Render deployment. Complete those manual checks before your defense.
