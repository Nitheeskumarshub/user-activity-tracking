from io import BytesIO
from datetime import datetime, timezone
from zoneinfo import ZoneInfo
from typing import Optional
from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import StreamingResponse
from sqlalchemy import func
from sqlalchemy.orm import Session
from openpyxl import Workbook
from openpyxl.styles import Font, PatternFill, Alignment
from database import get_db
from core.auth import verify_tracking_auth
from core.admin_security import require_admin
from models import Employee, EmployeeSession, PageActivity

router = APIRouter(prefix="/api/reports", tags=["Reports"], dependencies=[Depends(verify_tracking_auth), Depends(require_admin)])
def _excel_datetime(value):
    """Convert stored UTC timestamps to naive IST datetimes for Excel."""
    if value is None:
        return None

    # Database timestamps without tzinfo are stored as UTC in this application.
    if value.tzinfo is None:
        value = value.replace(tzinfo=timezone.utc)

    return value.astimezone(ZoneInfo("Asia/Kolkata")).replace(tzinfo=None)


def _format_duration(seconds):
    """Format a duration as hours, minutes, and seconds (matching the PDF)."""
    total = max(0, int(seconds or 0))
    hours, remainder = divmod(total, 3600)
    minutes, secs = divmod(remainder, 60)
    return f"{hours}h {minutes}m {secs}s"


@router.get("/employee/{employee_id}")
def employee_report(employee_id: str, application_name: Optional[str] = None, db: Session = Depends(get_db)):
    session_query = db.query(EmployeeSession).filter(EmployeeSession.employee_id == employee_id)
    page_query = db.query(PageActivity).filter(PageActivity.employee_id == employee_id)
    if application_name:
        session_query = session_query.filter(EmployeeSession.application_name == application_name)
        page_query = page_query.filter(PageActivity.application_name == application_name)
    sessions = session_query.order_by(EmployeeSession.login_timestamp.desc()).all()
    total_duration = sum((s.session_duration_seconds or 0) for s in sessions)
    page_query = db.query(
        PageActivity.page_name,
        PageActivity.page_url,
        PageActivity.application_name,
        func.count(PageActivity.id).label("visits"),
        func.coalesce(func.sum(PageActivity.page_duration_seconds), 0).label("total_seconds"),
    ).filter(PageActivity.employee_id == employee_id)
    if application_name:
        page_query = page_query.filter(PageActivity.application_name == application_name)
    page_summary = page_query.group_by(
        PageActivity.page_name, PageActivity.page_url, PageActivity.application_name
    ).all()
    return {
        "employee_id": employee_id,
        "employee_name": sessions[0].employee_name if sessions else None,
        "application_name": application_name,
        "applications": sorted({s.application_name for s in sessions}),
        "total_sessions": len(sessions),
        "total_duration_seconds": total_duration,
        "page_summary": [
            {"page_name": r[0], "page_url": r[1], "application_name": r[2], "visit_count": int(r[3]), "total_duration_seconds": int(r[4])}
            for r in page_summary
        ],
    }

def _build_workbook(sessions, pages, emp_map):
    wb = Workbook()
    ws = wb.active
    ws.title = "Sessions"
    headers = ["S.No", "User ID", "User Name", "Application",
               "Login (IST)", "Logout (IST)", "Duration", "Status"]
    ws.append(headers)
    for c in ws[1]:
        c.font = Font(bold=True, color="FFFFFF")
        c.fill = PatternFill("solid", fgColor="305496")
        c.alignment = Alignment(horizontal="center")
    for serial_no, s in enumerate(sessions, start=1):
        ws.append([
            serial_no,
            s.employee_id, s.employee_name or emp_map.get(s.employee_id, ""),
            s.application_name,
            _excel_datetime(s.login_timestamp),
            _excel_datetime(s.logout_timestamp),
            _format_duration(s.session_duration_seconds),
            s.session_status,
        ])
    ws2 = wb.create_sheet("Page Activities")
    headers2 = ["S.No", "User ID", "User Name", "Application", "Page",
                "URL", "Entry (IST)", "Exit (IST)", "Duration"]
    ws2.append(headers2)
    for c in ws2[1]:
        c.font = Font(bold=True, color="FFFFFF")
        c.fill = PatternFill("solid", fgColor="305496")
        c.alignment = Alignment(horizontal="center")
    for serial_no, p in enumerate(pages, start=1):
        ws2.append([
            serial_no,
            p.employee_id, p.employee_name or emp_map.get(p.employee_id, ""),
            p.application_name, p.page_name, p.page_url,
            _excel_datetime(p.entry_timestamp),
            _excel_datetime(p.exit_timestamp),
            _format_duration(p.page_duration_seconds),
        ])
    for w in (ws, ws2):
        for col in w.columns:
            width = max(14, min(45, max(len(str(c.value or "")) for c in col) + 2))
            w.column_dimensions[col[0].column_letter].width = width
        for row in w.iter_rows(min_row=2):
            for cell in row:
                if isinstance(cell.value, datetime):
                    cell.number_format = "mm/dd/yyyy hh:mm:ss AM/PM"
        w.freeze_panes = "A2"
        w.auto_filter.ref = w.dimensions
    return wb

