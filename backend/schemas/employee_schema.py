from pydantic import BaseModel, ConfigDict

class EmployeeOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    employee_id: str
    employee_name: str
