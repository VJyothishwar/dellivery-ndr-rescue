# Architecture — Dellivery NDR Rescue

## Attestation
I attest that this repository was created after 21 Dec 2026 for India AI Open Round 2, that `README.md` and this `ARCHITECTURE.md` describe the submitted system accurately, and that the live link runs without the user being present. The built-in TMS sandbox is used only when no real TMS credentials are configured; the same client code calls the real TMS sandbox when `TMS_BASE_URL` and `TMS_API_KEY` are provided.

## Components
```
TMS (NDR cases) ──list/get (paginated, rate-limited, retried)──▶ TmsClient (src/tms.js)
                                                                      │
Eval hooks / Ops console ──▶ HTTP router (src/app.js) ──▶ Agent (src/agent.js)
                                  │                         Safety (src/safety.js)
                                  ├─▶ Store (src/store.js) conversations/messages/timeline
                                  └─▶ TMS write-back (idempotent) + timeline event
WhatsApp customer ◀── opening/reply messages (reason + language specific)
```

## Key design decisions
- **Zero dependencies, Node ≥18.** Runs locally (`npm start`), in tests (`npm test`), and as a Vercel serverless function (`api/index.js` + `vercel.json` rewrite for `/api/*`, static console from `public/`).
- **TMS client (`src/tms.js`)**: exponential backoff with jitter on 429/5xx/network errors, `Retry-After` honoured, token-interval rate limiter, `listAllNdrs` pagination, deterministic SHA-256 idempotency keys with in-process dedupe so repeated write-backs do not double-apply.
- **Agent (`src/agent.js`)**: deterministic reason × language templates (en/hinglish/hi/ta), multilingual intent keywords, slot extraction (PIN/day/time/address). Deterministic = eval-reproducible; an LLM can be layered behind the same interface later.
- **Safety (`src/safety.js`)**: every outbound/stored text passes PII masking; refund/discount/compensation promises are blocked and replaced with a support-review message; `STOP` (and equivalents) opts out and suppresses further messages.
- **Store (`src/store.js`)**: in-memory with `/tmp` JSON snapshot so serverless warm instances keep eval conversations; swap for Postgres in production.
- **Ops console (`public/index.html`)**: metrics cards, status/reason/language/search filters, WhatsApp-style conversation view, human takeover toggle (AI pauses), customer simulation, human send, timeline incl. TMS write-backs, extracted slots.

## API
| Route | Purpose |
|---|---|
| `GET /api/health` | Liveness + TMS mode |
| `POST /api/eval/conversations` | **Eval hook:** create conversation, returns opening message |
| `POST /api/eval/conversations/{id}/messages` | **Eval hook:** customer message → agent reply + write-back |
| `GET /api/conversations?status&reason&language&search` | Ops list + metrics |
| `GET /api/conversations/{id}` | Conversation detail |
| `POST /api/conversations/{id}/takeover` | Human takeover on/off |
| `POST /api/conversations/{id}/agent-message` | Human agent send (safety-filtered) |
| `GET /api/tms/ndrs?page&page_size` | Paginated TMS NDR list |
| `POST /api/tms/sync` | Pull all NDR pages, create conversations |
| `GET /api/metrics` | Resolution metrics |

## Configuration
`TMS_BASE_URL`, `TMS_API_KEY`, `TMS_TIMEOUT_MS`, `TMS_MAX_RETRIES`, `TMS_RATE_LIMIT_PER_SEC`, `PORT` — see `.env.example`.
