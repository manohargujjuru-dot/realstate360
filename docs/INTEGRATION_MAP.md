# Terra CRM (reference) → AVARA CRM (primary): integration map

Primary app: `e:\3inti` (Express 5 + PostgreSQL/Neon in `server/`, React in `crm/`, mounted at `#/crm`).
Reference: `e:\CRM\CRM-v1` (React/JSX + Express with an **in-memory** repository; its `database/schema.sql` was never wired to its API). Only the business rules, RBAC matrix, screens and constraints are reused. The reference's `api_records` JSONB repository is **not** copied.

## Findings that shape the plan
- The reference API stores everything in memory (its own README says so), so there is no persistence code to port. Everything below is implemented against real PostgreSQL tables with transactions.
- Reference RBAC (`shared/rbac.js`) has five roles and `resource:action` permissions. Ported as `server/rbac.mjs`, with per-role overrides stored in the database (`role_permissions`) so Super Admin can edit them in Settings.
- My CRM already had: auth (JWT), users, leads + stages, activities, tasks, site visits, plots (single project), bookings, payments, dashboard, CSV import/export, public enquiry endpoint, location map. Those are extended, not duplicated.

## Module mapping

| Reference module | Existing AVARA CRM | Required changes | New files | API changes | DB changes |
|---|---|---|---|---|---|
| Login, Unauthorized, PermissionRoute, Can | Login + session | Five roles, permission-aware `can()`, route guard, `<Can>` | `crm/session.ts` (extend) | `/auth/me` returns permissions | `users.role` widened; `role_permissions` |
| AdminLayout | `CrmApp.tsx` shell | Grouped, permission-filtered sidebar, notification bell | edit `CrmApp.tsx` | `/notifications` | `notifications` |
| Dashboard | Dashboard | Hot/qualified leads, projects, units, pipeline value, revenue, charts, today lists | edit | `/dashboard` extended | none |
| Leads, LeadDetail | Leads, LeadPanel | New fields (location, property type, BHK, interest level), CLOSED stages, dedupe on phone+email, branch/team scope, full detail page (calls, follow-ups, visits, bookings, notes) | `LeadPage.tsx` | `/leads` extended | `leads` columns |
| Enquiries | public enquiry endpoint only | Inbox, assign, convert (no duplicates) | `Enquiries` page | `/enquiries*` | `enquiries` |
| Calls | activity type `call` only | Real call log, outcome, callback, duration | page | `/calls*` | `calls` |
| FollowUps | tasks | Extend `tasks` into follow-ups (type, status, completion notes, reminders) | page | `/followups` (tasks) | `tasks` columns |
| SiteVisits | site_visits | Overlap prevention (DB exclusion constraint), check-in with GPS, feedback, project/plot/unit | page | `/visits*` | `site_visits` columns + constraint |
| Pipeline | lead stage board | Separate **deal** pipeline (7 stages), approvals, stage history | page | `/deals*` | `deals`, `deal_stage_history` |
| ProjectsAdmin | none | Projects CRUD, images/documents, dependency checks | page | `/projects*`, `/uploads` | `projects`, `project_documents` |
| MasterPlanAdmin | `plots/` site viewer (read only) | Upload layout, draw/drag plot polygons (normalised coords), save | page | `/projects/:id/layout` | `plots.geometry`, `projects.layout_image` |
| PlotsAdmin | Inventory page | Project-aware plots, price/sq ft, statuses incl. INACTIVE, bulk status, history | page | `/plots*` | `plots` re-keyed, `plot_history` |
| UnitsAdmin | none | Buildings + units (apartment/villa/commercial) | page | `/buildings*`, `/units*` | `buildings`, `units` |
| ToursAdmin | existing tour viewer (site code, not CRM) | Tour + panorama + hotspot management, activate/deactivate | page | `/tours*` | `tours`, `tour_scenes`, `tour_hotspots` |
| PropertiesCatalog, PropertyDetail | none | Unified catalogue over plots + units | pages | `/catalog*` | none (view) |
| Matching | none | Score leads against real inventory, shortlist, share | page | `/leads/:id/matches`, `/shortlist` | `lead_shortlist` |
| Bookings | bookings | Plot **or** unit, atomic inventory lock, cancel/refund | page | `/bookings*` | `bookings` extended |
| Payments | payments | Invoices, milestones, receipts, overdue, refunds | page | `/invoices*`, `/payments*` | `invoices`, `payments` extended |
| Team | Team | Employee id, designation, branch, team, manager, performance | page | `/users*`, `/teams`, `/branches` | `branches`, `teams`, `users` columns |
| PartnerReferrals | none | Partner registration, referrals, commissions, partner dashboard | page | `/partners*`, `/referrals*`, `/commissions*` | `partners`, `referrals`, `commissions` |
| Reports | none | 13 reports with filters + CSV export | page | `/reports/:name` | none |
| Settings | none | Company profile/logo, branches, notification prefs, role permissions | page | `/settings*` | `settings`, `notification_prefs` |
| audit log | activities only | Central `audit_logs` for every important write | page | `/audit` | `audit_logs` |

## Rules applied
1. Existing routes, the location map and the site viewers are untouched; `#/crm` keeps its URLs.
2. Existing tables are altered additively; legacy role names are mapped (`admin→SUPER_ADMIN`, `manager→SALES_MANAGER`, `sales→SALES_AGENT`).
3. All demo data stays in `server/demo-seed.mjs` and is never created automatically.
4. Authorisation is enforced on the server for every route; the UI only hides what the server would refuse.

## Status (what is built and tested)
Built with server-side RBAC, transactions and conflict guards, covered by `npm run test:api` (150 checks): dashboard, leads + lead page, enquiries (convert without duplicates), calls, follow-ups, site visits (overlap lock, GPS check-in), deal pipeline (discount/hold approvals, stage history), projects, master plan builder, plots, buildings and units, 360° tour manager, catalog, matching + shortlist, bookings (row-locked, idempotent), invoices, payments, receipts, refunds, partners, referrals, commissions, reports (13, CSV), settings, role permissions editor, notifications, audit log, global search.

Not built or limited:
- Email/SMS delivery (in-app notifications only; preferences are stored).
- Server-side PDF (use browser Print / Save as PDF); Excel via CSV.
- GPS check-in stores coordinates but enforces no radius.
- Uploaded files are stored on the API server's disk (`server/uploads`), with unguessable names; use object storage in production.
- Tour viewer is a simple panorama strip, not a full 360° renderer.
- Not run against a real Neon database (only the embedded Postgres used for tests).
