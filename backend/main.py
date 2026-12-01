import asyncio
import logging
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from core.config import settings
from database import Base, engine, SessionLocal
from sqlalchemy import text
from services.session_service import expire_stale_sessions
import models  # noqa: F401

from routers import tracking, sessions, dashboard, reports, admin_auth
from routers import management

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s %(message)s")
logger = logging.getLogger("activity-tracker")

app = FastAPI(
    title="Employee Activity Tracking API",
    description="Centralised tracking API for company web applications.",
    version="1.0.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.CORS_ORIGINS if settings.CORS_ORIGINS != ["*"] else ["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(tracking.router)
app.include_router(sessions.router)
app.include_router(dashboard.router)
app.include_router(reports.router)
app.include_router(admin_auth.router)
app.include_router(management.router)

@app.get("/api/health")
def health():
    return {"status": "ok"}

def _expire_once_sync():
    db = SessionLocal()
    try:
        n = expire_stale_sessions(db)
        if n:
            logger.info(f"Expired {n} stale session(s)")
    except Exception:
        logger.exception("session expiry scan failed")
    finally:
        db.close()

async def _expiry_loop():
    while True:
        await asyncio.sleep(settings.SESSION_EXPIRY_CHECK_INTERVAL)
        try:
            await asyncio.to_thread(_expire_once_sync)
        except Exception:
            logger.exception("expiry loop error")

@app.on_event("startup")
async def on_startup():
    Base.metadata.create_all(bind=engine)
    # Add the profile image field to existing installations without deleting data.
    with engine.begin() as connection:
        connection.execute(text(
            "ALTER TABLE admin_users ADD COLUMN IF NOT EXISTS profile_image TEXT"
        ))
        connection.execute(text(
            "ALTER TABLE admin_users ADD COLUMN IF NOT EXISTS full_name VARCHAR(120)"
        ))
        connection.execute(text(
            "ALTER TABLE admin_users ADD COLUMN IF NOT EXISTS phone_number VARCHAR(25)"
        ))
        connection.execute(text(
            "ALTER TABLE admin_users ADD COLUMN IF NOT EXISTS email_address VARCHAR(254)"
        ))
        # Preserve the employee name supplied by each application's login.
        # Existing rows are backfilled from the central employees table.
        connection.execute(text(
            "ALTER TABLE employee_sessions ADD COLUMN IF NOT EXISTS employee_name VARCHAR(255)"
        ))
        connection.execute(text(
            "UPDATE employee_sessions s SET employee_name = e.employee_name "
            "FROM employees e WHERE s.employee_id = e.employee_id AND "
            "(s.employee_name IS NULL OR s.employee_name = '')"
        ))
        connection.execute(text(
            "ALTER TABLE page_activities ADD COLUMN IF NOT EXISTS employee_name VARCHAR(255)"
        ))
        connection.execute(text(
            "UPDATE page_activities p SET employee_name = s.employee_name "
            "FROM employee_sessions s WHERE p.session_id = s.session_id AND "
            "(p.employee_name IS NULL OR p.employee_name = '')"
        ))
        connection.execute(text(
            "CREATE UNIQUE INDEX IF NOT EXISTS ix_admin_users_email_address "
            "ON admin_users (email_address) WHERE email_address IS NOT NULL"
        ))
    asyncio.create_task(_expiry_loop())
    logger.info("Activity tracking API started")
