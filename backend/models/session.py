from sqlalchemy import Column, Integer, String, DateTime, ForeignKey, Index
from sqlalchemy.sql import func
from database import Base

class EmployeeSession(Base):
    __tablename__ = "employee_sessions"
    id = Column(Integer, primary_key=True)
    session_id = Column(String(64), unique=True, nullable=False, index=True)
    employee_id = Column(String(64), ForeignKey("employees.employee_id", ondelete="CASCADE"), nullable=False, index=True)
    # Name captured from this application's login; does not overwrite the global employee directory.
    employee_name = Column(String(255), nullable=False, default="")
    application_name = Column(String(255), nullable=False)
    login_timestamp = Column(DateTime(timezone=True), nullable=False)
    logout_timestamp = Column(DateTime(timezone=True), nullable=True)
    session_duration_seconds = Column(Integer, nullable=True)
    last_heartbeat = Column(DateTime(timezone=True), nullable=True)
    session_status = Column(String(32), nullable=False, default="ACTIVE")
    login_ip = Column(String(64), nullable=True)
    user_agent = Column(String(512), nullable=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now(), nullable=False)

    __table_args__ = (
        Index("ix_session_status_heartbeat", "session_status", "last_heartbeat"),
    )
