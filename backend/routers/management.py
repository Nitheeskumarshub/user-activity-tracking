from datetime import date, datetime, time, timedelta, timezone
from zoneinfo import ZoneInfo
from typing import Optional
from io import BytesIO
from fastapi import APIRouter, Depends, Query
from fastapi.responses import StreamingResponse
from openpyxl import Workbook
from openpyxl.styles import Font, PatternFill, Alignment
from sqlalchemy import func
from sqlalchemy.orm import Session
from database import get_db
from core.auth import verify_tracking_auth
from core.admin_security import require_admin
from models import EmployeeSession, PageActivity
from core.config import settings
from services.session_service import expire_stale_sessions

router = APIRouter(prefix="/api/management", tags=["Management"],
                   dependencies=[Depends(verify_tracking_auth), Depends(require_admin)])


def _app_timezone():
    try:
        return ZoneInfo(settings.APP_TIMEZONE)
    except Exception:
        return ZoneInfo("Asia/Kolkata")


def _bounds(day: date):
    """Return timezone-aware bounds for the configured local calendar day."""
    start = datetime.combine(day, time.min, tzinfo=_app_timezone())
    return start, start + timedelta(days=1)


def _identity_key(row):
    return (row.application_name, row.employee_id)


def _identity_name(rows):
    # Prefer the most recently captured application-specific name.
    latest = max(rows, key=lambda s: s.login_timestamp or datetime.min.replace(tzinfo=timezone.utc))
    return latest.employee_name or latest.employee_id


def _attendance_rows(db: Session, attendance_date: date, application_name: Optional[str]):
    """Return one row per (application_name, employee_id) identity."""
    start, end = _bounds(attendance_date)
    all_q = db.query(EmployeeSession)
    if application_name:
        all_q = all_q.filter(EmployeeSession.application_name == application_name)
    identity_history = all_q.order_by(EmployeeSession.login_timestamp.asc()).all()
    identities = {}
    for s in identity_history:
        identities.setdefault(_identity_key(s), []).append(s)

    day_q = db.query(EmployeeSession).filter(
        EmployeeSession.login_timestamp >= start,
        EmployeeSession.login_timestamp < end,
    )
    if application_name:
        day_q = day_q.filter(EmployeeSession.application_name == application_name)
    day_sessions = day_q.order_by(EmployeeSession.login_timestamp.asc()).all()
    by_identity = {}
    for s in day_sessions:
        by_identity.setdefault(_identity_key(s), []).append(s)

    items = []
    for (app_name, emp_id), historical_rows in sorted(
        identities.items(), key=lambda item: (item[0][0].lower(), item[0][1].lower())
    ):
        rows = by_identity.get((app_name, emp_id), [])
        name = _identity_name(rows or historical_rows)
        if not rows:
            first_login = last_logout = None
            working_seconds = 0
            status = "ABSENT"
        else:
            first_login = min(s.login_timestamp for s in rows)
            last_logout = max((s.logout_timestamp for s in rows if s.logout_timestamp), default=None)
            statuses = {s.session_status for s in rows}
            status = "INCOMPLETE" if statuses.intersection({"EXPIRED", "INTERRUPTED"}) else (
                "IN PROGRESS" if "ACTIVE" in statuses else "PRESENT"
            )
            working_seconds = int(sum(s.session_duration_seconds or 0 for s in rows))
        items.append({
            "employee_id": emp_id,
            "employee_name": name,
            "application_name": app_name,
            "first_login": first_login,
            "last_logout": last_logout,
            "working_seconds": working_seconds,
            "session_count": len(rows),
            "status": status,
        })
    return items


@router.get("/employees")
def employees(db: Session = Depends(get_db)):
    """Directory has one row per application + employee ID."""
    sessions = db.query(EmployeeSession).order_by(EmployeeSession.login_timestamp.asc()).all()
    grouped = {}
    for s in sessions:
        grouped.setdefault(_identity_key(s), []).append(s)

    result = []
    for (app_name, emp_id), rows in sorted(grouped.items(), key=lambda item: (item[0][0].lower(), item[0][1].lower())):
        page_count = db.query(func.count(PageActivity.id)).filter(
            PageActivity.employee_id == emp_id,
            PageActivity.application_name == app_name,
        ).scalar() or 0
        result.append({
            "employee_id": emp_id,
            "employee_name": _identity_name(rows),
            "application_name": app_name,
            "applications": [app_name],
            "session_count": len(rows),
            "page_visits": int(page_count),
            "working_seconds": int(sum(s.session_duration_seconds or 0 for s in rows)),
            "last_login": max((s.login_timestamp for s in rows), default=None),
        })
    return {"items": result, "total": len(result)}


