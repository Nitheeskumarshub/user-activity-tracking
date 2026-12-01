from datetime import datetime
from typing import Optional
from pydantic import BaseModel, ConfigDict

class LoginEvent(BaseModel):
    employee_id: str
    employee_name: str
    session_id: str
    application_name: str
    login_timestamp: datetime
    event_type: Optional[str] = "LOGIN"

class LogoutEvent(BaseModel):
    employee_id: str
    employee_name: Optional[str] = None
    session_id: str
    logout_timestamp: datetime

class HeartbeatEvent(BaseModel):
    employee_id: str
    employee_name: Optional[str] = None
    session_id: str
    current_page: Optional[str] = None
    heartbeat_timestamp: datetime

class SessionOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    session_id: str
    employee_id: str
    application_name: str
    login_timestamp: datetime
    logout_timestamp: Optional[datetime]
    session_duration_seconds: Optional[int]
    last_heartbeat: Optional[datetime]
    session_status: str
