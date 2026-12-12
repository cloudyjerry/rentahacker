---
title: '10 Ways Vibe-Coded Apps Get Hacked in the First Week'
description: 'The exact security bugs AI coding assistants ship most often—from broken RLS rules and IDORs to unverified webhooks—and how to check your own app in 20 minutes.'
pubDate: '2026-12-12'
---

AI coding agents have compressed MVP development from months into a weekend. They are remarkably good at making a feature *work* on the happy path—and remarkably consistent at leaving the exact same security holes behind.

When an LLM generates an endpoint, a database rule, or a billing flow, it optimizes for "tests pass and the UI renders." It rarely thinks like an attacker with `curl`, a second browser profile, and five spare minutes.

Here are the 10 vulnerabilities we see over and over in newly shipped vibe-coded apps—and how to spot them before launch.

## 1. Wide-open Supabase RLS or Firestore rules

When an AI assistant hits a `permission denied` error while wiring up your database, its fastest fix is often disabling Row Level Security or writing a blanket rule like `allow read, write: if request.auth != null;`.

**What goes wrong:** Any authenticated user can query or overwrite *every other customer's* rows by calling the Supabase/Firebase SDK directly from the browser console using your public anon key.

**Quick check:**
- Confirm RLS is enabled on **every** public table—not just `users`.
- Verify every policy checks ownership (`auth.uid() = user_id` or tenant membership), not merely "is logged in."
- Test from a second account by swapping a record ID in the client request.

## 2. Trusting client-supplied `userId`, `orgId`, or `role`

A classic AI-generated API route looks like this:

```ts
// Vulnerable: trusts userId and plan directly from the request body
const { userId, plan } = await request.json();
await db.users.update({ where: { id: userId }, data: { plan } });
```

**What goes wrong:** Anyone can replay the request with another user's ID (IDOR) or upgrade themselves to `plan: "enterprise"` or `role: "admin"` (mass assignment).

**Quick check:** Never read identity or authorization fields from `req.body` or query params. Always derive `userId` and `orgId` from the verified server-side session, and explicitly allowlist editable fields.

## 3. UI-only authorization (forgetting the API route)

Your frontend hides the `/admin` link or disables the "Delete Workspace" button for non-admins—so everything looks locked down during a click-through demo.

**What goes wrong:** The underlying `POST /api/workspaces/delete` or `GET /api/admin/users` handler only checks that a session exists, never that the caller actually holds the `admin` role.

**Quick check:** Take a regular user's session cookie and replay every privileged `POST`, `PATCH`, and `DELETE` endpoint directly with `curl`.

## 4. Secrets leaked in client bundles or public env vars

Frameworks expose any environment variable prefixed with `NEXT_PUBLIC_`, `VITE_`, or `PUBLIC_` straight into the JavaScript shipped to every visitor's browser.

**What goes wrong:** Service-role database keys, OpenAI/Anthropic API keys, or Stripe secret keys end up in the frontend bundle—or committed into git history during rapid prototyping.

**Quick check:** Search your built `dist/` or `.next/` output for `sk_live`, `sk-`, `service_role`, `Bearer `, and `AIza`. Rotate anything that ever touched a browser or public repo.

## 5. Unverified Stripe or payment webhooks

AI assistants often write a `/api/webhooks/stripe` handler that parses `await request.json()` and immediately activates a paid subscription without verifying the `Stripe-Signature` header.

**What goes wrong:** An attacker sends a forged `checkout.session.completed` JSON payload to your webhook URL and grants themselves a free lifetime Pro account.

**Quick check:** Verify the raw request body against the provider's webhook signing secret (`stripe.webhooks.constructEvent(rawBody, sig, secret)`) before trusting a single field.

## 6. Missing rate limits on expensive or sensitive endpoints

Auth routes, magic-link senders, password resets, and LLM endpoints are prime targets for automated abuse.

**What goes wrong:** Without per-IP and per-user rate limits, a single script can rack up thousands of dollars in LLM/SMS/email API bills overnight or brute-force 6-digit OTP codes in minutes.

**Quick check:** Put rate limiting at the edge (e.g., Cloudflare Rate Limiting / Worker KV or Upstash) on `/api/auth/*`, `/api/chat`, and any route that triggers paid third-party APIs.

## 7. SSRF in "fetch URL / import from link" features

Adding a link previewer, website scraper, or "import docs from URL" feature takes ten lines of code with `fetch(userUrl)`.

**What goes wrong:** An attacker passes `http://169.254.169.254/latest/meta-data/` or an internal localhost/private-network address (`http://127.0.0.1:8080`, `http://[::1]`), turning your server into a proxy into your cloud metadata or internal services.

**Quick check:** Restrict schemes to `https:`, resolve DNS before connecting, block private/loopback/link-local IP ranges, and disable automatic redirects (or re-validate every redirect hop).

## 8. Broken file uploads & SVG/HTML XSS

User avatars and document uploads are frequently stored in a public bucket and served back from the same origin or with the browser's guessed `Content-Type`.

**What goes wrong:** Uploading a crafted `.svg` or `.html` file containing `<script>` executes JavaScript in the context of your domain when another user views it—stealing session tokens or hijacking accounts.

**Quick check:** Validate magic bytes (not just file extensions), serve user uploads from a separate sandboxed domain with `Content-Disposition: attachment` or `Content-Security-Policy: sandbox`, and cap file sizes.

## 9. Over-broad CORS + credentials

To silence a local CORS error during development, AI tools regularly generate:

```ts
res.setHeader('Access-Control-Allow-Origin', req.headers.origin);
res.setHeader('Access-Control-Allow-Credentials', 'true');
```

**What goes wrong:** Any malicious website a logged-in user visits can make authenticated cross-origin requests to your API and read private responses.

**Quick check:** Maintain a strict, hardcoded allowlist of trusted origins—never echo `Origin` back blindly alongside `Access-Control-Allow-Credentials: true`.

## 10. Verbose error traces & debug routes left in production

Stack traces, SQL error messages, `/api/debug`, and unauthenticated Swagger/GraphQL playgrounds are lifesavers during a weekend build—and a roadmap for attackers on Monday morning.

**What goes wrong:** Error responses leak table names, internal hostnames, and library versions; leftover dev endpoints bypass auth entirely.

**Quick check:** Audit every route in your router/pages directory before deploying, return generic error messages to clients, and log full stack traces strictly server-side.

---

### The 20-minute pre-launch habit

Before you share your launch link, open two browser profiles (User A and User B), open DevTools, and try to break your own app:
1. Can User B read or edit User A's records?
2. Can an unauthenticated `curl` hit any mutating endpoint?
3. What happens if you spam your most expensive endpoint 50 times in 5 seconds?

Fixing those three alone eliminates a huge share of first-week incidents. And if you want a second pair of adversarial eyes on your stack before launch, [request a 48-hour teardown](/#request-audit).
