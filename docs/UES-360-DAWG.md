# DAWG Clothing — UES-360 engineering report

Starting commit: `d221f93` (`main`). Work branch: `claude/laughing-carson-hv08ds`.
Date: 2026-12-21. Every claim here was produced by a command run in this session; nothing was measured on a physical phone.

## What was actually found
- **Commerce status:** there is no checkout, payment provider, payments table or stock reservation. The checkout button only shows a "not yet enabled" notice. RLS gives customers read-only access to orders, and customers cannot grant themselves staff roles (checked in the migrations; the live database is not reachable from this session).
- **Supabase:** project `lypynfozdnlmaaxmvrev` is not visible to this session, so database findings are INFERRED from `supabase/migrations/`.
- **Branches:**
  - `feature/dawg-clothing-commerce` and `release/signature-collections-production` are superseded by `main`.
  - `claude/zealous-cerf-enqttv` packages the store as iOS and Android apps. It is unmerged and was not touched.

## Fixed in this change (status: VERIFIED by tests below)
| ID | Sev | Problem (evidence at d221f93) | Fix |
|---|---|---|---|
| D-03 | P1 | Corrupt `dawg-cart` in localStorage blanked the whole store (`App.tsx:42`, `JSON.parse("null")`, then `cart.reduce` throws). | `src/lib/cart.ts` validates the stored bag, and saving tolerates a full or unavailable storage. A new `ErrorBoundary` shows a recovery screen instead of a blank page. |
| D-01 | P1 | Three catalogue loads raced (`:142/:145/:147`). If the public load finished last, it put `stock_on_hand: 0` in the admin editor, and saving wrote 0 over real stock (`:241`, `:273`). | Only the newest load can update state; the redundant load was removed. Variants record whether their stock figure is real, and a product save is refused if it is not. |
| D-02 | P1 | The bag showed prices copied into localStorage and never refreshed. | After a successful catalogue load, bag lines are re-priced from live data and withdrawn items are removed, with a notice. A failed load never empties the bag. |
| D-05 | P1 | When the API failed, the store showed "The first drop is on its way." | The store now shows a "couldn't load the collection" message with **Try again**. Database reads time out after 15 s (`src/lib/net.ts`); uploads are exempt. |
| D-09 | P2 | Staff with more than one role were locked out (`.maybeSingle()`). | Changed to `.limit(1)`. |
| D-15 | P2 | Dialogs had no Escape key or focus handling, and the menu had no `aria-expanded`. | Escape closes, focus moves into the dialog and comes back on close, and the menu has `aria-expanded`/`aria-controls`. *Focus is not yet trapped inside the dialog (PARTIAL).* |
| D-11 | P2 | Images decoded on the main thread and the cart thumbnails loaded eagerly. | Added `decoding="async"`, `loading="lazy"` below the fold, and `fetchPriority="high"` on the product image. Width/height to prevent layout shift is still PROPOSED (needs real image dimensions). |
| D-13 | P2 | Fonts loaded twice, through a render-blocking CSS `@import` plus Space Grotesk, which nothing uses. | One `<link>` for the two families the CSS uses (DM Sans and Manrope). The typography is unchanged. |
| D-08 | P2 | No security headers. | `public/_headers`: nosniff, referrer and permissions policies, frame blocking, HSTS, CSP in **report-only** mode, and long caching for hashed assets. |
| D-20 | P2 | There were no tests and no lockfile, and CI ran `npm install`. | Vitest unit tests, a committed `package-lock.json`, and CI now runs `npm ci` and `npm test`. |

## Evidence
- `npm run typecheck`: pass. `npm test`: 2 files, 11/11 pass. `npm run build`: pass. The JS bundle went from 85.4 KB to 86.6 KB gzipped (+1.2 KB), and `dist/_headers` is emitted.
- Browser checks in `tests/e2e/storefront.cjs` (Chromium, Supabase REST mocked), run against both builds:

| Check | d221f93 | this change |
|---|---|---|
| Renders with stored bag `null` / `{"x":1}` / `[{"product":null}]` | FAIL ×3 (page error) | PASS ×3 |
| API outage shows an error, not "first drop" | FAIL | PASS |
| "Try again" recovers | FAIL | PASS |
| Stale stored price replaced (R1 798,00 for 2) | FAIL (showed R2,00) | PASS |
| Dialog focus moves inside / Escape closes | FAIL / FAIL | PASS / PASS |
| Menu `aria-expanded` | FAIL | PASS |

Note: supabase-js retries GET requests that return 503 or 520 three times, which takes about 7 s, before the error state appears.

## Still open (PROPOSED, or BLOCKED by access or approval)
- **Needs a DB migration (approval):**
  - D-06: active discount codes are readable by anonymous users.
  - D-07: anonymous users can list objects in the public buckets, including unreleased product images.
  - D-10: product and variant saves are not one atomic transaction.
- **Needs live Auth testing:** D-04, password-reset completion. No `PASSWORD_RECOVERY` handler or `updateUser` call exists.
- **Before any live commerce (P0 when built):** server-side checkout with price recomputation, a payment provider sandbox, signed and idempotent webhooks, and stock reservation.
- **Needs refactoring or design sign-off:**
  - Admin code split out of the shopper bundle.
  - Path-based routes for SEO.
  - Type smaller than 10 px, and muted-grey contrast below 4.5:1.
  - Switching the CSP to enforcing after reports have been reviewed.
- **Which deployment is live is unknown:** Cloudflare Pages (as `docs/CLOUDFLARE-PAGES.md` describes) or Workers static assets (as `wrangler.jsonc` configures). This needs confirming.

## Rollback
Revert this branch's commit. There is no data migration, and stored bags stay compatible (same `dawg-cart` key and shape).

## Second pass (2026-12-21)

- **D-04 password reset (done):** the emailed link now opens "Choose a new password", which saves with `updateUser`. Reset and sign-up links redirect to the site root (`/`), because Supabase appends its own `#access_token=…` fragment and a `/#/account` redirect broke it. Browser check `tests/e2e/storefront.cjs` §6: FAIL before, PASS after (12/12). **Needs:** the site's root URL in Supabase Auth → URL configuration → Redirect URLs (usually already the Site URL); this could not be checked because the DAWG project is not reachable from this session.
- **D-06 / D-07 (written, NOT applied):** `supabase/migrations/20261221120000_close_discount_and_media_listing.sql` makes discount codes staff-only and stops anonymous listing of the three public media buckets (public image URLs keep working). Verified on a local replay of all 11 migrations (PostgreSQL 16, platform stubs from Learnora's CI) with `supabase/tests/close_listing.sql`: fails before (`anon read 1 discount codes`), passes after. It must be applied through the DAWG project's own migration process.
- **Checkout / payments:** still not implemented. It needs database access to the DAWG project and payment-provider credentials; the store keeps its honest "Checkout is not yet enabled" state.
