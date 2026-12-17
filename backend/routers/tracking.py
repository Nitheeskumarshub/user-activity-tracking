import logging
from fastapi import APIRouter, Depends, HTTPException, Request
from sqlalchemy.orm import Session
from database import get_db
from core.auth import verify_tracking_auth
from models import EmployeeSession, PageActivity
from schemas.session_schema import LoginEvent, LogoutEvent, HeartbeatEvent
from schemas.activity_schema import PageEntryEvent, PageExitEvent
from services.tracking_service import upsert_employee, close_open_pages_for_session

router = APIRouter(prefix="/api/tracking", tags=["Tracking"], dependencies=[Depends(verify_tracking_auth)])
logger = logging.getLogger(__name__)

@router.post("/login")
def track_login(payload: LoginEvent, request: Request, db: Session = Depends(get_db)):
    upsert_employee(db, payload.employee_id, payload.employee_name)
    existing = db.query(EmployeeSession).filter(EmployeeSession.session_id == payload.session_id).first()
    if existing:
        db.commit()
        return {"status": "already_recorded", "session_id": payload.session_id}
    session = EmployeeSession(
        session_id=payload.session_id,
        employee_id=payload.employee_id,
        employee_name=payload.employee_name,
        application_name=payload.application_name,
        login_timestamp=payload.login_timestamp,
        last_heartbeat=payload.login_timestamp,
        session_status="ACTIVE",
        login_ip=request.client.host if request.client else None,
        user_agent=(request.headers.get("user-agent") or "")[:500],
    )
    db.add(session)
    db.commit()
    return {"status": "ok", "session_id": payload.session_id}

@router.post("/logout")
def track_logout(payload: LogoutEvent, db: Session = Depends(get_db)):
    session = db.query(EmployeeSession).filter(EmployeeSession.session_id == payload.session_id).first()
    if not session:
        raise HTTPException(404, "Session not found")
    if payload.employee_id != session.employee_id:
        raise HTTPException(409, "Employee ID does not match the tracking session")
    if session.logout_timestamp:
        return {"status": "already_recorded"}
    session.logout_timestamp = payload.logout_timestamp
    session.session_duration_seconds = max(0, int((payload.logout_timestamp - session.login_timestamp).total_seconds()))
    session.session_status = "COMPLETED"
    close_open_pages_for_session(db, session.session_id, payload.logout_timestamp)
    db.commit()
    return {"status": "ok"}

@router.post("/page-entry")
def page_entry(payload: PageEntryEvent, db: Session = Depends(get_db)):
    existing = db.query(PageActivity).filter(PageActivity.page_visit_id == payload.page_visit_id).first()
    if existing:
        return {"status": "already_recorded"}
    session = db.query(EmployeeSession).filter(EmployeeSession.session_id == payload.session_id).first()
    if not session:
        raise HTTPException(404, "Session not found")
    if payload.employee_id != session.employee_id:
        raise HTTPException(409, "Employee ID does not match the tracking session")
    if session.session_status != "ACTIVE" or session.logout_timestamp is not None:
        raise HTTPException(409, "Cannot record page activity for an inactive session")
    close_open_pages_for_session(db, payload.session_id, payload.entry_timestamp)
    activity = PageActivity(
        page_visit_id=payload.page_visit_id,
        session_id=session.session_id,
        employee_id=session.employee_id,
        employee_name=session.employee_name,
        application_name=session.application_name,
        page_name=payload.page_name,
        page_url=payload.page_url[:1024],
        entry_timestamp=payload.entry_timestamp,
    )
    db.add(activity)
    session.last_heartbeat = payload.entry_timestamp
    db.commit()
    return {"status": "ok"}

@router.post("/page-exit")
def page_exit(payload: PageExitEvent, db: Session = Depends(get_db)):
    page = db.query(PageActivity).filter(PageActivity.page_visit_id == payload.page_visit_id).first()
    if not page:
        raise HTTPException(404, "Page visit not found")
    # A page visit belongs to exactly one browser login session. Reject
    # mismatched requests instead of allowing one login context to close
    # another context's page visit.
    if page.session_id != payload.session_id or page.employee_id != payload.employee_id:
        raise HTTPException(409, "Page visit does not belong to this tracking session")
    if page.exit_timestamp:
        return {"status": "already_recorded"}
    page.exit_timestamp = payload.exit_timestamp
    page.page_duration_seconds = (
        payload.page_duration_seconds
        if payload.page_duration_seconds is not None
        else max(0, int((payload.exit_timestamp - page.entry_timestamp).total_seconds()))
    )
    page.active_duration_seconds = (
        payload.active_duration_seconds
        if payload.active_duration_seconds is not None
        else page.page_duration_seconds
    )
    db.commit()
    return {"status": "ok"}

@router.post("/heartbeat")
def heartbeat(payload: HeartbeatEvent, db: Session = Depends(get_db)):
    session = db.query(EmployeeSession).filter(
        EmployeeSession.session_id == payload.session_id
    ).first()

    if not session:
        raise HTTPException(404, "Session not found")
    if payload.employee_id != session.employee_id:
        raise HTTPException(409, "Employee ID does not match the tracking session")

    # Never reactivate a completed or expired session
    if session.session_status != "ACTIVE" or session.logout_timestamp is not None:
        return {"status": "session_inactive"}

    session.last_heartbeat = payload.heartbeat_timestamp
    db.commit()

    return {"status": "ok"}
