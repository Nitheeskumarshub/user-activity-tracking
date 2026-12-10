import re
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field, field_validator
from sqlalchemy.orm import Session
from database import get_db
from core.config import settings
from core.admin_security import hash_password, verify_password, issue_token, require_admin
from models import AdminUser

router = APIRouter(prefix="/api/admin", tags=["Admin Authentication"])


class LoginInput(BaseModel):
    username: str
    password: str


class CreateUserInput(BaseModel):
    username: str = Field(min_length=3, max_length=80)
    full_name: str = Field(min_length=1, max_length=120)
    password: str = Field(min_length=8, max_length=128)
    # Contact details are optional in the UI, so they must also be optional
    # in the API. Treat blank form values as NULL rather than rejecting creation.
    phone_number: str | None = Field(default=None, min_length=5, max_length=25)
    email_address: str | None = Field(default=None, max_length=254)

    @field_validator("email_address", mode="before")
    @classmethod
    def check_email_address(cls, value):
        if value is None or not str(value).strip():
            return None
        value = str(value).strip().lower()
        if not re.fullmatch(r"[^@\s]+@[^@\s]+\.[^@\s]+", value):
            raise ValueError("Enter a valid email address")
        return value

    @field_validator("username", "full_name", mode="before")
    @classmethod
    def strip_required_text(cls, value):
        return value.strip() if isinstance(value, str) else value

    @field_validator("phone_number", mode="before")
    @classmethod
    def clean_phone_number(cls, value):
        if value is None or not str(value).strip():
            return None
        return str(value).strip()


class ProfilePictureInput(BaseModel):
    # A base64 data URL; limited to approximately 5 MB.
    profile_image: str = Field(min_length=1, max_length=7_000_000)


def _profile_payload(user: AdminUser):
    return {
        "id": user.id,
        "username": user.username,
        "full_name": user.full_name,
        "phone_number": user.phone_number,
        "email_address": user.email_address,
        "profile_image": user.profile_image,
        "is_active": user.is_active,
    }


@router.post("/login")
def login(payload: LoginInput, db: Session = Depends(get_db)):
    # Bootstrap the first administrator from environment configuration.
    user = db.query(AdminUser).filter(AdminUser.username == settings.ADMIN_USERNAME).first()
    if not user:
        user = AdminUser(
            username=settings.ADMIN_USERNAME,
            password_hash=hash_password(settings.ADMIN_PASSWORD),
        )
        db.add(user)
        db.commit()

    user = db.query(AdminUser).filter(
        AdminUser.username == payload.username,
        AdminUser.is_active == True,
    ).first()
    valid = verify_password(payload.password, user.password_hash) if user else False
    if not valid:
        raise HTTPException(status_code=401, detail="Invalid username or password")

    return {
        "access_token": issue_token(user.username),
        "token_type": "bearer",
        **_profile_payload(user),
    }


@router.get("/me")
def current_admin(db: Session = Depends(get_db), admin: str = Depends(require_admin)):
    user = db.query(AdminUser).filter(
        AdminUser.username == admin,
        AdminUser.is_active == True,
    ).first()
    if not user:
        raise HTTPException(status_code=404, detail="Admin account not found")
    return _profile_payload(user)


@router.put("/me/profile-picture")
def update_profile_picture(
    payload: ProfilePictureInput,
    db: Session = Depends(get_db),
    admin: str = Depends(require_admin),
):
    # Accept only common browser image data URLs. Never accept arbitrary HTML/SVG.
    match = re.fullmatch(
        r"data:image/(jpeg|png|webp);base64,([A-Za-z0-9+/]+={0,2})",
        payload.profile_image,
    )
    if not match:
        raise HTTPException(
            status_code=400,
            detail="Upload a JPG, PNG, or WEBP image.",
        )

    import base64
    try:
        image_bytes = base64.b64decode(match.group(2), validate=True)
    except Exception:
        raise HTTPException(status_code=400, detail="Invalid image data.")

    if not image_bytes or len(image_bytes) > 5 * 1024 * 1024:
        raise HTTPException(status_code=400, detail="Image must be smaller than 5 MB.")

    user = db.query(AdminUser).filter(
        AdminUser.username == admin,
        AdminUser.is_active == True,
    ).first()
    if not user:
        raise HTTPException(status_code=404, detail="Admin account not found")

    user.profile_image = payload.profile_image
    db.commit()
    db.refresh(user)
    return _profile_payload(user)


