from sqlalchemy import Column, BigInteger, Integer, String, DateTime, ForeignKey, Index
from sqlalchemy.sql import func
from database import Base

class PageActivity(Base):
    __tablename__ = "page_activities"
    id = Column(BigInteger, primary_key=True)
    page_visit_id = Column(String(64), unique=True, nullable=False, index=True)
    session_id = Column(String(64), ForeignKey("employee_sessions.session_id", ondelete="CASCADE"), nullable=False, index=True)
    employee_id = Column(String(64), ForeignKey("employees.employee_id", ondelete="CASCADE"), nullable=False, index=True)
    # Snapshot from the session so page history retains the name used in that application.
    employee_name = Column(String(255), nullable=True)
    application_name = Column(String(255), nullable=False)
    page_name = Column(String(255), nullable=False)
    page_url = Column(String(1024), nullable=False)
    entry_timestamp = Column(DateTime(timezone=True), nullable=False)
    exit_timestamp = Column(DateTime(timezone=True), nullable=True)
    page_duration_seconds = Column(Integer, nullable=True)
    active_duration_seconds = Column(Integer, nullable=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now(), nullable=False)

    __table_args__ = (
        Index("ix_page_emp_entry", "employee_id", "entry_timestamp"),
    )
