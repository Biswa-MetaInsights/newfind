from access import authorize, principal, verified_principal
from uuid import UUID
import httpx
import logging
from fastapi import FastAPI, Request, Response, HTTPException, status, Depends
from fastapi.middleware.cors import CORSMiddleware
from slowapi import Limiter, _rate_limit_exceeded_handler
from slowapi.util import get_remote_address
from slowapi.errors import RateLimitExceeded
import uvicorn
import os
from typing import Dict

# Setup Logging & Rate Limiting
logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

def rate_key(request: Request):
    try:
        return 'user:' + principal(request)['sub']
    except HTTPException:
        return 'ip:' + get_remote_address(request)

limiter = Limiter(key_func=rate_key)
# The interactive docs and schema map every route for an attacker (issue #39).
# Off unless explicitly enabled, e.g. GATEWAY_DOCS=1 on a local stack.
_docs = os.getenv("GATEWAY_DOCS", "").lower() in {"1", "true", "yes"}
app = FastAPI(title="NewFind API Gateway", version="1.0.0",
              docs_url="/docs" if _docs else None, redoc_url="/redoc" if _docs else None,
              openapi_url="/openapi.json" if _docs else None)
app.state.limiter = limiter
app.add_exception_handler(RateLimitExceeded, _rate_limit_exceeded_handler)

# CORS Policy (Global entry point)
app.add_middleware(
    CORSMiddleware,
    allow_origins=[origin.strip() for origin in os.getenv("CORS_ALLOWED_ORIGINS", "http://localhost:3000").split(",") if origin.strip()],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Service Map (Internal Docker bridge addresses if using Docker)
SERVICE_MAP: Dict[str, str] = {
    "auth": "http://auth:8001/auth",
    "user": "http://user:8002/users",
    "event": "http://event:8003/events",
    "ticket": "http://ticketing:8004/tickets",
    "ticketing": "http://ticketing:8004/tickets",
    "payment": "http://payment:8005/payments",
    "notification": "http://notification:8006/notifications",
    "chat": "http://chat:8007/chat",
    "recommendation": "http://recommendation:8008/recommendations",
    "review": "http://review:8009/reviews",
    "community": "http://user:8002/users/communities",
}

# Allow isolated test endpoints without changing production defaults.
SERVICE_MAP = {name: os.getenv(f"BACKEND_{name.upper()}_URL", url) for name, url in SERVICE_MAP.items()}

# Shared HTTP Client for Proxying
client = httpx.AsyncClient()

@app.on_event("shutdown")
async def shutdown_event():
    await client.aclose()

@app.api_route("/{service_name}", methods=["GET", "POST", "PUT", "DELETE", "PATCH"])
@app.api_route("/{service_name}/{path:path}", methods=["GET", "POST", "PUT", "DELETE", "PATCH"])
@limiter.limit(os.getenv("API_RATE_LIMIT", "120/minute")) # Global Rate Limit
async def gateway_proxy(request: Request, service_name: str, path: str = ""):
    """
    Standardized Proxy Gateway.
    Routes incoming /service/path requests to internal internal_service_url/path.
    """
    if service_name not in SERVICE_MAP:
        raise HTTPException(status_code=404, detail=f"Service '{service_name}' not found.")

    await authorize(request, service_name, path, client)

    target_url = f"{SERVICE_MAP[service_name]}/{path}"
    
    # 1. Forward original query parameters
    params = list(request.query_params.multi_items())
    
    # 2. Forward original body
    body = await request.body()
    
    # 3. Forward original headers (excluding internal proxy headers)
    headers = dict(request.headers)
    headers.pop("host", None)
    headers.pop("content-length", None)
    headers.pop("x-internal-key", None)
    headers["accept-encoding"] = "identity"

    try:
        response = await client.request(
            method=request.method,
            url=target_url,
            params=params,
            content=body,
            headers=headers,
            timeout=30.0
        )
        
        if service_name == "event" and request.method == "GET" and response.status_code == 200:
            try:
                UUID(path.strip("/"))
            except ValueError:
                pass
            else:
                event = response.json()
                if event.get("status") == "draft" or event.get("visibility") == "private":
                    viewer=await verified_principal(request,client)
                    if event.get("organizer_id")!=viewer['sub']:raise HTTPException(403,"Private event")

        # Return matched response to the client
        return Response(
            content=response.content,
            status_code=response.status_code,
            headers={k: v for k, v in response.headers.items() if k.lower() not in {"content-encoding", "content-length", "transfer-encoding", "connection", "access-control-allow-origin", "access-control-allow-credentials"}}
        )

    # Must precede the RequestError handler below — TimeoutException is a subclass
    # of RequestError, so catching only the base class reports a slow-but-healthy
    # service as an unreachable one, which is what happened with /ingest-city.
    except httpx.TimeoutException as e:
        logger.error(f"Timeout proxying to {target_url}: {e}")
        raise HTTPException(
            status_code=status.HTTP_504_GATEWAY_TIMEOUT,
            detail=f"Internal service {service_name} timed out after 30s."
        )

    except httpx.RequestError as e:
        logger.error(f"Error proxying to {target_url}: {e}")
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=f"Internal service {service_name} is unreachable."
        )

@app.get("/")
def health_check():
    return {"status": "ok", "message": "API Gateway is operational."}

if __name__ == "__main__":
    uvicorn.run("main:app", host="0.0.0.0", port=8000, reload=True)