@router.get("/attendance")
def attendance(
    attendance_date: Optional[date] = Query(default=None, alias="date"),
    application_name: Optional[str] = None,
    db: Session = Depends(get_db),
):
    attendance_date = attendance_date or datetime.now(_app_timezone()).date()
    items = _attendance_rows(db, attendance_date, application_name)
    return {
        "date": attendance_date.isoformat(),
        "items": items,
        "present": sum(1 for x in items if x["status"] in ("PRESENT", "IN PROGRESS")),
        "absent": sum(1 for x in items if x["status"] == "ABSENT"),
        "incomplete": sum(1 for x in items if x["status"] == "INCOMPLETE"),
    }


@router.get("/analytics")
def analytics(
    application_name: Optional[str] = None,
    date_from: Optional[date] = None,
    date_to: Optional[date] = None,
    employee_id: Optional[str] = None,
    employee_name: Optional[str] = None,
    session_status: Optional[str] = None,
    db: Session = Depends(get_db),
):
    sq = db.query(EmployeeSession)
    pq = db.query(PageActivity)
    if date_from:
        start, _ = _bounds(date_from)
        sq = sq.filter(EmployeeSession.login_timestamp >= start)
        pq = pq.filter(PageActivity.entry_timestamp >= start)
    if date_to:
        _, end = _bounds(date_to)
        sq = sq.filter(EmployeeSession.login_timestamp < end)
        pq = pq.filter(PageActivity.entry_timestamp < end)
    if application_name:
        sq = sq.filter(EmployeeSession.application_name == application_name)
        pq = pq.filter(PageActivity.application_name == application_name)
    if employee_id:
        sq = sq.filter(EmployeeSession.employee_id.ilike(f"%{employee_id.strip()}%"))
    if employee_name:
        sq = sq.filter(EmployeeSession.employee_name.ilike(f"%{employee_name.strip()}%"))
    if session_status:
        sq = sq.filter(EmployeeSession.session_status == session_status.upper())

    sessions = sq.order_by(EmployeeSession.login_timestamp.asc()).all()
    pages = pq.all()
    total_working = int(sum(s.session_duration_seconds or 0 for s in sessions))
    durations = [s.session_duration_seconds for s in sessions if s.session_duration_seconds is not None]
    avg_session = int(sum(durations) / len(durations)) if durations else 0
    active_time = int(sum(p.active_duration_seconds or 0 for p in pages))

    grouped_employees = {}
    app_seconds = {}
    for s in sessions:
        key = (s.application_name, s.employee_id)
        item = grouped_employees.setdefault(key, {"employee_id": s.employee_id,
            "employee_name": s.employee_name or s.employee_id,
            "application_name": s.application_name, "seconds": 0,
            "_latest": s.login_timestamp})
        item["seconds"] += s.session_duration_seconds or 0
        if s.login_timestamp and s.login_timestamp >= item["_latest"]:
            item["employee_name"] = s.employee_name or s.employee_id
            item["_latest"] = s.login_timestamp
        app_seconds[s.application_name] = app_seconds.get(s.application_name, 0) + (s.session_duration_seconds or 0)

    page_counts = {}
    for p in pages:
        key = (p.page_name, p.application_name)
        page_counts[key] = page_counts.get(key, 0) + 1
    total_app_seconds = sum(app_seconds.values())
    daily_seconds = {}
    for s in sessions:
        day_key = s.login_timestamp.date().isoformat() if s.login_timestamp else "Unknown"
        daily_seconds[day_key] = daily_seconds.get(day_key, 0) + (s.session_duration_seconds or 0)

    employee_items = []
    for item in sorted(grouped_employees.values(), key=lambda x: (x["application_name"].lower(), x["employee_id"].lower())):
        item.pop("_latest", None)
        employee_items.append(item)

    return {
        "total_working_seconds": total_working,
        "average_session_seconds": avg_session,
        "active_seconds": active_time,
        "page_visits": len(pages),
        "employee_working_hours": employee_items,
        "application_usage": [
            {"application_name": name, "seconds": seconds,
             "percentage": round(seconds * 100 / total_app_seconds, 1) if total_app_seconds else 0}
            for name, seconds in sorted(app_seconds.items(), key=lambda item: item[1], reverse=True)
        ],
        "most_visited_pages": [
            {"page_name": key[0], "application_name": key[1], "visits": count}
            for key, count in sorted(page_counts.items(), key=lambda item: item[1], reverse=True)[:10]
        ],
        "daily_working_hours": [{"date": day, "seconds": seconds} for day, seconds in sorted(daily_seconds.items())],
    }


