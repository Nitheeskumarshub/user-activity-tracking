import os
from dotenv import load_dotenv

load_dotenv()

class Settings:
    DATABASE_URL: str = os.getenv(
        "DATABASE_URL",
        "postgresql+psycopg2://postgres:postgres@localhost:5432/employee_activity_tracking",
    )
    TRACKING_API_KEY: str = os.getenv("TRACKING_API_KEY", "")
    ADMIN_USERNAME: str = os.getenv("ADMIN_USERNAME", "Manikandan")
    ADMIN_PASSWORD: str = os.getenv("ADMIN_PASSWORD", "manikandan@123")
    ADMIN_TOKEN_SECRET: str = os.getenv("ADMIN_TOKEN_SECRET", "CHANGE_THIS_TO_A_LONG_RANDOM_SECRET")
    ADMIN_TOKEN_HOURS: int = int(os.getenv("ADMIN_TOKEN_HOURS", "8"))
    HEARTBEAT_TIMEOUT_SECONDS: int = int(os.getenv("HEARTBEAT_TIMEOUT_SECONDS", "120"))
    SESSION_EXPIRY_CHECK_INTERVAL: int = int(os.getenv("SESSION_EXPIRY_CHECK_INTERVAL", "30"))
    CORS_ORIGINS: list = [o.strip() for o in os.getenv("CORS_ORIGINS", "*").split(",") if o.strip()]
    APP_TIMEZONE: str = os.getenv("APP_TIMEZONE", "Asia/Kolkata")

settings = Settings()
