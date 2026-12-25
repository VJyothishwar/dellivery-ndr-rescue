# Dellivery NDR Rescue

Save failed deliveries on WhatsApp — India AI Open Round 2 (Forward Deployed Engineer · Build).

When a delivery fails (NDR), this system opens a WhatsApp conversation (catch-all) the customer **in their language** (English / Hinglish / Hindi / Tamil), specific to the **failure reason** (incomplete address, wrong address, customer unavailable, phone unreachable, COD refusal, gate/security, reschedule, refused), collects the fix (corrected address/PIN or preferred day/time or gate instructions), writes the outcome back to the **TMS** idempotently, and gives ops a console with filters, conversation view, human takeover and metrics. Safety is built in: PII masking, no refund/discount promises, STOP opt-out.

## Attestation
This public repository was created after 21 Dec 2026 for India AI Open Round 2. This README and `ARCHITECTURE.md` describe the submitted system. The live link works (catch-all)out the user present. When no TMS credentials are configured, a deterministic built-in TMS sandbox serves demo NDR cases; set `TMS_BASE_URL`/`TMS_API_KEY` to run against the real TMS sandbox with the same code path.

## Mandatory coverage
- **M1** `docs/discovery.md`
- **M2** TMS integration: retries + exponential backoff + jitter, rate limiting, pagination, idempotent write-back (`src/tms.js`)
- **M3** Conversation agent per NDR reason in English/Hinglish/Hindi/Tamil (`src/agent.js`)
- **M4** TMS write-back + per-conversation timeline on every state change
- **M5** Ops console: metrics, filters, conversation view, human takeover (`public/index.html`)
- **M6** Safety: PII masking, forbidden-promise filter, STOP opt-out (`src/safety.js`)

## Eval test hooks
```bash
# Create a conversation (opening WhatsApp message returned)
curl -X POST $LIVE/api/eval/conversations -H 'content-type: application/json' \
  -d '{"ndr_id":"NDR-1001"}'
# Or fully specified:
curl -X POST $LIVE/api/eval/conversations -H 'content-type: application/json' \
  -d '{"awb":"DLV9001","failure_reason":"customer_unavailable","language":"ta","customer":{"name":"Kavitha","phone":"+919876543210"}}'

# Customer replies -> agent reply, intent, slots, TMS write-back
curl -X POST $LIVE/api/eval/conversations/<id>/messages -H 'content-type: application/json' \
  -d '{"message":"Tomorrow 11 am"}'
```

## Run locally
```bash
npm start        # http://localhost:3000  (ops console + API)
npm test         # unit + endpoint tests
```
No dependencies to install (Node ≥ 18).

## Deploy
Vercel-ready: static console from `public/`, API as serverless function `api/[...path].js` (catch-all) `API` `. `. Also runs on any Node host via `npm start`.

## Configuration
See `.env.example`: `TMS_BASE_URL`, `TMS_API_KEY`, `TMS_TIMEOUT_MS`, `TMS_MAX_RETRIES`, `TMS_RATE_LIMIT_PER_SEC`, `PORT`.
