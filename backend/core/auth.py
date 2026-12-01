from fastapi import Header, Query, HTTPException
from core.config import settings

async def verify_tracking_auth(
    x_tracking_key: str = Header(default=None, alias="X-Tracking-Key"),
    api_key: str = Query(default=None),
):
    # if not settings.TRACKING_API_KEY:
    #     return True
    # provided = x_tracking_key or api_key
    # if provided != settings.TRACKING_API_KEY:
    #     raise HTTPException(status_code=401, detail="Invalid tracking API key")
    return True
