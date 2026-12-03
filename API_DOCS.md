# FRIDAY REST API Documentation

All protected routes require `Authorization: Bearer <token>` obtained from `/api/auth/register` or `/api/auth/login`.

## Health
- `GET /api/health` — Returns backend, MongoDB connectivity, Gemini configuration, and voice provider status.

## Authentication & Preferences
- `POST /api/auth/register` — Register user with hashed password (`scrypt`), hashed security PIN (`scrypt`), and preferred language.
- `POST /api/auth/login` — Authenticate and issue JWT Bearer token.
- `GET /api/auth/me` — Return current authenticated user profile.
- `PATCH /api/auth/preferences` — Update language, Hinglish mode, voice profile, speaking rate, personality, and theme.

## Agent Chat & Conversation History
- `POST /api/chat` — Send message/transcript; returns `{ response, intent, action_required, action_status, data, confirmation_required, session_id }`.
- `GET /api/chat/history` — List user's persisted conversation sessions.
- `GET /api/chat/{session_id}` — Fetch single session transcript.

## Voice Interface
- `POST /api/voice/transcribe` — Validate and normalize speech transcript payload.
- `POST /api/voice/speak` — Prepare TTS output metadata for Web Speech Synthesis (extensible to Gemini Live).
- `WS /ws/voice` — Bidirectional voice/text command WebSocket supporting `?token=<jwt>` or initial `{"type": "auth", "token": "<jwt>"}` frame and streaming `orb.state` / `transcript.delta` / `error` events.

## Appointments (Workflows A, B, C)
- `GET /api/appointments/availability?appointment_date=YYYY-MM-DD&start_time=HH:MM` — Check available slots.
- `GET /api/appointments` — List authenticated user's appointments.
- `POST /api/appointments` — Create appointment atomically with duplicate-slot prevention and DB read-back verification.
- `GET /api/appointments/{appointment_id}` — Fetch appointment (ownership enforced).
- `PATCH /api/appointments/{appointment_id}` — Reschedule appointment with ownership, slot availability, and optional PIN verification.
- `POST /api/appointments/{appointment_id}/cancel` — Cancel appointment with ownership and optional PIN verification.

## Knowledge Base (RAG)
- `GET /api/knowledge?q=...&category=...` — List or search knowledge documents via MongoDB `$text` and keyword fallback.
- `POST /api/knowledge` — Create knowledge document.
- `PATCH /api/knowledge/{document_id}` — Update knowledge document.
- `DELETE /api/knowledge/{document_id}` — Delete knowledge document.

## Analytics & Escalations
- `GET /api/analytics/overview` — Real MongoDB aggregations (conversations, tasks, latencies, P95 when >=5 samples, tokens, cost, bookings).
- `GET /api/analytics/calls` — Recorded call telemetry rows.
- `GET /api/escalations` — List user's human escalations.
- `POST /api/escalations` — Create escalation and sanitized failure log.
- `POST /api/escalations/{escalation_id}/review` — Mark escalation reviewed.

## Evolution Engine
- `GET /api/evolution/failures` — List sanitized failure records.
- `GET /api/evolution/proposals` — List improvement proposals.
- `POST /api/evolution/analyze` — Analyze failure clusters via Gemini, run regression validation, and queue proposal (`pending`).
- `POST /api/evolution/proposals/{proposal_id}/approve` — Human approval activating new config version.
- `POST /api/evolution/proposals/{proposal_id}/reject` — Human rejection with note.
- `GET /api/evolution/versions` — List configuration version snapshots.
- `POST /api/evolution/rollback` — Roll back active configuration to a prior version.
