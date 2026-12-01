import base64, hashlib, hmac, json, os, time
from fastapi import Header, HTTPException
from core.config import settings


def hash_password(password: str) -> str:
    salt = os.urandom(16)
    digest = hashlib.pbkdf2_hmac("sha256", password.encode(), salt, 310000)
    return base64.b64encode(salt).decode() + "$" + base64.b64encode(digest).decode()


def verify_password(password: str, stored: str) -> bool:
    try:
        salt_b64, digest_b64 = stored.split("$", 1)
        salt = base64.b64decode(salt_b64)
        expected = base64.b64decode(digest_b64)
        actual = hashlib.pbkdf2_hmac("sha256", password.encode(), salt, 310000)
        return hmac.compare_digest(actual, expected)
    except Exception:
        return False


def issue_token(username: str) -> str:
    payload = {"sub": username, "exp": int(time.time()) + settings.ADMIN_TOKEN_HOURS * 3600}
    body = base64.urlsafe_b64encode(json.dumps(payload, separators=(",", ":")).encode()).rstrip(b"=")
    secret = settings.ADMIN_TOKEN_SECRET.encode()
    sig = hmac.new(secret, body, hashlib.sha256).digest()
    return body.decode() + "." + base64.urlsafe_b64encode(sig).rstrip(b"=").decode()


def verify_token(token: str) -> str:
    try:
        body, sig = token.split(".", 1)
        expected = hmac.new(settings.ADMIN_TOKEN_SECRET.encode(), body.encode(), hashlib.sha256).digest()
        supplied = base64.urlsafe_b64decode(sig + "=" * (-len(sig) % 4))
        if not hmac.compare_digest(expected, supplied): raise ValueError()
        payload = json.loads(base64.urlsafe_b64decode(body + "=" * (-len(body) % 4)))
        if payload["exp"] < int(time.time()): raise ValueError()
        return payload["sub"]
    except Exception:
        raise HTTPException(status_code=401, detail="Admin login required")


def require_admin(authorization: str = Header(default="")) -> str:
    if not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Admin login required")
    username = verify_token(authorization[7:])
    # Re-check the database on every protected request so deactivated admins
    # cannot continue using an existing access token.
    from database import SessionLocal
    from models import AdminUser
    db = SessionLocal()
    try:
        active_user = db.query(AdminUser.id).filter(
            AdminUser.username == username,
            AdminUser.is_active == True,
        ).first()
        if not active_user:
            raise HTTPException(status_code=401, detail="Admin account is inactive or no longer exists")
    finally:
        db.close()
    return username
