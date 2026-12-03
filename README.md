# FRIDAY — Personal AI Voice Companion

FRIDAY is a full-stack conversational AI voice assistant and personal companion organized as a monorepo with separated `frontend/` (React + Vite + TypeScript) and `backend/` (Python + FastAPI + MongoDB + Google Gemini + MCP) applications.

---

## Key Capabilities

- **Cinematic Awakening & Particle Wave**: Minimalist `SCROLL TO START` landing experience with light/dark mode toggle, synchronized heartbeat audio (`heart-beat-speeds-up.mp3` + `spatial-single-heart-beat.mp3`), live Web Audio spectrum particle wave, and automatic female voice greeting.
- **Personal Dashboard & Daily Briefing**: Time-aware greeting, **Your Day with FRIDAY** grounded daily summary (`Generate Daily Summary` button, text, or voice command) with Replay and Stop Speaking controls, Quick Actions, Upcoming Appointments, and Recent Conversations.
- **Indian English (`en-IN`) Voice & Foreground Wake Word**: Prioritizes female `en-IN` SpeechSynthesis voices with speaking-rate & voice preview controls, plus opt-in foreground `"Hey FRIDAY"` wake-phrase listening (pauses when tab is hidden or while FRIDAY is speaking).
- **Knowledge Base (RAG) & Deterministic Workflows**: Add/search/edit/delete documents in **Knowledge Base** (`/app/knowledge`), and book, reschedule, or cancel appointments with confirmation and PIN verification.
- **Role-Based Access Control (RBAC)**:
  - **Normal Users (`user`)**: Dashboard, New Chat, Conversations, Appointments, Knowledge Base, and Settings.
  - **Administrators (`admin` via `ADMIN_EMAILS`)**: Additional access to **Intelligence** (`/app/intelligence`) and **Evolution Lab** (`/app/evolution`), enforced on both frontend routes and backend APIs (`403 Forbidden` for non-admin accounts).

---

## Folder Structure

```text
FRIDAY/
├── frontend/
│   ├── src/
│   │   ├── assets/audio/       # Heartbeat MP3 sound effects
│   │   ├── components/         # AppShell (collapsible sidebar), DailyBriefing, ParticleWave, VoiceGreeting, WakeWord/Mic status, motion variants
│   │   ├── hooks/              # History router & foreground wake-word controller
│   │   ├── pages/              # Landing, Login, Signup, CommandCenter (Dashboard/New Chat), Appointments, History, KnowledgeBase, Settings, Admin pages
│   │   ├── services/api/       # Typed REST API clients
│   │   └── utils/              # Heartbeat audio analyzer & en-IN voice selection
│   ├── package.json
│   ├── vite.config.ts
│   └── .env.example
├── backend/
│   ├── app/
│   │   ├── api/routes/         # Auth, Chat, Voice/WS, Appointments, Conversations, Knowledge, Analytics (admin), Evolution (admin), Health
│   │   ├── core/               # Security, scrypt hashing, JWT, RBAC (require_admin), logging, exceptions
│   │   ├── mcp/                # ToolRegistry & Python MCP SDK server
│   │   ├── models/             # Pydantic schemas
│   │   ├── repositories/       # MongoDB data access layer
│   │   ├── services/           # Agent orchestration, Gemini (gemini-3.5-flash-lite), RAG, Appointments, Escalation, Analytics, Evolution
│   │   ├── config.py
│   │   └── main.py
│   ├── tests/                  # Automated Pytest suite
│   ├── requirements.txt
│   └── .env.example
├── API_DOCS.md
├── ARCHITECTURE.md
└── README.md
```

---

## Prerequisites

- **Node.js** 20+ and **npm**
- **Python** 3.11+
- **MongoDB Atlas** connection string (or local MongoDB instance)
- **Google Gemini API Key** (from Google AI Studio)
- Modern Chromium/Edge/Chrome browser (recommended for Web Speech API `en-IN` voices and foreground `"Hey FRIDAY"` wake-phrase listening)

