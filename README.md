# Settle

Settle is an evidence and recovery workspace for MSME delayed payments. This
repository contains the existing marketing site and the real application behind
it.

## What runs here

- `/` — the original presentation site, unchanged except the Get Started links.
- `/register`, `/login` — account creation and sign-in.
- `/app` — authenticated workspace:
  - overview (all figures calculated from stored records)
  - invoices (create, edit, delete, search, filter, payments)
  - evidence library (private uploads, previews, download, delete)
  - recovery cases (workflow stages, activity timeline, notes)
  - evidence package generation and PDF download
  - notifications generated from actual invoice and case events

## Local development

```bash
npm install
npm run dev
```

Open http://localhost:3000 and click **Get Started**. Create an account.

No environment variables are required. By default the server writes to:

- `.data/settle.db` — relational data (SQLite, embedded)
- `.data/uploads/` — private uploaded documents (never under `public/`)

Copy `.env.example` to `.env.local` only when you need to change drivers.

### Data and privacy model

- Passwords are hashed with scrypt and a per-user salt.
- Sessions are opaque random tokens. Only a SHA-256 hash is stored.
- The session cookie is `HttpOnly`, `SameSite=Lax`, and `Secure` in production.
- Every database query is scoped by `user_id`. A user cannot read another
  user's invoice, case or document by guessing an ID.
- Uploaded files are served only through `/api/documents/:id/file`, which
  checks the session and the owner record.
- Upload types are limited to PDF, PNG, JPEG and WebP, up to 10 MB, and the
  file signature is checked.
- State-changing requests check the request origin in addition to the cookie.

## Verification performed

- `npx tsc --noEmit`
- `npm run build`
- API workflows: register, login, logout, persistence across sessions,
  invoice create with part payment, document upload/download, case creation,
  status update, payment recording, evidence package PDF, notifications,
  cross-user access (404) and cross-origin writes (403).

The UI was not visually reviewed in a browser in this environment.

## AWS target architecture

See [docs/AWS.md](docs/AWS.md) and [infra/cdk](infra/cdk). The AWS services are
**not deployed** and no cloud resources were created. Local drivers are used
until credentials and an account are approved. The docs clearly list what is
implemented locally, what is simulated, and what waits for AWS access.

## Project structure

```
app/
  page.tsx                 marketing site (preserved)
  login/ register/         authentication pages
  app/                     authenticated workspace
  api/                     route handlers (backend)
components/
  ...marketing sections    untouched presentation components
  app/                     workspace UI
  auth/                    sign-in / registration form
lib/
  auth.ts                  password + session service
  db.ts                    schema and SQLite connection
  repo.ts                  data access layer (ownership scoped)
  storage.ts               local / S3 document storage
  pdf.ts                   evidence package PDF generator
  email.ts                 local outbox / Amazon SES email sender
  api.ts                   validation and API helpers
  utils.ts                 shared formatting and workflow constants
db/postgres-schema.sql     RDS PostgreSQL schema
infra/cdk/                 AWS CDK stack (not deployed)
docs/AWS.md                AWS architecture and operations
```
