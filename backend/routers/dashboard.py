from datetime import datetime, timedelta, timezone
from typing import Optional
from fastapi import APIRouter, Depends
from sqlalchemy import func
from sqlalchemy.orm import Session
from database import get_db
from core.auth import verify_tracking_auth
from core.admin_security import require_admin
from models import EmployeeSession, PageActivity
from services.session_service import expire_stale_sessions

router = APIRouter(prefix="/api/dashboard", tags=["Dashboard"], dependencies=[Depends(verify_tracking_auth), Depends(require_admin)])


@router.get("/applications")
def applications(db: Session = Depends(get_db)):
    """List tracked applications and their session counts."""
    session_rows = (
        db.query(EmployeeSession.application_name, func.count(EmployeeSession.id))
        .filter(EmployeeSession.application_name.isnot(None), EmployeeSession.application_name != "")
        .group_by(EmployeeSession.application_name)
        .all()
    )
    activity_names = (
        db.query(PageActivity.application_name)
        .filter(PageActivity.application_name.isnot(None), PageActivity.application_name != "")
        .distinct().all()
    )
    counts = {name: int(count) for name, count in session_rows}
    for (name,) in activity_names:
        counts.setdefault(name, 0)
    return {"items": [{"application_name": name, "session_count": count}
                      for name, count in sorted(counts.items(), key=lambda item: item[0].lower())]}


@router.get("/summary")
def summary(application_name: Optional[str] = None, db: Session = Depends(get_db)):
    """Summary counts application-specific employee identities, not global employee IDs."""
    expire_stale_sessions(db)
    identity_q = db.query(EmployeeSession.employee_id, EmployeeSession.application_name)
    active_identity_q = db.query(EmployeeSession.employee_id, EmployeeSession.application_name).filter(
        EmployeeSession.session_status == "ACTIVE"
    )
    sessions_q = db.query(func.count(EmployeeSession.id))
    duration_q = db.query(func.coalesce(func.sum(EmployeeSession.session_duration_seconds), 0))
    visits_q = db.query(func.count(PageActivity.id))
    recent_q = db.query(func.count(EmployeeSession.id))

    if application_name:
        identity_q = identity_q.filter(EmployeeSession.application_name == application_name)
        active_identity_q = active_identity_q.filter(EmployeeSession.application_name == application_name)
        sessions_q = sessions_q.filter(EmployeeSession.application_name == application_name)
        duration_q = duration_q.filter(EmployeeSession.application_name == application_name)
        visits_q = visits_q.filter(PageActivity.application_name == application_name)
        recent_q = recent_q.filter(EmployeeSession.application_name == application_name)

    total_employees = identity_q.distinct().count()
    active_employees = active_identity_q.distinct().count()
    total_sessions = sessions_q.scalar() or 0
    total_duration = duration_q.scalar() or 0
    total_page_visits = visits_q.scalar() or 0
    since = datetime.now(timezone.utc) - timedelta(hours=24)
    sessions_24h = recent_q.filter(EmployeeSession.login_timestamp >= since).scalar() or 0
    return {
        "total_employees": int(total_employees),
        "active_employees": int(active_employees),
        "total_sessions": int(total_sessions),
        "total_working_duration_seconds": int(total_duration),
        "total_page_visits": int(total_page_visits),
        "sessions_last_24h": int(sessions_24h),
    }
