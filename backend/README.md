# FRIDAY Backend (FastAPI + MongoDB + Gemini + MCP)

## Environment Setup
Copy `.env.example` to `.env` and configure `GEMINI_API_KEY`, `MONGODB_URI`, `DATABASE_NAME=friday_db`, `JWT_SECRET`, and `FRONTEND_ORIGIN=http://localhost:3000`.

## Running the API Server

### Windows (PowerShell)
```powershell
cd backend
.\.venv\Scripts\Activate.ps1
python -m uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

### macOS / Linux
```bash
cd backend
source .venv/bin/activate
python -m uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

## Running Tests

### Windows (PowerShell)
```powershell
cd backend
.\.venv\Scripts\Activate.ps1
python -m pytest -v
```

### macOS / Linux
```bash
cd backend
source .venv/bin/activate
python -m pytest -v
```

## Running the MCP Server
```powershell
cd backend
.\.venv\Scripts\Activate.ps1
python -m app.mcp.server
```
