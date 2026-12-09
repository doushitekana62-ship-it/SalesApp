# KAIZEN SalesApp — Setup

## 1. Supabase project

The core schema has been created in the connected Supabase project. The schema source of truth is `supabase/schema.sql`.

Tables created:
- `profiles` — employee identity, role, division, active status.
- `inquiries` — Prospect / Project / Loss references and inquiry data.
- `inquiry_history` — immutable audit trail.
- `inquiry_files` — metadata for private Storage objects.
- `notifications` — in-app reminders.
- `customer_visits` and `employee_daily_activities`.
- `vehicles` and `vehicle_bookings`.

The private Storage bucket `salesapp-inquiry-files` is limited to 10 MB per file. The current browser UI accepts PDF, DOC/DOCX, XLS/XLSX, JPG, PNG and WebP.

## 2. Create the first administrator

1. In Supabase Dashboard, open **Authentication → Users → Add user**.
2. Create the first company login with the intended admin email and password.
3. Copy that user's UUID.
4. In **SQL Editor**, run the following after replacing the email:
```sql
update public.profiles
set full_name = 'SalesApp Administrator',
    role = 'ADMIN',
    division = 'MANAGEMENT',
    is_active = true
where email = 'admin@your-company.example';
```
5. Create the remaining users through **Authentication → Users → Add user**. Their profile is automatically created as `PENDING` and inactive. Set their name, role, division, and `is_active = true` in the `profiles` table after creation.

Allowed roles: `ADMIN`, `SALES`, `MAINTENANCE`, `ENGINEERING`, `PLANNER`, `MANAGEMENT`, `DIRECTOR`.

## 3. GitHub repository variables

Open **Settings → Secrets and variables → Actions → Variables** and add:

- `SUPABASE_URL` — Supabase Project URL.
- `SUPABASE_PUBLISHABLE_KEY` — the project's Publishable key (or legacy anon key).

These are browser-public values. The GitHub Pages build writes them into the generated `config.js`. RLS must remain enabled. Never add a `service_role` key or Supabase secret key to GitHub, Actions variables, or frontend code.

## 4. GitHub Pages

After merging the feature branch:
1. Open **Settings → Pages**.
2. Set **Build and deployment → Source** to **GitHub Actions**.
3. Push/merge to `main` or manually run the workflow **Deploy SalesApp to GitHub Pages**.

The workflow fails early if either required repository variable is missing.

## 5. Add company vehicles

Add the initial vehicle list in Supabase **Table Editor → vehicles**. Vehicle master-data changes are restricted to Admin.

## 6. Current limitations before production

- The first admin and employee profiles must be provisioned manually in Supabase Auth/Table Editor. An in-app invite-employee workflow is not implemented yet.
- Management can send an in-app reminder manually. Automatic H-7 / H-3 / H-1 / overdue scheduling still needs a scheduled Edge Function or Supabase Cron.
- Vehicle booking list and request form are present; odometer start/end photo capture and return workflow still need to be completed.
- The current front end is an initial functional migration. Test all roles and RLS with separate test accounts before using company data.
- Legacy Apps Script source files remain in the repository for reference, but the new page no longer calls the Apps Script endpoint.
