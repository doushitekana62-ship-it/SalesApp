# KAIZEN SalesApp

Static GitHub Pages frontend with Supabase Auth, Postgres, Row Level Security, private Storage, and a read-only Google Sheets Leads integration through a Supabase Edge Function.

## Active application entry points

- `index.html` redirects to `salesapp-v2.html`.
- `salesapp-v2.html` is the active application shell.
- `salesapp-v2.js` contains the active application logic.
- `salesapp-v2.css` and `workroom-ui.css` contain active application styling.
- `i18n.js`, `leads.js`, `team-work.js`, and `workroom-ui.js` are active modules loaded by `salesapp-v2.html`.
- `config.js` is generated for the deployment build; Supabase browser-public values are injected by GitHub Actions.

Legacy Apps Script SalesApp files and the duplicated `frontend/` tree have been removed from this repository. The active Leads integration under `integrations/google-apps-script/` is separate and remains in use through the Supabase `mfi-leads` Edge Function.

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
- Google Sheets Leads are read on demand through the authenticated Supabase Edge Function; Leads rows are not copied into Supabase.

## Supabase schema

See [supabase/SETUP.md](supabase/SETUP.md) and [supabase/schema.sql](supabase/schema.sql).

## Deployment

GitHub Pages must use **GitHub Actions** as its source. Add repository Variables `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY` under **Settings → Secrets and variables → Actions → Variables**.

Do not place the Supabase `service_role` or secret key in GitHub or browser code.

The Pages workflow copies the active frontend and its `assets/` directory into `dist/`, then validates the Swifi images and active application files before publishing.

## Employee account setup

See `supabase/SETUP.md` for initial Admin bootstrap. The `admin-create-employee` Edge Function is deployed with JWT verification and performs Admin authorization server-side. Its service-role key remains in Supabase, never in the browser.

## Not production-complete yet

See the limitations section in [supabase/SETUP.md](supabase/SETUP.md). In particular, automatic deadline reminders, in-app employee invitations, and vehicle odometer return/photo workflows remain to be completed and tested.
