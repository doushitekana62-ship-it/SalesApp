# KAIZEN SalesApp

Static GitHub Pages frontend with Supabase Auth, Postgres, Row Level Security, and private Storage.

## Current development branch

`feature/supabase-salesapp-core`

The new entry page is `salesapp-v2.html`; root `index.html` redirects to it. The legacy Apps Script files are retained for reference and rollback, but the new interface does not call Apps Script.

## Implemented foundation

- KAIZEN workspace UI: Dashboard, Inquiry Register, Input & Update, Customer Visit, Vehicle Booking, Analytics & Reports, Notifications.
- Supabase email/password authentication and employee profile roles.
- Role-aware inquiry editing through database RPC.
- Admin User Management with server-side account creation, employee self-registration (pending approval), role/division assignment, activation/deactivation, and employee directory fields.
- Active employees can change their own password from My Account; inactive/pending accounts cannot enter the app.
- Prospect / Project / Loss references: P, N, R, L with one shared yearly sequence.
- Conversion keeps the original Prospect number and assigns a new N/R project number. Loss Order receives its own L number.
- Mandatory reason for inquiry changes; database trigger writes old/new values to inquiry history.
- Private inquiry file storage, 10 MB per file.
- Customer visit and daily activity tables.
- Vehicle and booking tables.
- GitHub Actions build injects Supabase URL and Publishable Key at build time; no endpoint or key is hardcoded in tracked frontend files.

## Supabase schema

See [supabase/SETUP.md](supabase/SETUP.md) and [supabase/schema.sql](supabase/schema.sql).

## Deployment

GitHub Pages must use **GitHub Actions** as its source. Add repository Variables `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY` under **Settings → Secrets and variables → Actions → Variables**.

Do not place the Supabase `service_role` or secret key in GitHub or browser code.

## Employee account setup

See `supabase/SETUP.md` for initial Admin bootstrap. The `admin-create-employee` Edge Function is deployed with JWT verification and performs Admin authorization server-side. Its service-role key remains in Supabase, never in the browser.

## Not production-complete yet

See the limitations section in [supabase/SETUP.md](supabase/SETUP.md). In particular, automatic deadline reminders, in-app employee invitations, and vehicle odometer return/photo workflows remain to be completed and tested.
