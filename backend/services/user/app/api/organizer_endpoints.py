from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from backend.shared.security import internal
from sqlalchemy.orm import Session
from app.db.session import get_db
from app.models.organizer_profile import OrganizerProfile, VerificationStatus
from app.schemas.organizer_schemas import OrganizerProfileCreate, OrganizerProfileOut, PublicOrganizerProfile
from uuid import UUID

router = APIRouter(prefix="/users", tags=["Organizer"])


class VerificationDecision(BaseModel):
    verification_status: VerificationStatus


# Internal only: the gateway never forwards `internal/` paths on the user service
# (they fail its own-profile check). The event service reads this before letting
# an event go public; an operator sets it with backend/scripts/review_organizer.py.
@router.get("/internal/organizers", dependencies=[Depends(internal)])
def organizers_for_review(status: VerificationStatus = VerificationStatus.PENDING, db: Session = Depends(get_db)):
    profiles = db.query(OrganizerProfile).filter(OrganizerProfile.verification_status == status).all()
    return [{"user_id": str(p.user_id), "full_name": p.full_name, "company_name": p.company_name,
             "company_email": p.company_email, "company_website": p.company_website, "country": p.country,
             "registration_number": p.registration_number, "verification_status": p.verification_status.value}
            for p in profiles]


@router.get("/internal/{user_id}/organizer/verification", dependencies=[Depends(internal)])
def organizer_verification(user_id: UUID, db: Session = Depends(get_db)):
    profile = db.query(OrganizerProfile).filter(OrganizerProfile.user_id == user_id).first()
    if not profile:
        raise HTTPException(status_code=404, detail="Organizer profile not found")
    return {"user_id": str(user_id), "verification_status": profile.verification_status.value}


@router.put("/internal/{user_id}/organizer/verification", dependencies=[Depends(internal)])
def review_organizer(user_id: UUID, decision: VerificationDecision, db: Session = Depends(get_db)):
    profile = db.query(OrganizerProfile).filter(OrganizerProfile.user_id == user_id).first()
    if not profile:
        raise HTTPException(status_code=404, detail="Organizer profile not found")
    profile.verification_status = decision.verification_status
    db.commit()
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
        name=profile.company_name.strip() or profile.full_name.strip(),
        verification_status=profile.verification_status,
    )
