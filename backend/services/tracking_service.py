from datetime import datetime
from sqlalchemy.orm import Session
from models import Employee, PageActivity

def upsert_employee(db: Session, employee_id: str, employee_name: str) -> Employee:
    emp = db.query(Employee).filter(Employee.employee_id == employee_id).first()
    if emp is None:
        emp = Employee(employee_id=employee_id, employee_name=employee_name)
        db.add(emp)
        db.flush()
    # Employee ID is globally unique, but display names are stored on each
    # application session. Never overwrite the central directory name here.
    return emp

def close_open_pages_for_session(db: Session, session_id: str, exit_ts: datetime) -> None:
    pages = (
        db.query(PageActivity)
        .filter(PageActivity.session_id == session_id, PageActivity.exit_timestamp.is_(None))
        .all()
    )
    for p in pages:
        p.exit_timestamp = exit_ts
        p.page_duration_seconds = max(0, int((exit_ts - p.entry_timestamp).total_seconds()))
        if p.active_duration_seconds is None:
            p.active_duration_seconds = p.page_duration_seconds
