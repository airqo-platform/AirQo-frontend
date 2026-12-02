# AirQo Nexus backend handoff

**Date:** 1 December 2026  
**Scope:** Backend work the frontend cannot enforce or verify on its own.

## Evidence and limits

This report is based on Nexus frontend contracts and call sites. The backend repository was not available in this workspace, so server behavior, database constraints, rate limits, OAuth provider validation, and production logs were not inspected. Items below are therefore split between behavior visible in the frontend and backend controls that must be verified; they are not claims that an uninspected backend is exploitable.

The app exposes the following authentication contract to the frontend:

| Operation                          | Frontend call                                                          | Backend contract or control to verify                                                                                                                    |
| ---------------------------------- | ---------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Discover account methods           | `POST /users/check-email`                                              | Public response currently includes `exists` and optional `authMethods`; prevent enumeration and return a stable schema.                                  |
| Password sign-in                   | `POST /users/login`                                                    | Return the same generic failure for unknown, disabled, locked, and invalid-password accounts.                                                            |
| Password recovery                  | `POST /users/forgotPassword`, then `PUT /users/updatePasswordViaEmail` | Generic request response, single-use expiring token, and replay protection.                                                                              |
| Change an existing password        | `PUT /users/updatePassword?id=<userId>`                                | Derive the actor from the authenticated session; never authorize from the query ID alone. Require the current password or recent step-up authentication. |
| Add a password to an OAuth account | `POST /users/setPassword?tenant=airqo`                                 | Authorize only the authenticated account, verify recent identity proof, and allow this path only when no password is already set.                        |
| Start social sign-in               | `/users/auth/{provider}` and `/users/auth/callback/{provider}`         | Validate the provider response, redirect allowlist, transaction state, and replay protection.                                                            |
| Record page usage                  | `POST /users/usage/events`                                             | Validate authenticated identity, event schema, route privacy, batch bounds, duplicate handling, and retention independently of client-side validation.   |

Relevant frontend references: `src/shared/services/authService.ts`, `src/shared/services/userService.ts`, `src/shared/lib/oauth-session.ts`, `src/shared/lib/auth.ts`, `src/shared/types/api.ts`, and the login/account security screens.

## Observed backend contract gap

During an authenticated browser pass against the configured staging API, the Security page requested `GET /api/v2/users/tokens/flagged-tokens` and received **404**. The frontend originally caught that status and rendered an empty flagged-token list; that misleading frontend behavior has now been corrected to show that the data is unavailable. Confirm whether this endpoint is meant to be deployed; if it is, implement and authorize it consistently with the blocked-ASN endpoint. If it is intentionally unsupported in an environment, return an explicit capability state or a stable empty response rather than an indistinguishable 404. Production behavior was not checked.

## Priority 1 — usage-event ingestion contract to verify

The frontend sends authenticated page-usage batches to `POST /users/usage/events`. The client caps each batch at **50** events, sends a session identifier separately, restricts the event type to `page_view`, clamps duration to **0–14,400 seconds**, and sends route templates rather than user-supplied search text. Client validation is not a security boundary, and browser delivery is best-effort: a tab may close after send, a response may be lost after the server commits, and a user can replay or forge a request.

Please confirm the backend independently:

1. Derives the user and organization authorization context from the authenticated token; never trusts a client-provided user ID, organization name, or session ID for authorization.
2. Enforces the 50-event batch limit, fixed event-type allowlist, route length and character bounds, integer duration bounds, request-body limit, and per-user/source rate limits.
3. Defines duplicate handling for retried or replayed batches. If exact-once ingestion is needed, accept a server-verifiable idempotency/event ID; otherwise document at-least-once/possible-loss semantics and make dashboards resilient to duplicates.
4. Returns a clear success/failure response for whole-batch rejection. The frontend intentionally does not retry beacon failures or 5xx responses, so monitoring must distinguish validation failures from transient delivery loss.
5. Applies documented retention and deletion behavior to session IDs and usage records, excludes credentials and raw URL query values from logs, and provides aggregate reconciliation against the client event taxonomy.