@router.get("/session/{session_id}/page-activities/export")
def export_session_page_activities(session_id: str, db: Session = Depends(get_db)):
    """Download page activity rows associated with one employee session."""
    session = (
        db.query(EmployeeSession)
        .filter(EmployeeSession.session_id == session_id)
        .first()
    )
    if session is None:
        raise HTTPException(status_code=404, detail="Employee session not found")

    employee = (
        db.query(Employee)
        .filter(Employee.employee_id == session.employee_id)
        .first()
    )
    pages = (
        db.query(PageActivity)
        .filter(PageActivity.session_id == session_id)
        .order_by(PageActivity.entry_timestamp.asc())
        .all()
    )

    workbook = Workbook()
    worksheet = workbook.active
    worksheet.title = "Page Activities"
    worksheet.append([
        "S.No", "User ID", "User Name", "Application",
        "Page Name", "Page URL", "Entry (IST)", "Exit (IST)", "Duration",
    ])

    for cell in worksheet[1]:
        cell.font = Font(bold=True, color="FFFFFF")
        cell.fill = PatternFill("solid", fgColor="305496")
        cell.alignment = Alignment(horizontal="center")

    for serial_no, activity in enumerate(pages, start=1):
        worksheet.append([
            serial_no,
            session.employee_id,
            session.employee_name or (employee.employee_name if employee else ""),
            session.application_name,
            activity.page_name,
            activity.page_url,
            _excel_datetime(activity.entry_timestamp),
            _excel_datetime(activity.exit_timestamp),
            _format_duration(activity.page_duration_seconds),
        ])

    for column in worksheet.columns:
        width = max(14, min(48, max(len(str(cell.value or "")) for cell in column) + 2))
        worksheet.column_dimensions[column[0].column_letter].width = width

    for row in worksheet.iter_rows(min_row=2):
        for cell in row:
            if isinstance(cell.value, datetime):
                cell.number_format = "mm/dd/yyyy hh:mm:ss AM/PM"
    worksheet.freeze_panes = "A2"
    worksheet.auto_filter.ref = worksheet.dimensions

    buffer = BytesIO()
    workbook.save(buffer)
    buffer.seek(0)
    filename = f"page_activities_{session.employee_id}_{datetime.utcnow().strftime('%Y%m%d_%H%M%S')}.xlsx"
    return StreamingResponse(
        buffer,
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )


@router.get("/export")
def export_excel(
    employee_id: Optional[str] = None,
    employee_ids: Optional[str] = None,
    employee_name: Optional[str] = None,
    application_name: Optional[str] = None,
    page_name: Optional[str] = None,
    session_status: Optional[str] = None,
    date_from: Optional[datetime] = None,
    date_to: Optional[datetime] = None,
    report_type: str = "all",
    db: Session = Depends(get_db),
):
    if report_type not in {"all", "sessions", "pages"}:
        raise HTTPException(status_code=400, detail="report_type must be all, sessions, or pages")
    sq = db.query(EmployeeSession)
    pq = db.query(PageActivity)
    if employee_ids:
        selected_ids = [value.strip() for value in employee_ids.split(",") if value.strip()]
        if selected_ids:
            sq = sq.filter(EmployeeSession.employee_id.in_(selected_ids))
            pq = pq.filter(PageActivity.employee_id.in_(selected_ids))
    elif employee_id:
        sq = sq.filter(EmployeeSession.employee_id == employee_id)
        pq = pq.filter(PageActivity.employee_id == employee_id)
    if application_name:
        sq = sq.filter(EmployeeSession.application_name == application_name)
        pq = pq.filter(PageActivity.application_name == application_name)
    if session_status:
        sq = sq.filter(EmployeeSession.session_status == session_status)
    if page_name:
        pq = pq.filter(PageActivity.page_name.ilike(f"%{page_name}%"))
    if date_from:
        sq = sq.filter(EmployeeSession.login_timestamp >= date_from)
        pq = pq.filter(PageActivity.entry_timestamp >= date_from)
    if date_to:
        sq = sq.filter(EmployeeSession.login_timestamp <= date_to)
        pq = pq.filter(PageActivity.entry_timestamp <= date_to)
    if employee_name:
        sq = sq.filter(EmployeeSession.employee_name.ilike(f"%{employee_name}%"))
        pq = pq.filter(PageActivity.employee_name.ilike(f"%{employee_name}%"))
    sessions = sq.order_by(EmployeeSession.login_timestamp.desc()).all()
    pages = pq.order_by(PageActivity.entry_timestamp.desc()).all()
    emp_map = {e.employee_id: e.employee_name for e in db.query(Employee).all()}
    wb = _build_workbook(
        sessions if report_type in {"all", "sessions"} else [],
        pages if report_type in {"all", "pages"} else [],
        emp_map,
    )
    if report_type == "sessions":
        wb.remove(wb["Page Activities"])
    elif report_type == "pages":
        wb.remove(wb["Sessions"])
        wb.active = 0
    buf = BytesIO()
    wb.save(buf)
    buf.seek(0)
    filename = f"employee_activity_report_{datetime.utcnow().strftime('%Y%m%d_%H%M%S')}.xlsx"
    return StreamingResponse(
        buf,
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )
