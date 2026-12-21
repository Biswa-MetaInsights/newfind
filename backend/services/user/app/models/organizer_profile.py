from sqlalchemy.types import Uuid
from sqlalchemy import Column, String, Enum
import uuid
import enum
from sqlalchemy.ext.declarative import declarative_base

Base = declarative_base()

class VerificationStatus(str, enum.Enum):
    UNVERIFIED = "unverified"
    PENDING = "pending"
    VERIFIED = "verified"

class OrganizerProfile(Base):
    __tablename__ = "organizer_profiles"

    id = Column(Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4)
    user_id = Column(Uuid(as_uuid=True), unique=True, index=True, nullable=False)
    full_name = Column(String(300), nullable=False)
    company_name = Column(String(300), nullable=False)
    company_address = Column(String(500), nullable=False)
    company_email = Column(String(255), nullable=False)
    contact_email = Column(String(255), nullable=False)
    company_website = Column(String(500), nullable=True)
    country = Column(String(100), nullable=False)
    registration_number = Column(String(100), nullable=False)
    # Payout details. 34 is the IBAN maximum; 64 leaves room for a longer
    # domestic format without another migration.
    bank_name = Column(String(200), nullable=False, default="")
    bank_account_number = Column(String(64), nullable=False, default="")
    verification_status = Column(Enum(VerificationStatus), default=VerificationStatus.PENDING, nullable=False)
    # The company name an admin last approved. The public organiser name comes
    # from here, so editing the profile after approval cannot rename live events
    # to an unreviewed brand. Set on approval only.
    verified_name = Column(String(300), nullable=True)

    def __repr__(self):
        return f"<OrganizerProfile(company='{self.company_name}', status='{self.verification_status}')>"
