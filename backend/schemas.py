from datetime import datetime
from typing import Optional
from pydantic import BaseModel, ConfigDict


# ==================== AUTH SCHEMAS ====================

class UserRegister(BaseModel):
    phone_number: str
    password: str


class UserLogin(BaseModel):
    phone_number: str
    password: str


class TokenResponse(BaseModel):
    access_token: str
    token_type: str
    user_id: int


class UserUpdate(BaseModel):
    first_name: Optional[str] = None
    last_name: Optional[str] = None
    email: Optional[str] = None
    phone_number: Optional[str] = None
    address: Optional[str] = None
    profile_image: Optional[str] = None
    reward_points: Optional[int] = None
    verification_status: Optional[str] = None
    role: Optional[str] = None


class UserResponse(BaseModel):
    id: int
    phone_number: str
    role: str
    first_name: Optional[str] = None
    last_name: Optional[str] = None
    email: Optional[str] = None
    address: Optional[str] = None
    profile_image: Optional[str] = None
    reward_points: Optional[int] = 0
    verification_status: Optional[str] = "Pending"
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)


# ==================== RECORD SCHEMAS ====================

# 1. Base schema representing core OCR fields
class RecordBase(BaseModel):
    name: Optional[str] = None
    address: Optional[str] = None
    age_or_dob: Optional[str] = None
    gender: Optional[str] = None
    document_type: str
    document_number: str
    accuracy: Optional[int] = None
    remarks: Optional[str] = None
    is_flagged: Optional[bool] = False
    flagged_reasons: Optional[str] = None
    selfie_path: Optional[str] = None
    biometric_score: Optional[int] = None
    biometric_status: Optional[str] = "Not Performed"

# 2. Schema used to create a new database record
class RecordCreate(RecordBase):
    image_path: str
    extracted_text: str
    status: Optional[str] = "Pending"

# 3. Schema used to serialize a record returned from the database
class RecordResponse(RecordBase):
    id: int
    image_path: str
    extracted_text: str
    status: str
    user_id: Optional[int] = None
    submitter_contact: Optional[str] = None
    ai_trust_score: Optional[dict] = None
    created_at: datetime

    # Pydantic v2 configuration to allow ORM model reading
    model_config = ConfigDict(from_attributes=True)

# 4. Schema representing the immediate output of the OCR processing service
class OCRResponse(BaseModel):
    document_type: str
    name: Optional[str] = None
    document_number: str
    address: Optional[str] = None
    dob: Optional[str] = None
    gender: Optional[str] = None
    raw_text: str
    accuracy: Optional[int] = None
    is_flagged: Optional[bool] = False
    reasons: Optional[list[str]] = None
