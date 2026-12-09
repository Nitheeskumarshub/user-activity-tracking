from datetime import datetime
from typing import Optional
from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session
from database import get_db
from core.auth import verify_tracking_auth
from core.admin_security import require_admin
from models import EmployeeSession, PageActivity
from schemas.session_schema import SessionOut
from schemas.activity_schema import PageActivityOut
from services.session_service import expire_stale_sessions

router = APIRouter(prefix="/api", tags=["Sessions"], dependencies=[Depends(verify_tracking_auth), Depends(require_admin)])

@router.get("/sessions")
def list_sessions(
    employee_id: Optional[str] = None,
    employee_ids: Optional[str] = None,
    employee_name: Optional[str] = None,
    application_name: Optional[str] = None,
    session_id: Optional[str] = None,
    session_status: Optional[str] = None,
    date_from: Optional[datetime] = None,
    date_to: Optional[datetime] = None,
    page: int = Query(1, ge=1),
    page_size: int = Query(50, ge=1, le=500),
    db: Session = Depends(get_db),
):
    expire_stale_sessions(db)
    q = db.query(EmployeeSession)
    if employee_ids:
        ids = [value.strip() for value in employee_ids.split(",") if value.strip()]
        if ids: q = q.filter(EmployeeSession.employee_id.in_(ids))
    elif employee_id:
        # Support partial, case-insensitive Employee ID searches while typing,
        # matching the behaviour of the Employee Name filter.
        q = q.filter(EmployeeSession.employee_id.ilike(f"%{employee_id}%"))
    if employee_name:
        q = q.filter(EmployeeSession.employee_name.ilike(f"%{employee_name}%"))
    if application_name:
        q = q.filter(EmployeeSession.application_name == application_name)
    if session_id:
        q = q.filter(EmployeeSession.session_id == session_id)
    if session_status:
        q = q.filter(EmployeeSession.session_status == session_status)
    if date_from:
        q = q.filter(EmployeeSession.login_timestamp >= date_from)
    if date_to:
        q = q.filter(EmployeeSession.login_timestamp <= date_to)
    total = q.count()
    rows = q.order_by(EmployeeSession.login_timestamp.desc()).offset((page - 1) * page_size).limit(page_size).all()

    items = []
    for r in rows:
        items.append({
            "session_id": r.session_id,
            "employee_id": r.employee_id,
            "employee_name": r.employee_name,
            "application_name": r.application_name,
            "login_timestamp": r.login_timestamp,
            "logout_timestamp": r.logout_timestamp,
            "session_duration_seconds": r.session_duration_seconds,
            "last_heartbeat": r.last_heartbeat,
            "session_status": r.session_status,
        })
    return {"total": total, "page": page, "page_size": page_size, "items": items}

@router.get("/sessions/{session_id}")
def get_session(session_id: str, db: Session = Depends(get_db)):
    s = db.query(EmployeeSession).filter(EmployeeSession.session_id == session_id).first()
    if not s:
        raise HTTPException(404, "Session not found")
    pages = db.query(PageActivity).filter(PageActivity.session_id == session_id).order_by(PageActivity.entry_timestamp).all()
    return {
        "session": SessionOut.model_validate(s).model_dump(),
        "employee_name": s.employee_name,
        "pages": [PageActivityOut.model_validate(p).model_dump() for p in pages],
    }

@router.get("/activities")
def list_activities(
    employee_id: Optional[str] = None,
    employee_ids: Optional[str] = None,
    employee_name: Optional[str] = None,
    application_name: Optional[str] = None,
    page_name: Optional[str] = None,
    session_id: Optional[str] = None,
    date_from: Optional[datetime] = None,
    date_to: Optional[datetime] = None,
    page: int = Query(1, ge=1),
    page_size: int = Query(100, ge=1, le=1000),
    db: Session = Depends(get_db),
):
    q = db.query(PageActivity)
    if employee_ids:
        ids = [value.strip() for value in employee_ids.split(",") if value.strip()]
        if ids: q = q.filter(PageActivity.employee_id.in_(ids))
    elif employee_id:
        q = q.filter(PageActivity.employee_id == employee_id)
    if application_name:
        q = q.filter(PageActivity.application_name == application_name)
    if page_name:
        q = q.filter(PageActivity.page_name.ilike(f"%{page_name}%"))
    if session_id:
        q = q.filter(PageActivity.session_id == session_id)
    if date_from:
        q = q.filter(PageActivity.entry_timestamp >= date_from)
    if date_to:
        q = q.filter(PageActivity.entry_timestamp <= date_to)
    if employee_name:
        q = q.filter(PageActivity.employee_name.ilike(f"%{employee_name}%"))
    total = q.count()
    rows = q.order_by(PageActivity.entry_timestamp.desc()).offset((page - 1) * page_size).limit(page_size).all()
    items = []
    for r in rows:
        items.append({
            "page_visit_id": r.page_visit_id,
            "session_id": r.session_id,
            "employee_id": r.employee_id,
            "employee_name": r.employee_name,
            "application_name": r.application_name,
            "page_name": r.page_name,
            "page_url": r.page_url,
            "entry_timestamp": r.entry_timestamp,
            "exit_timestamp": r.exit_timestamp,
            "page_duration_seconds": r.page_duration_seconds,
            "active_duration_seconds": r.active_duration_seconds,
        })
    return {"total": total, "page": page, "page_size": page_size, "items": items}

@router.get("/activities/employee/{employee_id}")
def employee_activities(employee_id: str, db: Session = Depends(get_db)):
    """Return activity grouped by application-specific employee identity."""
    sessions = (
        db.query(EmployeeSession)
        .filter(EmployeeSession.employee_id == employee_id)
        .order_by(EmployeeSession.login_timestamp.desc())
        .all()
    )
    if not sessions:
        raise HTTPException(404, "Employee activity not found")

    pages = (
        db.query(PageActivity)
        .filter(PageActivity.employee_id == employee_id)
        .order_by(PageActivity.entry_timestamp.desc())
        .all()
    )

    grouped = {}
    for session in sessions:
        key = (session.application_name, session.employee_id)
        grouped.setdefault(key, {"application_name": session.application_name,
            "employee_id": session.employee_id, "employee_name": session.employee_name,
            "sessions": [], "pages": []})
        grouped[key]["sessions"].append(SessionOut.model_validate(session).model_dump())

    for page in pages:
        key = (page.application_name, page.employee_id)
        identity = grouped.setdefault(key, {"application_name": page.application_name,
            "employee_id": page.employee_id, "employee_name": page.employee_name,
            "sessions": [], "pages": []})
        identity["pages"].append(PageActivityOut.model_validate(page).model_dump())

    return {"employee_id": employee_id, "identities": list(grouped.values())}
