# AirQo Nexus application review

**Date:** 1 December 2026  
**Repository:** `src/nexus`  
**Purpose:** Frontend fixes, measured performance context, improvement roadmap, and review coverage.

## Summary

The app has **79 page entry files** across individual-user, organization, system-admin, console, and public flows, plus **7 Next.js API route handlers**. I reviewed the shared app shell, SEO metadata and routing, login/session handling, social-account password UX, analytics integration, and main service contracts. A signed-in Edge route crawl visited all 79 page routes with neutral placeholders for dynamic segments. That proves route rendering coverage, not that every button, form, role combination, OAuth provider, or data workflow passed end-to-end; those still need valid test data and role-specific acceptance tests.

The screenshot reports GTmetrix **Grade B**, **Performance 93%**, **Structure 83%**, **LCP 4.7 s**, **TBT 29 ms**, and **CLS 0**. LCP is the clear measured opportunity; TBT and CLS are already strong. The screenshot has no waterfall or server timing, so it cannot identify whether the LCP delay comes from server response, the page's largest element, a font/image, or another resource.

## Frontend changes made

| Area                                | Change                                                                                                                                                                                                                          |
| ----------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| App entry and SEO                   | Restored the original `/` to `/user/home` redirect. Added route titles, descriptions, keywords, canonical URLs, and Open Graph/Twitter metadata to existing app routes; no marketing homepage was added.                        |
| Search visibility boundaries        | Dashboard/account pages remain `noindex`. Robots allow crawlers to read user and organization route metadata while server-side auth protects content. System, console, API, invitation, and request routes remain disallowed.   |
| Build and font loading              | Removed the remote Inter font fetch after production builds failed on network access. The system font stack avoids a third-party font request at startup.                                                                       |
| Production startup and white screen | `start` now launches the standalone output. A helper validates the build and copies `.next/static` and `public`; previously HTML returned 200 while styles and scripts returned 404.                                            |
| Social-only account settings        | When the API reports `password: false`, Security Settings offers password setup rather than asking for a current password the user does not have.                                                                               |
| Sign-in errors                      | Backend 5xx/404 and rate-limit responses now show service-unavailable or retry messages instead of invalid credentials.                                                                                                         |
| System security                     | A missing flagged-token endpoint shows unavailable state instead of an empty list; the backend finding is documented separately.                                                                                                |
| Authentication consistency          | Consolidated duplicated `normalizeAuthMethods` logic and aligned the middleware secret fallback with NextAuth.                                                                                                                  |
| Error logging                       | Auth-related console logging no longer prints raw errors or response bodies; shared error messages redact sensitive values.                                                                                                     |
| Metadata repetition                 | Removed 29 repeated per-page Open Graph blocks and centralized social title/description generation.                                                                                                                             |
| PostHog and GA4                     | Centralized event capture and URL/property sanitation, disabled duplicate automatic pageviews, removed weak hashes and direct location/search data, added social-auth completion tracking, and corrected page dwell accounting. |
| Deferred assistant code             | The assistant uses a route-shell dynamic import and was not requested on checked routes when `NEXT_PUBLIC_AI_ENABLED=false`.                                                                                                    |

## Improvement roadmap by area

### Performance and loading

1. Re-run GTmetrix or Lighthouse against the same URL, Seattle test region, viewport, and cache state. Keep the report waterfall and identify the actual LCP element before applying image or server optimizations.
2. Record TTFB separately from client rendering. If TTFB is high, inspect CDN/Next server and API timings; if it is low, prioritize the LCP asset and critical CSS/font path.
3. Keep map, charting, and AI experiences route-scoped. Verify Mapbox, Recharts, and assistant code are not pulled into the public landing/login critical path; dynamically load large modules only on the routes that need them.
4. Preserve the current low TBT and zero CLS with skeleton dimensions, explicit image sizes, and delayed noncritical scripts. The lint run still reports an existing `<img>` warning in `src/modules/data-download/components/site-details/SiteHealthRecommendationsCard.tsx:228`; evaluate replacing it with `next/image` after checking its source and layout constraints.
5. The latest build reports roughly **2.2–2.56 MB First Load JS** on many authenticated routes versus **88.1 kB** on `/`. This is a substantial authenticated-route bundle budget to investigate with a module analyzer and real waterfall; the lazy assistant was verified not to load while disabled, but the build table did not show a measurable route-size reduction at its displayed precision.

