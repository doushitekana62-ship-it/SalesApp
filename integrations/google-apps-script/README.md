# Google Sheets Leads API setup

This integration keeps Google Sheets as the source of truth. Leads are fetched on demand through an authenticated Supabase Edge Function; no Leads rows are copied into Supabase.

## 1. Google Apps Script

1. Open the SWIF ASIA Leads spreadsheet.
2. Choose Extensions → Apps Script.
3. Replace the editor contents with `MFI_Leads_API.gs` from this folder.
4. In Project Settings → Script Properties, add:
   - `SPREADSHEET_ID`: the spreadsheet ID from the existing SWIF ASIA Leads URL.
   - `MFI_API_SECRET`: a long random secret (at least 32 random bytes).
5. Deploy → New deployment → Web app:
   - Execute as: Me
   - Who has access: Anyone
6. Copy the Web app URL ending in `/exec`.

The endpoint is publicly reachable at the transport layer, but it returns no data without the shared secret. Do not place the secret in frontend code or commit it.

## 2. Supabase Edge Function secrets

In Supabase Dashboard → Edge Functions → Secrets, add:
- `MFI_APPS_SCRIPT_URL`: the Apps Script Web app URL ending in `/exec`.
- `MFI_APPS_SCRIPT_SECRET`: exactly the same value as Script Property `MFI_API_SECRET`.

The Edge Function `mfi-leads` is deployed with JWT verification enabled. The browser calls it using the logged-in Supabase session. The shared secret remains server-side.

## 3. Test

After both secrets are saved, sign in to Inquiry & Project Monitor, open Leads Management, and click Sync Leads. The API should return the current rows from the `Leads` tab.

The expected sheet headers include:
`Lead Reference ID`, `Visitor Company`, `Visitor Name`, `Lead Temperature`, and `Lead Type`.

## Data rules

- API action is read-only; it does not write to the spreadsheet.
- Only the `Leads` tab is read. Analysis and mapping tabs are not returned.
- The UI derives its KPI values from actual sheet values:
  - Potential Customers = `Lead Type` equals `Potential Customer`
  - Hot Leads = `Lead Temperature` equals `Hot`
  - No Follow-up Data = blank or `No Data` in `Follow-up Actions`
- The API excludes rows without a Lead Reference ID.
- The stable `Lead Reference ID` is passed into Inquiry creation. The application does not infer an industry or create an artificial lead status.