@router.get("/analytics/pages")
def page_analytics(
    application_name: str,
    employee_id: str,
    date_from: Optional[date] = None,
    date_to: Optional[date] = None,
    db: Session = Depends(get_db),
):
    """Return total recorded page time for one employee in one application."""
    query = db.query(PageActivity).filter(
        PageActivity.application_name == application_name,
        PageActivity.employee_id == employee_id,
    )
    if date_from:
        start, _ = _bounds(date_from)
        query = query.filter(PageActivity.entry_timestamp >= start)
    if date_to:
        _, end = _bounds(date_to)
        query = query.filter(PageActivity.entry_timestamp < end)

    rows = query.all()
    totals = {}
    for page in rows:
        # Page duration represents time spent on the page; fall back to active time if absent.
        seconds = page.page_duration_seconds
        if seconds is None:
            seconds = page.active_duration_seconds
        seconds = max(0, int(seconds or 0))
        totals[page.page_name] = totals.get(page.page_name, 0) + seconds

    return {
        "application_name": application_name,
        "employee_id": employee_id,
        "page_working_hours": [
            {"page_name": page_name, "seconds": seconds}
            for page_name, seconds in sorted(totals.items(), key=lambda item: item[1], reverse=True)
        ],
    }


@router.get("/notifications")
def notifications(db: Session = Depends(get_db)):
    expire_stale_sessions(db)
    now = datetime.now(timezone.utc)
    since = now - timedelta(days=7)
    rows = db.query(EmployeeSession).filter(
        EmployeeSession.login_timestamp >= since,
        EmployeeSession.session_status.in_(["EXPIRED", "INTERRUPTED"]),
    ).order_by(EmployeeSession.login_timestamp.desc()).limit(100).all()
    items = [{
        "id": s.session_id,
        "type": "INCOMPLETE_SESSION",
        "severity": "HIGH",
        "title": "Incomplete session",
        "message": f'{s.employee_name or s.employee_id} ({s.employee_id}) has a session in {s.application_name} marked {s.session_status.lower()}.',
        "application_name": s.application_name,
        "created_at": s.logout_timestamp or s.login_timestamp,
        "employee_id": s.employee_id,
        "employee_name": s.employee_name,
    } for s in rows]

    active = db.query(EmployeeSession).filter(
        EmployeeSession.session_status == "ACTIVE",
        EmployeeSession.login_timestamp < now - timedelta(hours=8),
    ).order_by(EmployeeSession.login_timestamp.asc()).limit(100).all()
    for s in active:
        items.append({
            "id": "long-" + s.session_id,
            "type": "LONG_SESSION",
            "severity": "MEDIUM",
            "title": "Long-running session",
            "message": f'{s.employee_name or s.employee_id} ({s.employee_id}) has an active session in {s.application_name} longer than 8 hours.',
            "application_name": s.application_name,
            "created_at": s.login_timestamp,
            "employee_id": s.employee_id,
            "employee_name": s.employee_name,
        })
    items.sort(key=lambda item: item["created_at"] or datetime.min.replace(tzinfo=timezone.utc), reverse=True)
    return {"items": items, "total": len(items)}


@router.get("/attendance/export")
def export_attendance(
    attendance_date: Optional[date] = Query(default=None, alias="date"),
    application_name: Optional[str] = None,
    db: Session = Depends(get_db),
):
    attendance_date = attendance_date or datetime.now(_app_timezone()).date()
    rows = _attendance_rows(db, attendance_date, application_name)
    workbook = Workbook()
    sheet = workbook.active
    sheet.title = "Attendance"
    sheet.append(["Date", "Employee ID", "Employee Name", "Application", "First Login", "Last Logout",
                  "Working Duration (seconds)", "Session Count", "Attendance Status"])
    for cell in sheet[1]:
        cell.font = Font(bold=True, color="FFFFFF")
        cell.fill = PatternFill("solid", fgColor="C65D1B")
        cell.alignment = Alignment(horizontal="center")
    for row in rows:
        first_login = row["first_login"]
        last_logout = row["last_logout"]
        sheet.append([
            attendance_date.isoformat(), row["employee_id"], row["employee_name"], row["application_name"],
            first_login.replace(tzinfo=None) if first_login and first_login.tzinfo else first_login,
            last_logout.replace(tzinfo=None) if last_logout and last_logout.tzinfo else last_logout,
            row["working_seconds"], row["session_count"], row["status"],
        ])
    for col in sheet.columns:
        sheet.column_dimensions[col[0].column_letter].width = min(36, max(14, max(len(str(c.value or "")) for c in col) + 2))
    sheet.freeze_panes = "A2"
    sheet.auto_filter.ref = sheet.dimensions
    buffer = BytesIO()
    workbook.save(buffer)
    buffer.seek(0)
    filename = f"attendance_{attendance_date.isoformat()}.xlsx"
    return StreamingResponse(buffer, media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'})
