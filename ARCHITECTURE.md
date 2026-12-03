# FRIDAY System Architecture

## High-Level Flow
1. **React + Vite Frontend (`src/`)**: Renders the Command Center orb, real-time audio waveform, Web Speech API recognition/synthesis, and management dashboards. Authenticates via `Authorization: Bearer` tokens stored strictly in React memory.
2. **FastAPI REST Gateway (`backend/app/api/routes/`)**: Validates all requests with Pydantic, enforces JWT ownership checks, and delegates exclusively to domain services.
3. **Agent Orchestration (`backend/app/services/agent_service.py`)**:
   - Retrieves session context and active `agent_configs` from MongoDB.
   - Calls `IntentService` (Gemini structured JSON schema) to classify intent and extract entities in English or Hinglish.
   - Executes only approved deterministic tools via `ToolRegistry` (`backend/app/mcp/tool_registry.py`), logging every call to `tool_events`.
   - Enforces multi-turn confirmation and PIN authentication for booking, rescheduling, and cancelling appointments.
   - Verifies MongoDB persistence by reading back inserted/updated records before confirming completion.
4. **Shared Deterministic Business Logic & MCP (`backend/app/mcp/server.py`)**: Both REST routes and the Python MCP SDK server invoke `AppointmentService`, `RagService`, `EscalationService`, and `UserRepository`—eliminating duplicated business rules.
5. **MongoDB Atlas (`friday_db`)**: Collections `users`, `appointments`, `conversations`, `calls`, `knowledge_base`, `escalations`, `failures`, `improvements`, `agent_configs`, and `tool_events`, initialized safely with idempotent indexes on startup.
6. **Controlled Evolution Engine (`backend/app/services/improvement_service.py`)**: Groups sanitized failure records, asks Gemini for configuration proposals + regression test cases, validates guardrail invariants deterministically, and requires explicit human approval before activating new config versions. Supports instant rollback to any prior snapshot.
