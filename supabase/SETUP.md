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

## 2. Employee accounts

The `profiles` table is the employee directory. It includes `employee_code`, `full_name`, `email`, `role`, `division`, `assigned_pic_name`, and `is_active`.

- Admin-created accounts use the in-app **User Management** page and the `admin-create-employee` Edge Function. The Admin supplies a temporary initial password (minimum 10 characters); the function creates the Auth account server-side. The service-role key stays inside Supabase and is never sent to the browser.
- Employees can self-register from the login page. Their profile starts as `PENDING` and inactive. An Admin must assign a real role and division, save the profile, and approve it before login is allowed.
- Once approved and signed in, employees can change their own password from **My Account**. Admins cannot view a user's existing password.
- Admins can deactivate and reactivate accounts from User Management.

## 3. Create the first administrator

1. In Supabase Dashboard, open **Authentication → Users → Add user**.
2. Create the first company login with the intended admin email and password.
3. Copy that user's UUID.
4. In **SQL Editor**, run the following after replacing the email:
```sql
update public.profiles
set full_name = 'SalesApp Administrator',
    employee_code = '25022',
    assigned_pic_name = 'Admin Website',
    role = 'ADMIN',
    division = 'ADMIN',
    is_active = true
where email = 'admin@your-company.example';
```
5. Create the remaining users through **Authentication → Users → Add user**. Their profile is automatically created as `PENDING` and inactive. Set their name, role, division, and `is_active = true` in the `profiles` table after creation.

Allowed roles: `ADMIN`, `SALES`, `MAINTENANCE`, `ENGINEERING`, `PLANNER`, `MANAGEMENT`, `DIRECTOR`.

## 4. GitHub repository variables

Open **Settings → Secrets and variables → Actions → Variables** and add:

- `SUPABASE_URL` — Supabase Project URL.
- `SUPABASE_PUBLISHABLE_KEY` — the project's Publishable key (or legacy anon key).

These are browser-public values. The GitHub Pages build writes them into the generated `config.js`. RLS must remain enabled. Never add a `service_role` key or Supabase secret key to GitHub, Actions variables, or frontend code.

## 5. GitHub Pages

After merging the feature branch:
1. Open **Settings → Pages**.
2. Set **Build and deployment → Source** to **GitHub Actions**.
3. Push/merge to `main` or manually run the workflow **Deploy SalesApp to GitHub Pages**.

The workflow fails early if either required repository variable is missing.

## 6. Add company vehicles

Add the initial vehicle list in Supabase **Table Editor → vehicles**. Vehicle master-data changes are restricted to Admin.

## 7. Current limitations before production

- The first admin and employee profiles must be provisioned manually in Supabase Auth/Table Editor. An in-app invite-employee workflow is not implemented yet.
- Management can send an in-app reminder manually. Automatic H-7 / H-3 / H-1 / overdue scheduling still needs a scheduled Edge Function or Supabase Cron.
- Vehicle booking list and request form are present; odometer start/end photo capture and return workflow still need to be completed.
- Active employees can read every inquiry, inquiry history, and attached file. Inquiry updates remain restricted by role and assignment; Admin, Management, and Director retain their existing broader management access.
- The New Inquiry form clears hidden edit-only validation fields before submit. MOM photos can be cleared before submission; uploaded MOM photos can be deleted by the uploader or Admin.
- Admin can permanently delete a schedule/vehicle booking, including its linked visit and odometer photos. Archiving completed history remains available as a separate, non-destructive action.
- The old Apps Script SalesApp and duplicate frontend tree have been removed. The separate Google Sheets Leads connector remains active.


## 8. Sales overview and inquiry updates

The inquiry register is the single place to create, open, and update inquiries. The creator is taken from the signed-in profile. Requester department is derived for Sales and Maintenance users; Admin can choose a department. The product/project field is analyzed together with Kind of Works.

Kind of Works values: Melting Furnace, Holding Furnace, HT Furnace, Other Furnace, Dust Collector, Repair Works, Modification/Upgrade, Fuel Efficiency, Others.

Inquiry and Project Rank accept AA, AB, BA, BB. The rank codes are intentionally shown without invented explanations until the business owner supplies their definitions.

Quotation status is separate from Project Status:
- Quotation: RELEASED / NOT_YET_RELEASED.
- Project: UNDER_CUSTOMER_REVIEW / GET_ORDER / LOST / PROJECT_CANCELLED / UNKNOWN_RESPONSE.

Engineering Cost Estimate, Quotation Release Value, and PO Value are stored separately in IDR. MOM images are stored in the private inquiry bucket, one file per meeting number (1–5), with a 10 MB limit per file.

## 9. Schedule and vehicle workflow

Customer Visit and Vehicle Booking are presented as one **Schedule & Vehicle** page. The underlying customer_visits record stores the activity schedule. Choosing a company vehicle creates a linked vehicle_bookings record for that calendar day; the database rejects overlapping bookings. Choosing a private vehicle does not create a vehicle booking and does not expose odometer photo controls.

Company vehicle users upload the start odometer photo first and the end odometer photo after use. Photos are stored privately in `salesapp-vehicle-files` (JPG/PNG/WebP, maximum 10 MB). The booking status moves to DIPAKAI after the start photo and SELESAI after the end photo. Active employees can see the shared schedule and vehicle booking status.


## 10. Staged rollout compatibility

The database RPCs accept both the new Inquiry Register payload and the previously deployed client payload while the feature branch is under review. Legacy visit rows may omit a vehicle master ID; the new Schedule & Vehicle RPC still requires a valid active company vehicle when the company-vehicle option is selected.


## 11. Sales qualification rank definitions

Use the same business definition for Inquiry Rank and Project Rank:

- **AA** — Project is clear/confirmed and the customer is certain to issue the PO to us; no competitor.
- **AB** — Project is clear/confirmed, but there is a competitor.
- **BA** — Project is not yet clear/confirmed, and there is no competitor.
- **BB** — Project is not yet clear/confirmed, and there is a competitor.

These ranks describe two independent dimensions: project certainty and competitor presence. Do not reinterpret them as generic priority levels.