---

## Step-by-Step Setup Guide

### Step 1: Clone the Repository
```powershell
git clone <your-repo-url>
cd FRIDAY
```

### Step 2: Set Up the Backend (`backend/`)

1. **Create and activate a Python virtual environment**

   **Windows (PowerShell):**
   ```powershell
   cd backend
   python -m venv .venv
   .\.venv\Scripts\Activate.ps1
   ```

   **macOS / Linux:**
   ```bash
   cd backend
   python3 -m venv .venv
   source .venv/bin/activate
   ```

2. **Install Python dependencies**
   ```powershell
   pip install -r requirements.txt
   ```

3. **Create `backend/.env` from `backend/.env.example`**
   ```powershell
   Copy-Item .env.example .env
   ```
   *(macOS/Linux: `cp .env.example .env`)*

4. **Generate a strong `JWT_SECRET`**
   ```powershell
   python -c "import secrets; print(secrets.token_urlsafe(48))"
   ```

5. **Edit `backend/.env`** with your values:
   ```env
   GEMINI_API_KEY=your_google_gemini_api_key
   GEMINI_MODEL=gemini-3.5-flash-lite
   MONGODB_URI=your_mongodb_connection_string
   DATABASE_NAME=friday_db
   JWT_SECRET=paste_generated_secret_here
   FRONTEND_ORIGIN=http://localhost:3000
   BACKEND_PORT=8000
   APP_ENV=development
   ADMIN_EMAILS=you@example.com
   ```
   - `ADMIN_EMAILS` is an optional comma-separated list of emails granted `admin` role on the server (unlocking **Intelligence** and **Evolution Lab**).

### Step 3: Set Up the Frontend (`frontend/`)

1. **Open a new terminal in `frontend/` and install dependencies**
   ```powershell
   cd frontend
   npm install
   ```

2. **Create `frontend/.env` from `frontend/.env.example`**
   ```powershell
   Copy-Item .env.example .env
   ```
   *(macOS/Linux: `cp .env.example .env`)*

   Default contents:
   ```env
   VITE_API_BASE_URL=http://localhost:8000
   ```

### Step 4: Run Both Servers

1. **Terminal 1 — Start Backend (`http://localhost:8000`)**
   ```powershell
   cd backend
   .\.venv\Scripts\Activate.ps1
   python -m uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
   ```

2. **Terminal 2 — Start Frontend (`http://localhost:3000`)**
   ```powershell
   cd frontend
   npm run dev
   ```

3. **Open the app**
   - Frontend: `http://localhost:3000`
   - Backend Health: `http://localhost:8000/api/health`
   - Swagger API Docs: `http://localhost:8000/docs` (see also [API_DOCS.md](./API_DOCS.md))

### Step 5: First-Run Walkthrough

1. Visit `http://localhost:3000/` and scroll down (or click `SCROLL TO START`) to trigger the heartbeat particle-wave awakening and voice greeting.
2. Create an account at `/signup` (or sign in at `/login`) to experience the personalized first-time introduction or randomized sign-in greeting.
3. On the **Dashboard**:
   - Click **Generate Daily Summary** (or type/say `"Give me my daily summary"`).
   - Use **Quick Actions**, **Tap to Speak**, or the **Ask FRIDAY** chat input.
4. Visit **Knowledge Base** (`/app/knowledge`) to ingest documents/notes for FRIDAY's RAG answers.
5. Visit **Settings** (`/app/settings`) to preview/select an Indian English (`en-IN`) voice, adjust speaking speed, or opt in to foreground `"Hey FRIDAY"` wake-word listening and test your microphone.

---

## Testing & Build Verification

### Backend Tests
```powershell
cd backend
.\.venv\Scripts\Activate.ps1
python -m pytest -v tests
```

### Frontend Typecheck & Production Build
```powershell
cd frontend
npm run lint
npm run build
```
