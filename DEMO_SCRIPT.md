# FRIDAY Live Demo Script

1. **Verify Health**: Start backend (`uvicorn backend.app.main:app --port 8000`) and frontend (`npm run dev`). Visit Settings → Test Connection to verify MongoDB (`friday_db`) and `GEMINI_API_KEY` status.
2. **Register & Authenticate**: Click **Sign In** in the top bar → Register with email, password, and 4-digit security PIN (e.g., `1234`).
3. **Workflow A — Book Appointment (Natural / Voice)**:
   - In **Command Center**, tap the orb/microphone or type: `"FRIDAY, book an appointment with Dr. Sharma tomorrow at 4 PM."`
   - FRIDAY checks MongoDB availability and prompts for explicit confirmation (`action_required` state).
   - Click **Confirm** (or say `"Yes, confirm"`). FRIDAY creates the booking in MongoDB, verifies persistence, and returns the `APT-xxxxxx` confirmation ID.
   - Open **Appointments** to verify the persisted record appears on the calendar.
4. **Workflow B & C — Reschedule & Cancel with PIN**:
   - Say `"Move my appointment with Dr. Sharma to Friday at 5 PM"` -> FRIDAY checks slot availability and requests confirmation + security PIN.
   - Enter PIN `1234` and confirm -> verify updated status `rescheduled` in **Appointments**.
   - Cancel via chat or the **Cancel Appointment** modal with PIN `1234` -> verify status `cancelled`.
5. **Knowledge Base & Hinglish**:
   - Add a policy in **Knowledge Base**, then ask FRIDAY in Hinglish (`"Enterprise SLA terms kya hain?"`) -> FRIDAY retrieves the document and cites the source.
6. **Observability, Escalation & Evolution Lab**:
   - Check **Intelligence** for real call latency, token usage, and booking counts.
   - Trigger an escalation or view **Evolution Lab** → **Analyze Failures** → review regression test results → **Approve** proposal → test **Rollback** to `v1.0.0`.
