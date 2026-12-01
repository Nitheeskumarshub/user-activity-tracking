from datetime import datetime, timezone, timedelta
from sqlalchemy.orm import Session
from core.config import settings
from models import EmployeeSession, PageActivity

def expire_stale_sessions(db: Session) -> int:
    cutoff = datetime.now(timezone.utc) - timedelta(seconds=settings.HEARTBEAT_TIMEOUT_SECONDS)
    stale = (
        db.query(EmployeeSession)
        .filter(
            EmployeeSession.session_status == "ACTIVE",
            EmployeeSession.last_heartbeat.isnot(None),
            EmployeeSession.last_heartbeat < cutoff,
        )
        .all()
    )
    if not stale:
        return 0
    now = datetime.now(timezone.utc)
    for s in stale:
        s.session_status = "EXPIRED"
        s.logout_timestamp = s.last_heartbeat or now
        if s.login_timestamp:
            s.session_duration_seconds = int((s.logout_timestamp - s.login_timestamp).total_seconds())
        open_pages = (
            db.query(PageActivity)
            .filter(PageActivity.session_id == s.session_id, PageActivity.exit_timestamp.is_(None))
            .all()
        )
        for p in open_pages:
            p.exit_timestamp = s.logout_timestamp
            p.page_duration_seconds = max(0, int((s.logout_timestamp - p.entry_timestamp).total_seconds()))
            if p.active_duration_seconds is None:
                p.active_duration_seconds = p.page_duration_seconds
    db.commit()
    return len(stale)
