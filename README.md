# PhishShield

PhishShield is a cybersecurity-awareness platform for organisations. Its product direction is authorised phishing simulations that teach employees to recognise suspicious communications, plus awareness lessons, reporting and privacy-conscious analytics.

## Current implementation

- Next.js 16 App Router, React 19 and TypeScript.
- Supabase SSR browser/server clients.
- Email/password registration and sign-in.
- Mandatory awareness-programme notice acknowledgement stored through a database trigger.
- Organisation creation with the creator assigned the owner role through a checked database function.
- Role-aware organisation invitations: owner/admin can invite admins, trainers or learners; trainers can invite learners only.
- Single invitation creation and CSV bulk invitations.
- Hashed, single-use, seven-day invitation tokens; acceptance requires a signed-in account whose email matches the invited email.
- Optional email delivery through Resend. Without Resend credentials, the dashboard displays a shareable invitation URL and does not claim an email was sent.
- Campaign sending remains disabled. This milestone does not send simulation campaigns.

## Deployment

Connect the repository to Vercel. Framework settings can remain on automatic Next.js defaults. The build command is npm run build.

Set these Vercel environment variables for Preview and Production:
- NEXT_PUBLIC_SUPABASE_URL
- NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY

Optional email invitation delivery:
- RESEND_API_KEY
- PHISHIELD_FROM_EMAIL (a sender address/domain verified with Resend)
- NEXT_PUBLIC_SITE_URL (deployed HTTPS origin without a trailing slash)

Never put Supabase service-role or secret keys in variables beginning with NEXT_PUBLIC_.

## Supabase database setup

The original starter schema is already installed in the project database. Do not rerun supabase/schema.sql on an existing database.

Apply the additive migration below once in the Supabase SQL Editor:

supabase/migrations/202612070001_organisation_onboarding.sql

It adds invitation and notice-acknowledgement tables, RLS, checked SECURITY DEFINER functions and a signup trigger. It does not drop existing application tables.

After deployment, configure Supabase Authentication URL settings:
- Site URL: your Vercel production URL.
- Redirect URL: https://YOUR-VERCEL-DOMAIN/auth/callback.
- Add the matching preview callback URL if you intend to test email confirmation on previews.

## Employee onboarding

1. A new user registers with full name, email and password.
2. The registration screen explains the organisation's authorised awareness programme and simulated-message training.
3. The user must acknowledge the notice before submitting registration.
4. Supabase email confirmation verifies the address when enabled.
5. A user may create an organisation, becoming its owner, or accept an invitation.
6. Owners/admins can invite admins, trainers and learners. Trainers can invite learners only.
7. Invitations expire after seven days, are stored as SHA-256 digests and are tied to the invited email address.
8. CSV import accepts a header row with email; optional columns are name and role. If role is omitted, it defaults to learner.

CSV example:

    name,email,role
    Ada Okafor,ada@example.org,learner
    Chidi Eze,chidi@example.org,trainer

The current bulk import accepts CSV, not Excel workbooks. XLSX support can be added after the first deployment is verified.

## Responsible use and outstanding work

- Simulations require written organisational authorisation, defined scope and reviewed message content.
- Never collect passwords, OTPs or authentication tokens.
- The registration acknowledgement is not a substitute for an organisation's legal privacy notice or other required lawful basis.
- The invitation email route uses Resend only when configured with a verified sender. Otherwise, share the generated invitation link through an approved channel.
- Before production use, test cross-organisation RLS, email-confirmation redirects, invitation expiry/revocation and privilege boundaries.
- Next stages: member lifecycle management, learner progress persistence, approved simulation delivery and educational landing pages, reporting, analytics and security testing.