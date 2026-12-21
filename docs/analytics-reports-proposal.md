# KAIZEN Analytics & Reports — Proposal for Management Review

**Status:** Proposal only — no production code or database changes in this PR  
**Target:** `main`  
**Decision confirmed:** Price analysis = Engineering Estimate and Sales Quotation shown separately; product demand = canonical product category (`work_type`).

## 1. Executive summary

The current Analytics & Reports page is too limited to support management decisions. It currently shows four KPI cards, two basic charts (status and requester type), and a customer table ranked by `estimated_value`. It does not yet provide product-demand rankings, separate Engineering and Sales value rankings, a consistent conversion pipeline, or global filters.

The proposal turns the page into a management reporting view that answers:

- Which product categories receive the most and least inquiries?
- Which opportunities have the highest and lowest Engineering estimates?
- Which opportunities have the highest and lowest Sales quotation values?
- How effectively do inquiries move to released quotation and order?
- Which customers contribute the most inquiries, quotations, orders, and quoted value?
- Where are planning and quotation activities waiting or overdue?

This PR is intended for stakeholder review of scope and business definitions. It does not claim that the proposed features are already implemented.

## 2. Findings from the current repository

The current application is a static GitHub Pages frontend using Supabase. The relevant files are:

- `salesapp-v2.html`: Analytics & Reports markup.
- `salesapp-v2.js`: data loading, dashboard rendering, analytics calculations, and CSV export.
- `salesapp-v2.css`: existing chart, panel, table, and responsive styles.
- `supabase/schema.sql`: inquiry fields and database constraints.

Observed implementation details:

1. Analytics currently calculates quotation count from `quotation_status === 'RELEASED'`, order count from `status` in `NEW_ORDER/REPEAT_ORDER`, and win rate from order and lost/cancelled records.
2. The customer table currently sums `estimated_value`, although the page labels the value as potential value. This does not distinguish Engineering estimate from Sales quotation.
3. The dashboard work chart groups `work_type` together with `project_name`, causing each project name to fragment the product-category totals.
4. The Dashboard has a separate `Project Rank by Product` panel based on project name and project rank. The requested direction is to remove that panel while retaining Inquiry Rank.
5. The database schema already defines `work_type` as a controlled category and has numeric fields `engineering_cost_estimate`, `quotation_release_value`, and `po_value`. These should be reused rather than creating duplicate columns without need.
6. Inquiry data is currently loaded in the browser with a 1,000-row limit. This is acceptable for the current seed-data verification but must be revisited if the live dataset grows beyond that limit.

## 3. Goals

- Provide an accurate executive overview of inquiry, quotation, order, and loss performance.
- Show product demand using the controlled `work_type` category only.
- Show Engineering estimate and Sales quotation values independently.
- Preserve Inquiry Rank (AA, AB, BA, BB) and its definitions.
- Remove the redundant Project Rank by Product panel.
- Make all report panels respond to one consistent filter state.
- Allow management to drill from an aggregate result to the underlying inquiry.
- Keep CSV export consistent with the active filters.
- Preserve existing authentication, role permissions, Row Level Security, inquiry editing, and history behavior.

## 4. Non-goals

- No redesign of Inquiry Register or inquiry edit forms in this change.
- No changes to inquiry numbering, status lifecycle, or role permissions.
- No automatic reminders or notifications for historical overdue inquiries.
- No new analytics vendor or chart dependency; use the existing static frontend and current chart styling unless code review finds a strong reason otherwise.
- No new database columns unless schema inspection during implementation proves they are required.

## 5. Proposed page structure

### A. Global filters

Place one filter toolbar above the Analytics & Reports panels:

- Inquiry year
- Received-date range
- Product category (`work_type`)
- Customer
- Sales PIC
- Inquiry Rank
- Inquiry status
- Quotation status
- Project status

All KPI cards, charts, tables, and CSV exports must use the same filtered inquiry set. Date filtering uses the inquiry received date; rows with no received date remain excluded only when a date range is actively selected and should be counted in an unclassified-date indicator where practical.

