# Laan: Personal Budget Tracker with Integrated Travel Budget Planning

## Part 1 — Cloud & PaaS Reflection (20 points)

### Cloud model justification

Render was selected as the Platform as a Service (PaaS) provider because it allows the team to deploy the Node.js/Express application without provisioning and maintaining a virtual machine. In an IaaS deployment, the team would also be responsible for configuring and patching the guest operating system, installing runtime software, configuring a web server, and maintaining the hosting environment. With Render, the provider manages the underlying infrastructure and hosting platform, while the developers remain responsible for application code, dependencies and runtime selection, validation, access control, environment settings and data management. This division of responsibilities simplifies deployment and allows the team to focus on Laan's functionality.

Supabase supplies managed PostgreSQL and authentication. It manages database infrastructure and its authentication service, while the developers design tables, configure authentication settings and enforce Row Level Security. Frankfurter is an external reference exchange-rate API, used only for travel budget estimation. Its availability and published rates are outside the developers' control.

| Responsibility | IaaS | Render PaaS |
| --- | --- | --- |
| Physical servers/network/virtualization | Provider | Provider |
| Guest operating system and hosting platform | Developer | Provider |
| Runtime installation/platform maintenance | Developer | Provider (runtime selection and application dependencies remain developer responsibilities) |
| Application code and business logic | Developer | Developer |
| Database schema, data access, input validation | Developer | Developer |
| Secure configuration and credentials | Developer | Developer |

### Proposed system architecture

Open `architecture.svg` for the diagram. GitHub deploys code to Render; users access the application via HTTPS. Express uses a user-scoped Supabase client to read and write records, and requests currency rates from Frankfurter. Supabase Auth issues sessions and the database enforces user-specific RLS policies.

## Part 2 — PaaS Application Deployment (30 points)

The application consists of HTML, CSS, and JavaScript for the frontend and Node.js/Express for the backend. Users can create accounts, enter and manage transactions, set a monthly budget, and estimate travel costs. Express validates requests, communicates with the managed database, and retrieves exchange rates. Dashboard calculations derive from database records.

**Fill in after actual deployment:**

- Public GitHub repository: [paste actual URL]
- Render Web Service: [paste actual public .onrender.com URL]
- Runtime: Node.js
- Build command: npm ci
- Start command: npm start
- Automated deployment evidence: [insert your Render successful deploy screenshot]
- Live application evidence: [insert browser screenshot with Render URL]

## Part 3 — Cloud Database Integration (25 points)

The managed Supabase PostgreSQL database contains `transactions`, `budgets`, `trips`, and `trip_expenses`. Each is associated with a user from Supabase Auth. A trip can have many planned expenses; deleting a trip deletes its planned expense rows. A budget is unique for each user, month and year. RLS restricts each user to their own records. Supabase Auth stores authentication information separately; no plaintext password is stored in an application table.

**Evidence to collect:** (1) Authentication → Users showing a test account (hide unnecessary email/identifiers); (2) add an expense through Laan; (3) Table Editor showing the saved record; (4) refresh the app showing the same record; (5) second test account not seeing the first account's records.

## Part 4 — RESTful Endpoints & Testing (25 points)

Import the included Postman collection. Use a confirmed test account and sign in through the Login request first. The following are expected results, not actual live testing evidence.

| Test case | Endpoint | Expected |
| --- | --- | --- |
| Retrieve transactions | GET /api/transactions | 200 OK |
| Add valid expense | POST /api/transactions | 201 Created |
| Add invalid negative expense | POST /api/transactions | 400 Bad Request |
| Access without session | GET /api/transactions | 401 Unauthorized |
| Fetch reference exchange rates | GET /api/currency/rates | 200 OK (if upstream available) |
| Convert foreign currency | GET /api/currency/convert?from=JPY&to=PHP&amount=500 | 200 OK (if upstream available) |

**Actual results:** Insert real Postman screenshots showing HTTP method, request URL, JSON request/response, and HTTP status. Do not include login passwords or session cookie/token values. Test the deployed public URL in addition to localhost. Record the actual result of each test rather than assuming it passed.

### Business logic

- Available balance = all recorded income minus all recorded expenses.
- Monthly remaining budget = monthly budget minus expenses in that month; if over budget, display the overage and no remaining spending allowance.
- Expense chart groups monthly expenses by category.
- Frankfurter supplies exchange rates relative to PHP. Backend conversion: amount × target rate / source rate. Trip estimates convert destination-currency amounts to PHP. The system compares estimated trip cost with the target budget. Planned expenses are distinct from actual expenses.

### Status of this starter report

The application source and offline tests have been prepared. Live deployment, actual cloud database verification, and screenshot evidence must be performed by the project team. No live URL or evidence is invented.
