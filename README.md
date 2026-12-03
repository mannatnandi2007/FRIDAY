# FRIDAY — AI Voice Assistant Platform

FRIDAY is a full-stack conversational AI voice assistant and operations command center inspired by Tony Stark's FRIDAY. It is organized as a clean monorepo with separated `frontend/` (React + Vite + TypeScript) and `backend/` (Python + FastAPI + MongoDB Atlas + Google Gemini + MCP) applications.

## Architecture Overview

- **Frontend (`frontend/`)**: React 19 + Vite + TypeScript + Tailwind CSS + Motion. Features a cinematic landing experience (`/`), authentication (`/login`, `/signup`), and protected workspace routes (`/app/*`) for Command Center, Appointments, Conversation History, Intelligence Analytics, Evolution Lab, Knowledge Base, and Settings.
- **Backend (`backend/`)**: FastAPI + PyMongo + Google Gen AI SDK (`google-genai`) + Python MCP SDK. Handles JWT authentication, atomic appointment workflows, multi-turn Gemini orchestration, RAG knowledge retrieval, human escalation, real telemetry analytics, and human-approved Evolution Lab proposals.

## Folder Structure

```text
FRIDAY/
├── frontend/
│   ├── src/
│   │   ├── components/         # AppShell, FridayOrb, cinematic assets, dialogs, StateViews
│   │   ├── hooks/              # History API router
│   │   ├── pages/              # Landing, Login, Signup, CommandCenter, Appointments, History, Intelligence, EvolutionLab, KnowledgeBase, Settings
│   │   ├── services/api/       # Centralized typed REST API clients
│   │   └── types/              # TypeScript domain contracts
│   ├── index.html
│   ├── package.json
│   ├── package-lock.json
│   ├── tsconfig.json
│   ├── vite.config.ts
│   └── .env.example
├── backend/
│   ├── app/
│   │   ├── api/routes/         # REST & WebSocket endpoints
│   │   ├── core/               # Security, scrypt hashing, JWT, logging, exceptions
│   │   ├── mcp/                # ToolRegistry & Python MCP SDK server
│   │   ├── middleware/         # Error handler & request logger
│   │   ├── models/             # Pydantic schemas
│   │   ├── repositories/       # MongoDB data access layer
│   │   ├── services/           # Business logic & Gemini orchestration
│   │   ├── tools/              # Deterministic tool wrappers
│   │   ├── config.py
│   │   ├── database.py
│   │   └── main.py
│   ├── tests/                  # Automated Pytest suite
│   ├── .venv/                  # Python virtual environment
│   ├── requirements.txt
│   ├── .env.example
│   └── README.md
├── API_DOCS.md
├── ARCHITECTURE.md
├── DEMO_SCRIPT.md
├── DEVELOPMENT_STATUS.md
├── .gitignore
└── README.md
```

## Prerequisites

- **Node.js** 20+ and **npm**
- **Python** 3.11+
- **MongoDB Atlas** URI (or local MongoDB) and **Google Gemini API Key**

## Environment Setup

### Backend (`backend/.env`)
Copy `backend/.env.example` to `backend/.env` and configure:
- `GEMINI_API_KEY` — Google Gemini API key
- `MONGODB_URI` — MongoDB connection string
- `DATABASE_NAME=friday_db`
- `JWT_SECRET` — strong random secret for JWT signing
- `FRONTEND_ORIGIN=http://localhost:3000`
- `BACKEND_PORT=8000`
- `APP_ENV=development`

### Frontend (`frontend/.env`)
Copy `frontend/.env.example` to `frontend/.env`:
- `VITE_API_BASE_URL=http://localhost:8000`

## Running Both Servers

### 1. Backend Terminal (Windows PowerShell)
```powershell
cd backend
.\.venv\Scripts\Activate.ps1
python -m uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

*(macOS/Linux: `source .venv/bin/activate && python -m uvicorn app.main:app --reload --host 127.0.0.1 --port 8000`)*

### 2. Frontend Terminal
```powershell
cd frontend
npm install
npm run dev
```

### Local URLs
- **Frontend**: `http://localhost:3000`
- **Backend API**: `http://localhost:8000`
- **Swagger / API Docs**: `http://localhost:8000/docs` (see also [API_DOCS.md](./API_DOCS.md))

## Testing & Verification

### Backend Tests
```powershell
cd backend
.\.venv\Scripts\Activate.ps1
python -m pytest -v
```

### Frontend Typecheck & Production Build
```powershell
cd frontend
npm run lint
npm run build
```
