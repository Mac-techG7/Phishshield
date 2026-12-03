# PhishShield
A connected phishing-awareness product: admin workspace, learner portal and browser extension.

## Included
- Admin dashboard and campaign draft workflow (drafts are local; sending is disabled).
- Learner lessons and a working knowledge-check quiz.
- Browser link-check demo plus a Chrome Manifest V3 extension that inspects the active tab locally.
- Supabase SSR client helpers and a starter database schema with Row Level Security policies.

> Dashboard metrics are sample figures. Campaign drafts do not send messages. This starter must not be used to contact participants until authorisation, scope, consent, safe landing pages and data retention have been reviewed.

## Run locally
Requirements: Node.js 20.9+ and npm.

```bash
npm install
cp .env.example .env.local
npm run dev
```
Open http://localhost:3000. The demo UI runs without Supabase credentials. To connect a Supabase project, add the Project URL and publishable key to `.env.local`, then run `supabase/schema.sql` in the Supabase SQL Editor.

## Load extension in Chrome
1. Open `chrome://extensions`.
2. Enable Developer mode.
3. Choose Load unpacked and select the `extension` folder.
4. Open a website tab and click the PhishShield icon.

The first extension version uses local address-pattern checks only. It does not visit the destination, read form fields, collect passwords or guarantee a site is safe.

## Structure
`app/` Next.js pages and API route · `components/` navigation · `lib/` URL checks and Supabase clients · `supabase/schema.sql` database schema · `extension/` Chrome extension.

## Next implementation stages
1. Supabase sign-up/sign-in, organisation setup and secure role assignment.
2. Persist campaign drafts, participants and learner progress.
3. Add reviewed, authorised simulation delivery with no credential collection.
4. Add accurate aggregate analytics and report export.
5. Connect extension reporting to signed-in organisations.
6. Add automated tests, deployment and security review.

## Responsible use
Only run simulations with written organisational authorisation and an approved scope. Never collect passwords or one-time codes. Do not build credential-harvesting pages. Give supportive feedback, minimise personal data and define a retention period.
