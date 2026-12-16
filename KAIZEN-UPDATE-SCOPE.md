# KAIZEN SalesApp Update Scope

This draft PR tracks the requested feature and refinement package. It is intentionally a draft until implementation and verification are complete.

## A. Inquiry and project workflow
- [ ] Remove Start Processing and Send Quotation actions from inquiry detail.
- [ ] Move Convert N/R into the New Inquiry creation flow.
- [ ] Rename Project Rank to Priority; use the agreed values after product confirmation.
- [ ] Remove PO Value from inquiry editing. Capture PO evidence (PNG/PDF) when converting an inquiry into an official project.
- [ ] On accepted PO evidence, transition the record into an official project.
- [ ] Add sequential project checklist with evidence required at each stage: Engineering Meeting, Material Purchasing, Workshop Working Mechanical, Workshop Working Electrical, Workshop Working Refractory, QC, Commissioning.
- [ ] Remove Planning Status, Technical Information JSON, and Commercial Information JSON from the form/detail UI.
- [ ] Clear the change-reason field after every edit; require a fresh reason for each subsequent edit.
- [ ] Keep historical inquiry/project data intact; schema changes must be additive and backward-compatible.

## B. MOM upload controls
- [ ] Support up to five MOM files.
- [ ] MOM N+1 becomes available only after MOM N has been uploaded.
- [ ] Validate file type/size and show clear upload state.
- [ ] Preserve existing uploaded MOM records.

## C. Employee Overview
- [ ] Replace the weekly table presentation with employee cards showing member icon, name, ID, and role.
- [ ] Bright neon-green state when the employee has submitted today's activity; dark gray otherwise.
- [ ] Activity status must be based on a persisted, date-specific submission, not a browser-only visual state.

## D. Mascot presentation
- [ ] Correct dashboard mascot crop/position so the top of the head is never clipped.
- [ ] Keep the existing asset and avoid adding a decorative backing layer.

## E. Inventory Management
- [ ] Add item name, opening quantity, input date, issue/return date, and item classification.
- [ ] Classification: loanable item or customer merchandise.
- [ ] Track quantity movements and history; prevent negative stock.

## F. Quotation Generator
- [ ] Build a dedicated quotation form with repeatable product/quantity rows.
- [ ] Generate a simple PDF matching the supplied SWIF ASIA three-page draft quotation:
  1. Letterhead, customer/reference details, pricing table, subtotals and total.
  2. Scope of Work and Out of Scope.
  3. Quotation Notes, validity, delivery, installation, payment terms and signature.
- [ ] Keep PDF generation server-side or otherwise lightweight for the browser.
- [ ] Do not invent quotation numbering, legal terms, or signature data.

## G. Verification / release
- [ ] Review Supabase schema, RLS and Storage policies before any migration.
- [ ] Test permissions for Admin, Management, Director and member roles.
- [ ] Test file upload ordering, inventory quantity integrity, quotation PDF output, and responsive UI.
- [ ] Do not merge to main until checks pass and the PR is reviewed.