### SEO and sharing

1. Configure `NEXT_PUBLIC_BASE_URL` to the canonical production origin and verify the rendered sign-in/app-route `<title>`, description, canonical, `og:title`, `og:description`, `og:image`, `twitter:card`, and image HTTP status with a crawler that does not execute application JavaScript. `/` redirects into the existing app instead of serving a separate landing page.
2. A dedicated AirQo Nexus share card is now generated at `public/images/airqo-nexus-social-card.jpg` (1200×630) and wired into the shared Open Graph/Twitter metadata, including the map and profile overrides. Validate the live image URL and preview in LinkedIn/Facebook debuggers after deployment; production crawler behavior cannot be confirmed while the local app server is stopped.
3. Keep `/user`, `/org`, `/system`, `/console`, API, invitation, and request flows out of the index. Publish only public explanatory pages in the sitemap as new public content is added.
4. The authenticated product has no indexable public feature pages; its SEO coverage is limited to route metadata and social previews. Keep any future public marketing content on the existing AirQo website unless a Nexus landing page is explicitly requested.

### Analytics and measurement

1. The local `.env.local` has no PostHog project key or host, so PostHog does not initialize in this local build and no live ingestion or dashboard event was verified. Set the approved `NEXT_PUBLIC_POSTHOG_KEY` and `NEXT_PUBLIC_POSTHOG_HOST` in the build environment, rebuild, and confirm `$pageview`, page dwell, auth outcome, and product interaction events in PostHog Live Events. `NEXT_PUBLIC_*` values are compiled into the client bundle.
2. The implementation captures route templates instead of dynamic IDs, disables autocapture/session recording, strips query strings and sensitive properties in a global `before_send` boundary, and avoids sending email/search/location values or weak hashes. Organization group analytics retains the stable group identity with coarse status/type only; it no longer includes the organization name.
3. Keep a versioned event dictionary with owner, trigger, allowed properties, and success/failure semantics. Add a consent and retention review before expanding user properties, and validate event counts against backend aggregates so navigation or duplicate delivery does not inflate product metrics.
4. Backend usage statistics use a separate authenticated `POST /users/usage/events` endpoint. Its ingestion, validation, idempotency, and retention expectations are listed as verification items in [backend-team-report.md](./backend-team-report.md); PostHog client configuration is a frontend/build deployment concern.

### Authentication and account security

1. Confirm the backend always returns a complete `authMethods` object. The UI currently treats an omitted `password` flag as password-capable, so omission can display the wrong sign-in path.
2. Align provider methods end to end. `AuthMethods` includes Microsoft/Facebook/Apple, while login buttons currently support Google/GitHub/LinkedIn/X. Do not show a provider as a usable login method until both callback and UI support are confirmed.
3. Add integration coverage for password-only, social-only, and linked accounts; password addition; refresh failure; expired sessions; unsupported providers; and account recovery.
4. See [backend-team-report.md](./backend-team-report.md) for the server-side authorization, OAuth, enumeration, and recovery requirements.

### Data screens and navigation

1. Exercise every user, organization, and admin route with the roles that can access it. Confirm empty, loading, error, stale-data, and permission-denied states, not only the populated happy path.
2. Keep organization/group identifiers in request keys, abort requests on route/group changes, and confirm that late responses cannot cross group boundaries.
3. For large tables and exports, check server pagination, cancellation, responsive overflow, and recovery after partial failures. Prefer a reusable table/filter/empty-state pattern where behavior is genuinely shared.

### Accessibility and mobile

