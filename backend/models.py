import datetime
from sqlalchemy import Column, Integer, String, Text, DateTime, Boolean
from database import Base

class User(Base):
    """
    SQLAlchemy ORM Model representing the 'users' database table.
    This stores user authentication credentials with phone number and role.
    """
    __tablename__ = "users"

    id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    phone_number = Column(String, unique=True, nullable=False, index=True)
    password_hash = Column(String, nullable=False)
    role = Column(String, default="user", nullable=False)
    first_name = Column(String, nullable=True)
    last_name = Column(String, nullable=True)
    email = Column(String, nullable=True, index=True)
    address = Column(Text, nullable=True)
    profile_image = Column(String, nullable=True)
    reward_points = Column(Integer, default=0, nullable=False)
    verification_status = Column(String, default="Pending", nullable=False)
    created_at = Column(DateTime, default=datetime.datetime.utcnow)


class Record(Base):
    """
    SQLAlchemy ORM Model representing the 'records' database table.
    This holds the OCR-extracted and user-verified details of the documents.
    """
    __tablename__ = "records"

    id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    name = Column(String, nullable=True)
    address = Column(Text, nullable=True)
    age_or_dob = Column(String, nullable=True)
    document_type = Column(String, nullable=False)
    document_number = Column(String, nullable=False)
    gender = Column(String, nullable=True)
    image_path = Column(String, nullable=False)
    extracted_text = Column(Text, nullable=False)
    status = Column(String, default="Pending", nullable=False)
    accuracy = Column(Integer, nullable=True)
    remarks = Column(Text, nullable=True)
    is_flagged = Column(Boolean, default=False, nullable=True)
    flagged_reasons = Column(Text, nullable=True)
    selfie_path = Column(String, nullable=True)
    biometric_score = Column(Integer, nullable=True)
    biometric_status = Column(String, default="Not Performed", nullable=True)
    user_id = Column(Integer, index=True, nullable=True) # Linked to submitter
    created_at = Column(DateTime, default=datetime.datetime.utcnow)

