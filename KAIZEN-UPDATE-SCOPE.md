# KAIZEN SalesApp Update Scope

This draft PR tracks the requested feature and refinement package. It is intentionally a draft until implementation and verification are complete.

## A. Inquiry and project workflow
- [x] Remove Start Processing and Send Quotation actions from inquiry detail.
- [ ] Move Convert N/R into the New Inquiry creation flow.
- [x] Rename Project Rank to Priority in the edit form; values currently use Tinggi / Sedang / Rendah / Mengambang (confirm final wording).
- [x] Remove PO Value from inquiry editing and detail view. Capture PO evidence (PNG/PDF) when converting an inquiry into an official project.
- [ ] On accepted PO evidence, transition the record into an official project.
- [ ] Add sequential project checklist with evidence required at each stage: Engineering Meeting, Material Purchasing, Workshop Working Mechanical, Workshop Working Electrical, Workshop Working Refractory, QC, Commissioning.
- [ ] Remove Planning Status, Technical Information JSON, and Commercial Information JSON from all role-specific form/detail surfaces.
- [x] Clear the change-reason field on every edit and validate it as required.
- [ ] Keep historical inquiry/project data intact; schema changes must be additive and backward-compatible.

## B. MOM upload controls
- [ ] Support up to five MOM files.
- [x] MOM upload inputs are sequentially unlocked; submit/upload validation rejects gaps.
- [ ] Validate file type/size and show clear upload state.
- [ ] Preserve existing uploaded MOM records.

## C. Employee Overview
- [x] Replace the weekly table presentation with employee cards showing member icon, name, abbreviated profile ID, and role.
- [x] Bright neon-green state for a saved activity today; dark gray otherwise.
- [ ] Activity status must be based on a persisted, date-specific submission, not a browser-only visual state.

## D. Mascot presentation
- [x] Change mascot to contain/bottom-aligned rendering to keep the head visible.
- [ ] Keep the existing asset and avoid adding a decorative backing layer.

## E. Inventory Management
- [x] Add item name, opening quantity, input date and loanable/merchandise classification form.
- [ ] Classification: loanable item or customer merchandise.
- [x] Add transaction history and atomic stock RPC with negative-stock prevention.

## F. Quotation Generator
- [x] Add quotation form with repeatable product/quantity/price rows.
- [x] Generate a three-page PDF following the supplied SWIF ASIA draft structure:
  1. Letterhead, customer/reference details, pricing table, subtotals and total.
  2. Scope of Work and Out of Scope.
  3. Quotation Notes, validity, delivery, installation, payment terms and signature.
- [ ] Keep PDF generation server-side or otherwise lightweight for the browser.
- [ ] Do not invent quotation numbering, legal terms, or signature data.

## G. Remaining implementation work
- [ ] Convert N/R must be moved into the New Inquiry form, with PO evidence upload and official-project transition.
- [ ] Implement the seven sequential project checklist steps and required evidence upload UI.
- [ ] Remove the remaining Planning Status / technical / commercial JSON surfaces for every role.
- [ ] Verify quotation PDF layout against all three supplied PDF pages, including section subtotals and final signatory block.
- [ ] Add UI validation for loan return vs merchandise issue and complete permission testing.

## G. Verification / release
- [ ] Review Supabase schema, RLS and Storage policies before any migration.
- [ ] Test permissions for Admin, Management, Director and member roles.
- [ ] Test file upload ordering, inventory quantity integrity, quotation PDF output, and responsive UI.
- [ ] Do not merge to main until checks pass and the PR is reviewed.
