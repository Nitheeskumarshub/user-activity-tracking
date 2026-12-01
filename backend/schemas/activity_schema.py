from datetime import datetime
from typing import Optional
from pydantic import BaseModel, ConfigDict


class PageEntryEvent(BaseModel):
    page_visit_id: str
    session_id: str
    employee_id: str
    employee_name: Optional[str] = None
    application_name: str
    page_name: str
    page_url: str
    entry_timestamp: datetime


class PageExitEvent(BaseModel):
    page_visit_id: str
    session_id: str
    employee_id: str
    employee_name: Optional[str] = None
    application_name: str
    page_name: str
    page_url: str
    exit_timestamp: datetime
    page_duration_seconds: Optional[int] = None
    active_duration_seconds: Optional[int] = None


class PageActivityOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    page_visit_id: str
    session_id: str
    employee_id: str
    employee_name: Optional[str] = None
    application_name: str
    page_name: str
    page_url: str
    entry_timestamp: datetime
    exit_timestamp: Optional[datetime]
    page_duration_seconds: Optional[int]
    active_duration_seconds: Optional[int]
