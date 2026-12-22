"""Admin console helpers shared by the services that expose `/admin/*` routes.

Three rules every admin action follows:
  1. The gateway re-checks the admin role against the auth database on every
     `/admin/*` call (gateway/access.py); `admin()` below is each service's own
     second check of the token.
  2. Every change carries a written reason (`Justified`), at least 10 characters.
  3. Every change is written to the audit log in the user service. If the log
     can't be written the change is rolled back: nothing happens unrecorded.
"""
import os
from typing import Any, Optional

import httpx
from fastapi import Depends, HTTPException
from pydantic import BaseModel, Field, field_validator

from backend.shared.security import identity

REASON_MIN = 10


def admin(claims=Depends(identity)):
    if claims.get("role") != "admin":
        raise HTTPException(403, "Admin access required")
    return claims


class Justified(BaseModel):
    reason: str = Field(max_length=1000)

    @field_validator("reason")
    @classmethod
    def explain(cls, value: str) -> str:
        value = " ".join(value.split())
        if len(value) < REASON_MIN:
            raise ValueError(f"Give a reason of at least {REASON_MIN} characters")
        return value


def record(claims: dict, action: str, target_type: str, target_id: str, reason: str,
           details: Optional[dict[str, Any]] = None) -> None:
    """Write one audit entry. Raises 503 when the log is unreachable — callers
    must call this BEFORE committing their change, so a failure rolls it back."""
    entry = {"actor_id": claims["sub"], "actor_email": claims.get("email", ""), "action": action,
             "target_type": target_type, "target_id": str(target_id), "reason": reason,
             "details": details or {}}
    try:
        response = httpx.post(os.environ["USER_SERVICE_URL"] + "/users/internal/audit", json=entry,
                              headers={"X-Internal-Key": os.environ["INTERNAL_API_KEY"]}, timeout=8)
        response.raise_for_status()
    except (httpx.HTTPError, KeyError):
        raise HTTPException(503, "The audit log is unavailable, so nothing was changed. Try again shortly.")
