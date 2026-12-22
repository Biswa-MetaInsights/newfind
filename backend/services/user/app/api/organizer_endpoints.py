from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from typing import List, Literal
from backend.shared.security import internal
from backend.shared.admin import Justified, admin
from app.api.admin_endpoints import log
from sqlalchemy.orm import Session
from app.db.session import get_db
from app.models.organizer_profile import OrganizerProfile, VerificationStatus
from app.schemas.organizer_schemas import OrganizerProfileCreate, OrganizerProfileOut, PublicOrganizerProfile
from uuid import UUID

router = APIRouter(prefix="/users", tags=["Organizer"])


class VerificationDecision(BaseModel):
    verification_status: VerificationStatus




def public_name(profile):
    """The approved name once a profile has been reviewed, never a later edit."""
    return (profile.verified_name or "").strip() or profile.company_name.strip() or profile.full_name.strip()


def review_queue(status: VerificationStatus, db: Session):
    return db.query(OrganizerProfile).filter(OrganizerProfile.verification_status == status) \
        .order_by(OrganizerProfile.company_name).all()


def set_verification(user_id: UUID, status: VerificationStatus, db: Session):
    profile = db.query(OrganizerProfile).filter(OrganizerProfile.user_id == user_id).first()
    if not profile:
        raise HTTPException(status_code=404, detail="Organizer profile not found")
    profile.verification_status = status
    if status == VerificationStatus.VERIFIED:
        profile.verified_name = profile.company_name.strip() or profile.full_name.strip()
    db.commit()
    db.refresh(profile)
    return profile


class AdminDecision(Justified):
    verification_status: Literal["verified", "unverified"]


# Admin approval page (/admin/organizers). Reached through the gateway's admin check.
@router.get("/admin/organizers", response_model=List[OrganizerProfileOut], dependencies=[Depends(admin)])
def admin_organizers(status: VerificationStatus = VerificationStatus.PENDING, db: Session = Depends(get_db)):
    return review_queue(status, db)


@router.put("/admin/organizers/{user_id}", response_model=OrganizerProfileOut)
def admin_review_organizer(user_id: UUID, decision: AdminDecision, claims=Depends(admin), db: Session = Depends(get_db)):
    profile = db.query(OrganizerProfile).filter(OrganizerProfile.user_id == user_id).first()
    if profile:
        action = "organizer.approve" if decision.verification_status == "verified" else "organizer.revoke"
        log(db, claims, action, "organizer", user_id, decision.reason,
            {"company_name": profile.company_name, "from": profile.verification_status.value})
    return set_verification(user_id, VerificationStatus(decision.verification_status), db)


# Internal only: the gateway never forwards `internal/` paths on the user service
# (they fail its own-profile check). The event service reads this before letting
# an event go public; an operator sets it with backend/scripts/review_organizer.py.
@router.get("/internal/organizers", response_model=List[OrganizerProfileOut], dependencies=[Depends(internal)])
def organizers_for_review(status: VerificationStatus = VerificationStatus.PENDING, db: Session = Depends(get_db)):
    return review_queue(status, db)


@router.get("/internal/{user_id}/organizer/verification", dependencies=[Depends(internal)])
def organizer_verification(user_id: UUID, db: Session = Depends(get_db)):
    profile = db.query(OrganizerProfile).filter(OrganizerProfile.user_id == user_id).first()
    if not profile:
        raise HTTPException(status_code=404, detail="Organizer profile not found")
    return {"user_id": str(user_id), "verification_status": profile.verification_status.value}


@router.put("/internal/{user_id}/organizer/verification", dependencies=[Depends(internal)])
def review_organizer(user_id: UUID, decision: VerificationDecision, db: Session = Depends(get_db)):
    profile = set_verification(user_id, decision.verification_status, db)
    return {"user_id": str(user_id), "verification_status": profile.verification_status.value}


@router.post("/{user_id}/organizer", response_model=OrganizerProfileOut, status_code=201)
def submit_organizer_profile(user_id: UUID, data: OrganizerProfileCreate, db: Session = Depends(get_db)):
    data = data.model_copy(update={"contact_email": data.contact_email or data.company_email})
    existing = db.query(OrganizerProfile).filter(OrganizerProfile.user_id == user_id).first()
    if existing:
        # Allow re-submission to update details
        for field, value in data.model_dump().items():
            setattr(existing, field, value)
        existing.verification_status = VerificationStatus.PENDING
        db.commit()
        db.refresh(existing)
        return existing

    profile = OrganizerProfile(
        user_id=user_id,
        verification_status=VerificationStatus.PENDING,
        **data.model_dump(),
    )
    db.add(profile)
    db.commit()
    db.refresh(profile)
    return profile

@router.get("/{user_id}/organizer", response_model=OrganizerProfileOut)
def get_organizer_profile(user_id: UUID, db: Session = Depends(get_db)):
    profile = db.query(OrganizerProfile).filter(OrganizerProfile.user_id == user_id).first()
    if not profile:
        raise HTTPException(status_code=404, detail="Organizer profile not found")
    return profile


@router.get("/{user_id}/organizer/public", response_model=PublicOrganizerProfile)
def get_public_organizer_profile(user_id: UUID, db: Session = Depends(get_db)):
    profile = db.query(OrganizerProfile).filter(OrganizerProfile.user_id == user_id).first()
    if not profile:
        raise HTTPException(status_code=404, detail="Organizer profile not found")
    return PublicOrganizerProfile(
        user_id=profile.user_id,
        name=public_name(profile),
        verification_status=profile.verification_status,
    )
