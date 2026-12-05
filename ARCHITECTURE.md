# FRIDAY System Architecture

## System Architecture Diagram

```mermaid
flowchart TD
    subgraph Client["Frontend — React 19 + Vite + TypeScript"]
        UI["Landing Awakening & Personal Dashboard"]
        VoiceUI["ParticleWave + Web Speech STT / en-IN TTS"]
        Pages["New Chat · Conversations · Appointments · Knowledge Base · Settings"]
        AdminUI["Admin Views: Intelligence & Evolution Lab"]
        APIClient["Typed REST & WebSocket Client"]

        UI --> VoiceUI
        UI --> Pages
        UI --> AdminUI
        VoiceUI --> APIClient
        Pages --> APIClient
        AdminUI --> APIClient
    end

    subgraph Gateway["Backend — FastAPI Gateway (backend/app/api/routes)"]
        Auth["JWT Auth & RBAC (user / admin)"]
        Routes["Chat · Voice/WS · Appointments · Conversations · Knowledge · Health"]
        AdminRoutes["Admin Routes: Analytics & Evolution (require_admin)"]

        APIClient -->|"Bearer JWT"| Auth
        Auth --> Routes
        Auth -->|"role == admin"| AdminRoutes
    end

    subgraph Core["Orchestration, AI & Tools (backend/app/services & mcp)"]
        Agent["AgentService (Multi-Turn State & PIN Confirmation)"]
        Intent["IntentService (Structured JSON Schema)"]
        Gemini["GeminiService (gemini-3.5-flash-lite)"]
        Tools["ToolRegistry & Python MCP Server"]
        Biz["AppointmentService · RagService · EscalationService"]
        Evo["AnalyticsService & ImprovementService (Evolution Lab)"]

        Routes --> Agent
        Agent --> Intent
        Intent --> Gemini
        Agent --> Gemini
        Agent --> Tools
        Tools --> Biz
        AdminRoutes --> Evo
        Evo --> Gemini
    end

    subgraph Data["MongoDB Atlas (friday_db)"]
        DB[("users · appointments · conversations · calls\nknowledge_base · escalations · failures\nimprovements · agent_configs · tool_events")]
    end

    Biz --> DB
    Agent --> DB
    Evo --> DB
```

## Request & Verification Flow

```mermaid
sequenceDiagram
    participant U as User (Voice / Text)
    participant FE as React Frontend
    participant API as FastAPI + JWT/RBAC
    participant AG as AgentService
    participant GM as Gemini (gemini-3.5-flash-lite)
    participant DB as MongoDB Atlas

    U->>FE: Speaks or types command
    FE->>API: POST /api/chat (Bearer JWT)
    API->>AG: Load session & active agent_configs
    AG->>GM: Classify intent & extract entities (JSON schema)
    GM-->>AG: IntentClassification
    AG->>DB: Execute deterministic tool / RAG lookup
    alt Mutation (Book / Reschedule / Cancel)
        AG-->>FE: Request explicit confirmation + PIN
        U->>FE: Confirms with PIN
        FE->>API: POST /api/chat (confirm_action + PIN)
        API->>AG: Verify PIN & persist record
        AG->>DB: Insert/Update & read-back verification
    end
    AG->>GM: Generate grounded reply from verified result
    GM-->>AG: Natural English / Hinglish reply
    AG-->>FE: Verified response
    FE-->>U: Speak aloud (en-IN) & animate ParticleWave
```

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
