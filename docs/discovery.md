# M1 Discovery — Dellivery NDR Rescue

## Problem
Failed first delivery attempts (NDR: non-delivery report) cause returns, re-attempt cost and unhappy customers. The failure reason is usually fixable in one short conversation: incomplete/wrong address, customer unavailable, phone unreachable, COD payment confusion, gate/security entry, or a reschedule request.

## Users
- **Customer** receiving a WhatsApp message in their own language (English, Hinglish, Hindi, Tamil).
- **Ops agent** monitoring conversations, taking over when needed.
- **TMS (Transport Management System)** as source of NDR cases and sink for outcomes.

## Discovery questions and answers assumed for the sandbox build
1. What triggers a conversation? An NDR case from the TMS with AWB, failure reason, customer name/phone and preferred language.
2. What must the agent collect? Corrected address + landmark + PIN, or preferred re-delivery day/time, or gate instructions, or confirmation/decline.
3. What must it never do? Promise refunds/discounts/compensation, expose full phone/PII, or keep messaging after STOP.
4. When does a human step in? Payment disputes, opt-outs handled automatically, any conversation an ops agent takes over from the console.
5. How is success measured? Resolution rate (rescheduled / total), awaiting count, takeover count, opt-outs, breakdown by reason/language/status.

## Scope built
- M2 TMS integration with retries/backoff, rate limiting, pagination, idempotent write-back; deterministic sandbox when no TMS credentials are configured, real HTTP when `TMS_BASE_URL`/`TMS_API_KEY` are set.
- M3 Reason-specific conversation agent in English, Hinglish, Hindi, Tamil with intent detection and slot extraction (PIN, day, time, address note).
- M4 Every state change writes back to TMS with a deterministic idempotency key and is recorded on the conversation timeline.
- M5 Ops console: metrics, filters (status/reason/language/search), conversation view, human takeover, simulate customer, send as agent, timeline, extracted slots.
- M6 Safety: PII masking (phone/email/ID/card), forbidden-promise filter, STOP opt-out suppression.

## Eval contract
- `POST /api/eval/conversations` creates a conversation (accepts `ndr_id`/`awb`, `failure_reason`/`reason`, `language`, `customer{name,phone,language}`) and returns the opening WhatsApp message.
- `POST /api/eval/conversations/{id}/messages` accepts `{message}` and returns the agent reply, intent, status, next action, extracted slots, timeline and TMS write-back record.

## Risks / next steps with real TMS + WhatsApp BSP
- Map real TMS field names and auth; verify webhook signature for inbound WhatsApp.
- Persist conversations in a database (current store is in-memory + /tmp snapshot for demo/serverless).
- Add template-message approval, delivery receipts, and SLA timers per NDR age.