### B. Business Performance Overview

KPI cards:

| KPI | Definition |
|---|---|
| Total Inquiry | Count of unique inquiry IDs in the filtered set |
| Active Prospect | Inquiry not classified as New Order, Repeat Order, or Loss Order |
| Quotation Released | Unique inquiries with `quotation_status = RELEASED` |
| Get Order | Unique inquiries classified as an order by the agreed order rule |
| Lost Order | Unique inquiries classified as lost |
| Win Rate | Get Order / (Get Order + Lost Order) × 100 |

Project Cancelled is reported separately and excluded from the Win Rate denominator. Under Customer Review and unknown/unanswered statuses are not treated as wins or losses.

**Order classification rule:** count each inquiry once if `status` is `NEW_ORDER` or `REPEAT_ORDER`, or if `project_status` is `GET_ORDER`. This union avoids double counting when both fields indicate the same order. Lost classification is based on `status = LOSS_ORDER` or `project_status = LOST`; cancelled classification is separate.

### C. Product Demand Analysis

Use the controlled `work_type` values:

- Melting Furnace
- Holding Furnace
- HT Furnace
- Other Furnace
- Dust Collector
- Repair Works
- Modification/Upgrade
- Fuel Efficiency
- Others

Group by category only. Do not concatenate `project_name` into the category label. Missing categories appear as **Uncategorized**, not silently omitted.

Visuals and tables:

- Horizontal bar chart: inquiries per product category.
- Most Requested Products: descending inquiry count.
- Least Requested Products: ascending inquiry count.
- Per-category supporting metrics: inquiry count, share of filtered inquiries, released quotations, orders, conversion rate, and total Sales quotation value.

Categories with zero inquiries should remain visible in the least-requested view. Ties should use alphabetical category order for stable results.

### D. Project Value Analysis

Keep two independent value sections.

**Engineering Estimate** uses `engineering_cost_estimate`:
- Highest estimate
- Lowest estimate
- Average estimate
- Total estimate
- Ranked project/inquiry table

**Sales Quotation** uses `quotation_release_value`:
- Highest quotation
- Lowest quotation
- Average quotation
- Total quotation value
- Ranked project/inquiry table

Each ranked row should show inquiry number, customer, product category, project name, value, and current project/quotation status. Tables should sort both ascending and descending and link to the source inquiry.

Null values are missing data and must not be converted to Rp0. Explicit numeric zero remains a stored zero, but missing values must not enter highest/lowest/average calculations. Engineering estimate and Sales quotation must never be added together or presented as the same metric. `po_value` remains a separate Purchase Order value and may be used in order/customer reporting, not as a fallback that silently replaces Sales quotation.

### E. Sales Conversion Pipeline

Show the sequence:

`Inquiry → Quotation Released → Get Order`

Display counts and rates for:

- Inquiry → Quotation Released
- Quotation Released → Get Order
- Inquiry → Get Order

Also report Lost Order, Project Cancelled, Under Customer Review, and Unknown Response separately. Conversion rates must be calculated from unique inquiry IDs and documented denominator rules; do not infer that aggregate stage counts necessarily represent a strict cohort unless the underlying records confirm it.

### F. Inquiry Rank

Retain the four existing definitions:

| Rank | Definition |
|---|---|
| AA | Project confirmed, no competitor |
| AB | Project confirmed, with competitor |
| BA | Project unconfirmed, no competitor |
| BB | Project unconfirmed, with competitor |

Show a chart, count, share, and an explicit Uncategorized count. The redundant Project Rank by Product panel is removed from the Dashboard; do not remove the Inquiry Rank panel or the `inquiry_rank` field.

### G. Customer Performance

Provide selectable rankings:

- Most inquiries
- Most released quotations
- Most orders
- Highest Sales quotation value
- Highest Purchase Order value (where populated)