1. Check keyboard-only navigation through login, social sign-in, account settings, data export, menus, and dialogs. Verify focus return and accessible names after opening and closing dialogs.
2. Test narrow mobile widths and browser zoom for map controls, chart legends, long organization names, wide tables, and account settings.
3. Preserve reduced-motion behavior for newly introduced motion and avoid full-white loading transitions.

### Maintainability and duplication

The auth-method normalizer and repeated route social metadata were consolidated. The app is large enough that a repository-wide duplication cleanup should be based on measured duplication reports and ownership boundaries; broad scripted consolidation risks changing unrelated dashboard behavior. Next cleanup candidates are repeated filter/table shells and repeated export-state handling, after confirming their API and accessibility behavior match.

## Browser coverage and verification

The E2E configuration points to `http://localhost:3210`; Edge was opened in a separate profile at the requested local address, `http://localhost:3000`. Before the startup fix, sign-in HTML returned 200 while `/_next/static` resources returned 404, creating the white screen. After the fix, the sign-in form and initial assets loaded, and the user confirmed a successful sign-in after the app could reach the configured staging API.

The 79-route crawl was completed before the final root-route cleanup and used neutral placeholders for dynamic segments. **77 routes settled with nonempty content inside the 1.15-second per-route window**. The two slower routes were checked separately: the invalid organization root redirected to `/user/home`, and the system-user detail route rendered its expected failed-to-load state for the nonexistent placeholder ID. The crawl captured **zero runtime exceptions and zero broken images**. A failed resource was observed on the organization rankings page using the dummy tenant, so a valid organization and role are still needed to validate that data flow. A separate Security-page check observed the flagged-token API 404 documented in the backend handoff; the latest root redirect was then tested separately after the cleanup.

A focused final pass checked `/`, `/user/login`, `/user/home`, `/user/map`, `/user/air-quality/rankings`, `/user/data-export`, `/user/profile`, and `/system/security`. The Profile Security tab click updated the URL to `?tab=security`, showed its selected state, and rendered the panel. After the original redirect was restored, Edge followed `/` to `/user/login`; sign-in HTML included title, description, Open Graph title/description/image, and `noindex`. `robots.txt` now allows user and organization routes to expose these metadata tags while the server-side auth middleware protects their content. The restored root no longer renders the marketing hero. With `NEXT_PUBLIC_AI_ENABLED=false`, the assistant chunk was not requested on the checked routes.

This was route-render and selected-control coverage, not full end-to-end validation of every form, permission matrix, OAuth provider, export, or business-data mutation. The configured Selenium suite was not run against staging because its tests include organization requests and create/delete workflows; a disposable tenant and test identities are needed to run those mutation-capable paths safely. The authenticated route crawl may emit normal page-usage telemetry to the configured staging API; no production API was accessed and no business-data form, deletion, invite, password, OAuth, or export action was submitted. Keyboard-only and narrow-mobile testing also remain follow-up QA.

PostHog cannot be verified end to end locally because `.env.local` has no PostHog project key or host, so it does not initialize in this build. The frontend sanitizer and event behavior have automated coverage, but event delivery must be checked after build-time configuration is supplied. No production analytics configuration was inspected.

Commands run from `src/nexus`:

- `yarn.cmd type-check` — passed.
- `yarn.cmd lint` — passed with one existing `<img>` warning at `src/modules/data-download/components/site-details/SiteHealthRecommendationsCard.tsx:228`.
- `yarn.cmd test --runInBand` — **174 suites; 2,472 passed, 1 skipped (2,473 total)**.
- `yarn.cmd build` — passed and generated 51 static pages. `/` redirect had **88.1 kB** First Load JS; many authenticated routes were about **2.05–2.56 MB**. The build retains the same `<img>` warning and reports outdated `caniuse-lite` data.
- `yarn.cmd start` — running the generated standalone server at `http://localhost:3000`; HTML and static assets returned HTTP 200 after the startup fix.
- `yarn.cmd format:check` — reports formatting issues in **329 files** across the full project. I did not reformat the whole app because that would introduce unrelated churn; the review reports and analytics/privacy files relevant to this work were formatted and checked separately.
