# Employee Activity Tracking System

A production-oriented, reusable tracking module for existing React apps,
with a FastAPI backend and PostgreSQL storage.

## Quick Start

### 1. PostgreSQL
    createdb -U postgres employee_activity_tracking

### 2. Backend
    cd backend
    python -m venv .venv && source .venv/bin/activate
    pip install -r requirements.txt
    cp .env.example .env       # edit DATABASE_URL + TRACKING_API_KEY
    uvicorn main:app --reload --port 8000

Swagger UI: http://localhost:8000/docs

### 3. Sample company app (demonstrates integration)
    cd sample-app
    npm install
    npm run dev                # http://localhost:5173

Login as EMP001 / Arun and navigate between pages.

### 4. Admin dashboard
    cd dashboard
    cp .env.example .env
    npm install
    npm run dev                # http://localhost:5174

Click "Export as Excel" to download the report.

## Integrating into YOUR existing React app

1. Copy `tracking-module/*` into `your-app/src/tracking/`.
2. Ensure `axios` and `react-router-dom` (v6+) are installed.
3. In your root component, place `<ActivityTracker>` inside `BrowserRouter`
   and inside your auth provider, passing your authenticated user:

       <BrowserRouter>
         <AuthProvider>
           {user && (
             <ActivityTracker
               employee={{ employeeId: user.id, employeeName: user.name }}
               applicationName="My Company App"
               apiUrl="http://localhost:8000/api/tracking"
               config={{ apiKey: "change-me-tracking-key" }}
             />
           )}
           <App />
         </AuthProvider>
       </BrowserRouter>

4. On real logout, `await performLogout()` before clearing auth.
5. Done. Every route change is auto-tracked. No page components are modified.

## API Endpoints

| Method | Path                                    | Purpose                    |
|--------|-----------------------------------------|----------------------------|
| POST   | /api/tracking/login                     | Login event                |
| POST   | /api/tracking/logout                    | Logout event               |
| POST   | /api/tracking/page-entry                | Page entry                 |
| POST   | /api/tracking/page-exit                 | Page exit                  |
| POST   | /api/tracking/heartbeat                 | Heartbeat                  |
| GET    | /api/sessions                           | List sessions (filterable) |
| GET    | /api/sessions/{session_id}              | Session detail             |
| GET    | /api/activities                         | Page activities (filterable) |
| GET    | /api/activities/employee/{employee_id}  | Employee activities        |
| GET    | /api/dashboard/summary                  | Summary counts             |
| GET    | /api/reports/employee/{employee_id}     | Per-employee report        |
| GET    | /api/reports/export                     | Excel download             |

## Auth header

All endpoints accept `X-Tracking-Key: <your-key>`.
Set `TRACKING_API_KEY` in `.env` (empty disables auth, dev only).