These are contract checks, not confirmed backend defects: the backend source, ingestion response, and storage policy were not available for inspection. PostHog client initialization is controlled by frontend build-time variables and is not a backend action item.

## Priority 0 — identity and password authorization

### 1. Make password setup self-scoped and step-up protected

The current `setPassword` request sends only `password` and `confirmPassword`; there is no current password in this request. That is the right UX for a social-only account, but it means the backend must establish the caller's identity from its authenticated session and apply stronger checks than “valid bearer token.”

Recommended policy:

1. Require a verified, authenticated account session. Require recent re-authentication with the linked provider, or a short-lived email challenge when that provider cannot re-authenticate. Bind the proof to the account, the password-setting action, and a short expiry.
2. Permit this endpoint only when the account has no password credential. If a password already exists, return a stable conflict response and require the normal password-change flow with current-password or step-up proof.
3. Ignore caller-supplied user IDs and tenant authority. Scope the operation to the authenticated subject and verify any tenant against that account.
4. Hash with a memory-hard password KDF such as Argon2id; never store, return, or log the submitted password. OWASP recommends Argon2id and documents baseline parameters in its [Password Storage Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html).
5. Commit the credential and the auth-method state atomically. Notify the account owner, audit the event, rotate or revoke refresh credentials according to session policy, and return the updated auth-method flags.

The same ownership rule applies to `PUT /users/updatePassword?id=<userId>` and profile updates: the authenticated subject must match the target resource, regardless of the query string.

### 2. Validate provider identity and account linking on the server

Use the provider's stable `(issuer, subject)` identity as the linked identity key. Require a verified email claim before treating provider email as verified; do not silently merge an existing account based only on a matching email string. Linking or unlinking should require an authenticated session and recent proof of control of the provider being changed. Prevent removal of the final usable sign-in method.

