import uvicorn
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from app.api.admin_endpoints import router as admin_router
from app.api.user_endpoints import router as user_router
from app.api.assets import router as asset_router
from app.api.organizer_endpoints import router as organizer_router
from app.api.community_endpoints import router as community_router
from app.db.session import engine
from app.models.user_profile import Base as UserBase
from app.models.organizer_profile import Base as OrganizerBase
from app.models.community import Base as CommunityBase
from app.models.admin import Base as AdminBase
from app.core.config import settings

# Initialize database tables
UserBase.metadata.create_all(bind=engine)
OrganizerBase.metadata.create_all(bind=engine)
from app.db.migrations import migrate_organizer_contact_email
migrate_organizer_contact_email(engine)
CommunityBase.metadata.create_all(bind=engine)
AdminBase.metadata.create_all(bind=engine)
from backend.shared.migrations import add_columns
add_columns(engine, 'communities', {'location': "JSON NOT NULL DEFAULT '{}'"})
add_columns(engine, 'organizer_profiles', {'verified_name': 'VARCHAR(300)'})
# Organisers approved before verified_name existed keep the name they were approved under.
from sqlalchemy import text as _sql
with engine.begin() as _connection:
    _connection.execute(_sql("UPDATE organizer_profiles SET verified_name = company_name "
                             "WHERE verified_name IS NULL AND verification_status = 'VERIFIED'"))

app = FastAPI(
    title=settings.SERVICE_NAME,
    description="User Profile & Preferences Management for Biswa Event Platform",
    version="1.0.0",
    docs_url="/docs" if settings.DEBUG else None,
)

# CORS middleware for Flutter Web interaction
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"], # In production, restrict to specific domains
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Include routers. Admin first: its fixed paths (/users/content, /users/admin/…)
# must win over the /users/{user_id} routes below.
app.include_router(admin_router)
app.include_router(asset_router)
app.include_router(user_router)
app.include_router(organizer_router)
app.include_router(community_router)

@app.get("/")
def health_check():
    return {"status": "ok", "service": settings.SERVICE_NAME}

if __name__ == "__main__":
    uvicorn.run(
        "main:app",
        host="0.0.0.0",
        port=8002,
        reload=settings.DEBUG
    )