@router.get("/users")
def list_users(db: Session = Depends(get_db), admin: str = Depends(require_admin)):
    return [
        {
            "id": u.id,
            "username": u.username,
            "full_name": u.full_name,
            "phone_number": u.phone_number,
            "email_address": u.email_address,
            "profile_image": u.profile_image,
            "is_active": u.is_active,
            "created_at": u.created_at,
        }
        for u in db.query(AdminUser).order_by(AdminUser.id).all()
    ]


@router.post("/users", status_code=201)
def create_user(
    payload: CreateUserInput,
    db: Session = Depends(get_db),
    admin: str = Depends(require_admin),
):
    if db.query(AdminUser).filter(AdminUser.username == payload.username).first():
        raise HTTPException(status_code=409, detail="Username already exists")
    if db.query(AdminUser).filter(AdminUser.email_address == payload.email_address).first():
        raise HTTPException(status_code=409, detail="Email address already exists")
    user = AdminUser(
        username=payload.username,
        full_name=payload.full_name,
        password_hash=hash_password(payload.password),
        phone_number=payload.phone_number,
        email_address=payload.email_address,
    )
    db.add(user)
    db.commit()
    db.refresh(user)
    return _profile_payload(user)


class ChangePasswordInput(BaseModel):
    new_password: str = Field(min_length=8, max_length=128)


class UpdateAdminInput(BaseModel):
    full_name: str = Field(min_length=1, max_length=120)
    phone_number: str | None = Field(default=None, min_length=5, max_length=25)
    email_address: str | None = Field(default=None, max_length=254)

    @field_validator("email_address", mode="before")
    @classmethod
    def validate_email(cls, value):
        if value is None or not str(value).strip():
            return None
        value = str(value).strip().lower()
        if not re.fullmatch(r"[^@\s]+@[^@\s]+\.[^@\s]+", value):
            raise ValueError("Enter a valid email address")
        return value

    @field_validator("phone_number", mode="before")
    @classmethod
    def validate_phone(cls, value):
        if value is None or not str(value).strip():
            return None
        return str(value).strip()


@router.put("/me/password")
def change_password(
    payload: ChangePasswordInput,
    db: Session = Depends(get_db),
    admin: str = Depends(require_admin),
):
    user = db.query(AdminUser).filter(AdminUser.username == admin, AdminUser.is_active == True).first()
    if not user:
        raise HTTPException(status_code=404, detail="Admin account not found")
    user.password_hash = hash_password(payload.new_password)
    db.commit()
    return {"message": "Password changed successfully. Please sign in again."}


@router.put("/users/{user_id}")
def update_user(
    user_id: int,
    payload: UpdateAdminInput,
    db: Session = Depends(get_db),
    admin: str = Depends(require_admin),
):
    user = db.query(AdminUser).filter(AdminUser.id == user_id).first()
    if not user:
        raise HTTPException(status_code=404, detail="Admin user not found")
    duplicate = db.query(AdminUser).filter(AdminUser.email_address == payload.email_address, AdminUser.id != user_id).first()
    if duplicate:
        raise HTTPException(status_code=409, detail="Email address already exists")
    user.full_name = payload.full_name.strip()
    user.phone_number = payload.phone_number.strip()
    user.email_address = payload.email_address
    db.commit()
    db.refresh(user)
    return _profile_payload(user)


@router.patch("/users/{user_id}/status")
def update_user_status(
    user_id: int,
    payload: dict,
    db: Session = Depends(get_db),
    admin: str = Depends(require_admin),
):
    user = db.query(AdminUser).filter(AdminUser.id == user_id).first()
    if not user:
        raise HTTPException(status_code=404, detail="Admin user not found")
    if not isinstance(payload.get("is_active"), bool):
        raise HTTPException(status_code=400, detail="is_active must be true or false")
    if user.username == admin and payload["is_active"] is False:
        raise HTTPException(status_code=400, detail="You cannot deactivate your own account")
    user.is_active = payload["is_active"]
    db.commit()
    return {"message": "Admin account status updated", "is_active": user.is_active}


@router.get("/system-status")
def system_status(db: Session = Depends(get_db), admin: str = Depends(require_admin)):
    from sqlalchemy import text
    from datetime import datetime, timezone
    db_status = "connected"
    try:
        db.execute(text("SELECT 1"))
    except Exception:
        db_status = "disconnected"
    return {
        "backend": "online",
        "database": db_status,
        "tracking_api": "available" if db_status == "connected" else "degraded",
        "checked_at": datetime.now(timezone.utc).isoformat(),
    }