For each provider callback, verify issuer, audience, expiry, transaction state, and nonce/PKCE binding as applicable. Restrict post-login redirects to an allowlist. Reject reused or expired authorization codes and mismatched state. These controls follow the [OpenID Connect Core](https://openid.net/specs/openid-connect-core-1_0.html) identity claims and the IETF [OAuth 2.0 Security BCP (RFC 9700)](https://datatracker.ietf.org/doc/html/rfc9700).

The frontend currently recognizes `google`, `github`, `linkedin`, and `twitter` as sign-in buttons, while its auth-method model also includes `microsoft`, `facebook`, and `apple`. Confirm which callback routes are actually supported. A provider must not be returned as a usable linked method if Nexus cannot start sign-in for it; coordinate any provider expansion with the frontend.

## Priority 1 — reduce account discovery and recovery abuse

### 3. Review the public email-check endpoint

`/users/check-email` is called before password entry and the response tells the client whether the account exists and which auth methods it has. The UI also displays an explicit “Account not found” message. The frontend service comment says this endpoint is rate-limited, but that control could not be verified here.

Prefer removing the existence signal from the public flow. If product requirements keep it, apply documented limits by both source and normalized identifier, abuse monitoring, and response behavior that does not reveal account state through status, body, or materially different timing. Return only the minimum provider guidance needed by the login UI. OWASP describes account enumeration through status, response text, and timing in its [Authentication Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Authentication_Cheat_Sheet.html). Removing the signal requires a matching frontend login-flow change.

### 4. Make reset and recovery generic, one-time, and bounded

For existing, absent, disabled, and social-only accounts, password-recovery requests should return the same public response, such as “If this address is registered, instructions will be sent.” Use a high-entropy token stored as a hash, with a short expiry, one successful use, and invalidation after password change. Rate-limit sends and verification attempts, and avoid placing bearer reset tokens in logs or analytics. OWASP covers these controls in its [Forgot Password Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Forgot_Password_Cheat_Sheet.html).

Define recovery behavior for a social-only account explicitly. A password reset may establish a password only after proof of control of the already verified account email; it must not create a new provider link or merge identities.

## Priority 1 — make auth-method state authoritative

`authMethods` is optional in the frontend's `CheckEmailResponse`, `LoginResponse`, and enhanced OAuth profile. The login screen treats an omitted `password` flag as if password sign-in is available. Return a complete object on every relevant response, with explicit booleans for `password`, `google`, `github`, `linkedin`, `microsoft`, `twitter`, `facebook`, and `apple`. Define each flag as a credential actually linked to that user, not a provider globally enabled for the application.

Update the value atomically after password creation/change, provider link/unlink, recovery, and account deletion. Do not return password hashes, provider access tokens, or other provider secrets as part of this object.

## Priority 1 — remove bearer tokens from OAuth redirect URLs

The current frontend consumes an OAuth result from a URL fragment key named `token`, removes the fragment, and forwards the bearer token into the NextAuth credentials flow. This keeps the token out of the initial HTTP request, but the bearer credential still enters browser JavaScript and the URL/history surface before cleanup.

For the next protocol revision, return a short-lived, single-use authorization code bound to the browser transaction and redirect URI. Exchange it server-side using Authorization Code with PKCE, then establish the application session with a secure, HttpOnly cookie. Do not put the API access token or refresh token in a query string or fragment. RFC 10017 identifies token exposure in URL fragments as a drawback of the implicit flow and gives Authorization Code with PKCE as current browser-based best practice: [OAuth 2.0 for Browser-Based Applications](https://datatracker.ietf.org/doc/html/rfc10017). This is a coordinated backend/frontend change.

## Recommended social-only password flow

```mermaid
sequenceDiagram
  actor User
  participant App as Nexus app
  participant API as AirQo API
  participant IdP as Social identity provider
  User->>App: Sign in with provider
  App->>API: Start OAuth transaction
  API->>IdP: Authorization Code + state/PKCE
  IdP-->>API: One-time authorization code
  API->>IdP: Validate code and exchange it
  IdP-->>API: Verified identity claims
  API-->>App: Authenticated session; password=false
  User->>App: Choose Set a password
  App->>API: Request short-lived step-up proof
  API->>IdP: Re-authenticate linked identity
  IdP-->>API: Fresh verified identity proof
  App->>API: Set password with proof
  API->>API: Verify subject, proof, policy; store password hash
  API-->>App: Updated authMethods; password=true
```

Keep password addition separate from password change. A provider-only session must not be able to overwrite an existing password without fresh proof, and the client must never be trusted to declare that the account lacks one.

## Backend acceptance checks

- A Google-only account returns `password: false`, signs in with Google, and can set a password only after fresh provider proof.
- A password-only account cannot use the OAuth-only setup endpoint to replace its password.
- A user cannot set or change another user's password by changing the `id` query parameter or tenant parameter.
- Replayed, expired, wrong-purpose, or wrong-account step-up and recovery tokens are rejected.
- Provider callbacks reject wrong audience/issuer, invalid state or nonce, expired assertions, reused codes, and unapproved redirects.
- An unverified or mismatched provider email does not silently link to an existing account; removing the last usable sign-in method is denied.
- Login, check-email, and recovery responses do not reveal whether an account exists, is disabled, or is social-only; limits and timing behavior are exercised under load.
- Password hashes and tokens are absent from application, proxy, analytics, and support logs; password changes and account recovery generate an audit event and the agreed notification.

## Backend performance follow-up

The supplied GTmetrix screenshot shows LCP **4.7 s**, TBT **29 ms**, and CLS **0**. It does not include a waterfall or server timings, so it does not establish that API latency caused the LCP. Correlate the page's navigation timing with Next.js/server TTFB and API p50/p95 for the first view, then inspect the slowest endpoint and payload before changing indexes, caching, or response shapes. Track backend latency and error rate by route without logging credentials or personal request bodies.