Show inquiry, quotation, order counts, Sales quotation value, and PO value as separate columns. Inquiry volume is not a proxy for profitability.

### H. Planning & Quotation Status

Show the current planning and quotation status distribution using existing stored values. Add a table for overdue items for operational review. Historical overdue records must not trigger new notifications merely by appearing in Analytics.

### I. Inquiry Detail

Provide a filterable/sortable table with inquiry number, customer, project name, product category, rank, inquiry status, quotation status, project status, Engineering estimate, Sales quotation, Sales PIC, and deadline. Clicking a row opens the existing inquiry detail view.

## 6. CSV export

CSV export must use the same filtered set and include the same key fields as the inquiry detail table. Export should not silently export all records when filters are active.

## 7. Data and calculation rules

- Use unique inquiry `id` for counts to avoid duplicate counting.
- Use `work_type` for category aggregation; `project_name` remains the project-level descriptor.
- Use `engineering_cost_estimate` and `quotation_release_value` independently.
- Use `po_value` only as Purchase Order value.
- Distinguish NULL from explicit zero.
- Keep uncategorized rank/category records visible.
- All panels must derive from the same filter state and consistent status classification helpers.
- Avoid counting an inquiry twice if both status fields indicate the same order/loss outcome.
- Preserve RLS and do not expose service-role credentials to the browser.

## 8. Implementation approach

**Recommended approach: incremental enhancement of the existing static frontend.**

The current project already uses `salesapp-v2.html`, `salesapp-v2.js`, and `salesapp-v2.css`, with custom chart helpers and Supabase queries. Reuse this architecture rather than introducing a framework or a new chart package for this reporting change.

Implementation sequence:

1. Verify current live schema and data fields; inspect null/zero distribution for the two value columns and `work_type`.
2. Extract pure calculation helpers for status classification, category aggregation, value ranking, and conversion metrics.
3. Add tests for those helpers, including conflicting status fields, missing categories, null values, explicit zero, and duplicate stage flags.
4. Replace the Dashboard's fragmented work chart with category-level aggregation and remove the Project Rank by Product panel; keep Inquiry Rank.
5. Expand Analytics & Reports markup and responsive styles.
6. Add global filters and ensure all KPI/chart/table/export outputs use the same filtered set.
7. Add customer and planning/quotation reports and inquiry drill-through.
8. Verify against seed data and representative records with populated values; compare all displayed totals against independently checked calculations.

## 9. Acceptance criteria

- [ ] Product demand chart groups by `work_type` only.
- [ ] Most-requested and least-requested product tables are correctly sorted.
- [ ] All controlled categories, including zero-count categories, can be inspected.
- [ ] Inquiry Rank remains visible and accurately reports AA/AB/BA/BB plus unclassified.
- [ ] Project Rank by Product panel is removed.
- [ ] Engineering Estimate and Sales Quotation have separate highest/lowest/average/total metrics.
- [ ] NULL values are not shown or ranked as Rp0.
- [ ] Order, loss, cancellation, and win-rate rules are consistent across KPI and pipeline.
- [ ] Customer ranking supports inquiry, quotation, order, and value measures.
- [ ] Planning and quotation status reports use actual stored statuses.
- [ ] Global filters update every relevant panel and CSV export.
- [ ] Inquiry drill-through opens the correct record.
- [ ] Existing login, role permissions, RLS, inquiry form, and history workflows remain unaffected.
- [ ] Automated tests and a production build/syntax check pass before merge.

## 10. Review decisions requested from management

1. Confirm that product demand is measured by number of inquiries per `work_type` category.
2. Confirm that Engineering estimate and Sales quotation are separate value measures.
3. Confirm that Win Rate excludes cancelled and undecided projects and uses only Get Order versus Lost Order.
4. Confirm that the report is for management visibility and does not itself change inquiry workflow or send notifications.

## 11. Scope of this pull request

This pull request contains this proposal document for management review only. It does **not** change frontend behavior, database schema, or production data. Implementation should begin after the business definitions in this proposal are accepted.
