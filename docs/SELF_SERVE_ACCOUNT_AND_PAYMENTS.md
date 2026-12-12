# Self-serve account and payment surfaces

This note records what the public site actually sells and what it deliberately
does not collect. It is written against the code in `server.js`, `auth.js`,
`console/index.html`, and `console/card-return/index.html`.

## Surfaces

| Surface | Route | What it does |
| --- | --- | --- |
| Free sandbox | `/get-started/signup` | Relays a sandbox sign-up to the gateway. Returns a working key; no card. |
| Console | `/console` | Creates a Lightning invoice, verifies settlement, and returns the managed key once. Also offers a hosted Paystack card checkout. |
| Card return | `/console/card-return` | Exchanges the one-time claim token for a managed key after Paystack confirms the transaction. |
| Payfast return | `/console/payfast-return` | Exchanges the one-time claim token for a managed key after Payfast confirms the transaction. |
| Account | `/account` | Optional Google/Microsoft OIDC sign-in, plus API-key check and rotation for any managed tenant. |

The console and card return page are no-account surfaces. An invoice ID or a
one-time card claim token is the bearer credential for that purchase. The
account page is an optional convenience, not a gate on buying a gateway.

## Pricing

The managed base fee ($200/mo + usage) and the subscription ladder are
separate. The gateway quotes the ladder in sats (`starter` 0, `indie` 37,700,
`business` 128,000, `enterprise` 1,000,000) and sets the invoice amount. USD is
the cost basis; sats are the settlement unit. The site does not convert, invent
a rate, or accept an amount from the browser. The declared BTC/USD reference and
volatility policy live with the business unit economics.

## Payment trust boundaries

### Lightning

1. The browser posts `{ plan, email }` to `/api/onboarding/subscribe`.
2. The site relays the request to the gateway. The gateway owns the price and
   creates the invoice.
3. The browser pays the invoice.
4. The browser posts the invoice ID to `/api/onboarding/verify`.
5. The gateway verifies settlement and returns the key once.

The site never holds the payment, never stores the key, and never accepts an
amount from the browser.

### Hosted card

1. The browser posts `{ tier, email }` to `/api/onboarding/card` and generates a
   random browser-local tenant id (`web-…`) that is kept in `sessionStorage`.
2. The site relays to the gateway's `/api/v1/billing/paystack/checkout`,
   including the validated public return URL
   (`SITE_BASE_URL` + `/console/card-return/`).
3. The gateway creates a one-time claim token, stores only its SHA-256 hash,
   and asks Paystack for a hosted checkout URL. The gateway returns the URL and
   the claim token; the site stores the token in `sessionStorage`.
4. The browser leaves the site for Paystack. No card number, expiry, or CVC is
   ever rendered on a Conxian page.
5. Paystack redirects back to `/console/card-return?reference=…`.
6. The return page posts the reference and claim token to
   `/api/onboarding/card/claim`.
7. The gateway independently calls Paystack's `transaction/verify/{reference}`,
   checks the tenant metadata and plan/amount, consumes the claim, mints a
   managed key, and returns it once.
8. The Paystack webhook may also mint a server-to-server key if the browser
   never returns. The gateway will not let that webhook supersede an active key
   already minted by the claim, so whichever path finishes first wins.

The claim token is single-use, expires after 30 minutes, and is stored only as a
hash. A copied callback URL without the token cannot claim the key.

### Hosted Payfast

1. The browser posts `{ tier, email }` to `/api/onboarding/payfast` and reuses the
   browser-local tenant id.
2. The site relays to the gateway's `/api/v1/billing/payfast/checkout` with the
   validated return URL (`SITE_BASE_URL` + `/console/payfast-return/`).
3. The gateway stores a one-time claim and returns a signed Payfast form
   (`actionUrl`, ordered `fields`), the payment id, and the claim token. The site
   rejects any action URL that is not HTTPS on `payfast.co.za`.
4. The browser posts the signed form to Payfast. No card details are rendered on
   a Conxian page.
5. Payfast posts the ITN to the gateway and redirects the browser to
   `/console/payfast-return?m_payment_id=…`.
6. The return page posts the payment id and claim token to
   `/api/onboarding/payfast/claim`. The gateway checks that the ITN marked the
   claim paid, consumes it once, and mints the managed key.
7. If the browser never returns, the paid claim remains available for the claim
   window (24 hours) but no key is minted server-side; the customer must return
   with the same browser session or start a new checkout.

## Configuration

The account page stays dark until a complete provider pair exists. Empty
provider values are not an error; they mean "show no sign-in buttons".

| Variable | Purpose |
| --- | --- |
| `SITE_BASE_URL` | Public origin used for OAuth redirect URIs and the card return URL. Must match the provider registrations. |
| `SESSION_SECRET` | At least 32 characters. Signs the HTTP-only, SameSite=Lax session cookie. |
| `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` | Google OIDC pair. Redirect URI: `${SITE_BASE_URL}/auth/google/callback`. |
| `MICROSOFT_CLIENT_ID` / `MICROSOFT_CLIENT_SECRET` | Microsoft OIDC pair. Redirect URI: `${SITE_BASE_URL}/auth/microsoft/callback`. |
| `MICROSOFT_OIDC_ISSUER` | Optional; defaults to the multi-tenant `common` issuer. |
| `PAYSTACK_ALLOWED_CALLBACK_ORIGINS` | Gateway-side allowlist for the card return origin. Defaults to `https://www.conxian-labs.com`. |
| `PAYFAST_MERCHANT_ID` / `PAYFAST_MERCHANT_KEY` | Gateway-side Payfast merchant credentials. |
| `PAYFAST_PASSPHRASE` | Optional Payfast signature salt; set it in production. |
| `PAYFAST_AMOUNT_MINOR` | Gateway-side Payfast price in cents (ZAR). |
| `PAYFAST_CHECKOUT_ENABLED` | Gateway-side flag; `1`/`true` enables the Payfast rail. |
| `PAYFAST_SANDBOX` | Gateway-side flag; defaults to `true`. Set `false` for live. |

`auth.js` is server-side code and is denied by the static-asset allowlist. It
is never served as a public file.

## Not implemented yet

- Key rotation is live on `/account`: the managed key itself is the credential,
  and the site relays to the gateway's `GET /api/v1/agent/account` and
  `POST /api/v1/agent/keys/rotate`. Rotation retires the old key immediately.
- Upgrade, downgrade, and billing cancellation still need a customer-to-provider
  binding (Paystack subscription code/email token). The console does not render
  fake controls for them.
- Card and Payfast payments are available only when the gateway has the
  matching provider credentials and price (`PAYSTACK_SECRET_KEY` plus
  `PAYSTACK_PLAN_CODE`/`PAYSTACK_AMOUNT_MINOR`, or `PAYFAST_MERCHANT_ID`/
  `PAYFAST_MERCHANT_KEY` plus `PAYFAST_AMOUNT_MINOR`), the rail is enabled, and
  a durable `MOR_WEBHOOK_DATABASE_URL` exists. The gateway fails closed (503)
  rather than taking a payment it cannot deliver a key for.
