import os
import re
import uuid
import shutil
from typing import List

from fastapi import APIRouter, Depends, HTTPException, UploadFile, File, Form, status
from sqlalchemy import func
from sqlalchemy.orm import Session

# Import SQLAlchemy session dependency, models, schemas, and OCR service
from database import get_db
import models
import schemas
from services.ocr_service import perform_ocr_and_parse
from services.trust_score import calculate_trust_score
from services.biometric_service import verify_biometric_match
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from routes.auth import verify_token

security = HTTPBearer(auto_error=False)

router = APIRouter(
    prefix="/api/records",
    tags=["records"]
)

# Define the local directory to store uploaded files
UPLOAD_DIR = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "uploads")
os.makedirs(UPLOAD_DIR, exist_ok=True)


@router.post("/upload-only", status_code=status.HTTP_200_OK)
def upload_only(
    file: UploadFile = File(...),
    latitude: float = Form(None),
    longitude: float = Form(None)
):
    """
    Endpoint to upload a document image without running OCR extraction.
    """
    file_ext = os.path.splitext(file.filename)[1].lower()
    supported_exts = [".jpg", ".jpeg", ".png", ".bmp", ".webp", ".tiff", ".tif"]
    if file_ext not in supported_exts:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Unsupported file format."
        )

    unique_filename = f"{uuid.uuid4()}{file_ext}"
    file_path = os.path.join(UPLOAD_DIR, unique_filename)

    try:
        with open(file_path, "wb") as buffer:
            shutil.copyfileobj(file.file, buffer)
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Failed to save uploaded image: {str(e)}"
        )

    # Stamp image with geolocation and timestamp
    try:
        from services.ocr_service import overlay_timestamp_and_geo
        overlay_timestamp_and_geo(file_path, latitude, longitude)
    except Exception as e:
        print(f"[WATERMARK ERROR] Failed to overlay timestamp/coordinates: {e}")

    return {"image_path": f"uploads/{unique_filename}"}


@router.post("/upload", status_code=status.HTTP_200_OK)
def upload_document(
    file: UploadFile = File(...),
    selfie: UploadFile = File(None),
    latitude: float = Form(None),
    longitude: float = Form(None)
):
    """
    Endpoint to upload a document image and optional selfie.
    Saves the files to disk, runs OCR, performs biometric face matching, and returns the results.
    """
    # 1. Validate file extension
    file_ext = os.path.splitext(file.filename)[1].lower()
    supported_exts = [".jpg", ".jpeg", ".png", ".bmp", ".webp", ".tiff", ".tif"]
    if file_ext not in supported_exts:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=(
                "Unsupported file format. Please upload JPG, JPEG, PNG, BMP, WEBP, or TIFF image."
            )
        )

    # 2. Generate a unique filename using UUID to avoid duplicates
    unique_filename = f"{uuid.uuid4()}{file_ext}"
    file_path = os.path.join(UPLOAD_DIR, unique_filename)

    # 3. Save the uploaded file to the local directory
    try:
        with open(file_path, "wb") as buffer:
            shutil.copyfileobj(file.file, buffer)
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Failed to save uploaded image: {str(e)}"
        )

    # 4. Handle Live Selfie and Biometric Face Verification BEFORE OCR
    relative_selfie_path = None
    biometric_score = None
    biometric_status = "Not Performed"

    if selfie:
        selfie_ext = os.path.splitext(selfie.filename)[1].lower()
        if selfie_ext not in supported_exts:
            if os.path.exists(file_path):
                os.remove(file_path)
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Unsupported selfie file format. Please upload JPG, JPEG, PNG, BMP, WEBP, or TIFF."
            )
        unique_selfie_name = f"selfie_{uuid.uuid4()}{selfie_ext}"
        selfie_path = os.path.join(UPLOAD_DIR, unique_selfie_name)
        try:
            with open(selfie_path, "wb") as buffer:
                shutil.copyfileobj(selfie.file, buffer)
            relative_selfie_path = f"uploads/{unique_selfie_name}"
        except Exception as e:
            if os.path.exists(file_path):
                os.remove(file_path)
            raise HTTPException(
                status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
                detail=f"Failed to save uploaded selfie: {str(e)}"
            )

        # Execute biometric match before running OCR
        try:
            bio_res = verify_biometric_match(file_path, selfie_path)
            biometric_score = bio_res.get("score", 0)
            biometric_status = bio_res.get("status", "Fail")
            biometric_message = bio_res.get("message", "Biometric verification failed.")
        except Exception as e:
            print(f"[BIOMETRIC ERROR] Face comparison failed: {e}")
            biometric_status = "Fail"
            biometric_score = 0
            biometric_message = f"Biometric matching engine error: {str(e)}"

        # Do not block OCR if biometric verification fails (or matches poorly).
        # We record the status as "Fail" and the score, allowing details to be parsed and saved.
        pass

    # 5. Perform OCR and field parsing on the saved image (Only reached if biometric pass or skipped)
    ocr_result = perform_ocr_and_parse(file_path)
    if not ocr_result.get("success", False):
        if os.path.exists(file_path):
            os.remove(file_path)
        if relative_selfie_path:
            full_selfie_path = os.path.join(UPLOAD_DIR, os.path.basename(relative_selfie_path))
            if os.path.exists(full_selfie_path):
                os.remove(full_selfie_path)
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=ocr_result.get("message", "OCR Processing failed")
        )

    # Stamp image with geolocation and timestamp AFTER OCR processing completes
    try:
        from services.ocr_service import overlay_timestamp_and_geo
        overlay_timestamp_and_geo(file_path, latitude, longitude)
    except Exception as e:
        print(f"[WATERMARK ERROR] Failed to overlay timestamp/coordinates: {e}")

    # 6. Return the extracted data along with the relative image path
    relative_image_path = f"uploads/{unique_filename}"

    extracted_data = ocr_result.get("data", {})
    document_type = ocr_result.get("document_type", "unknown")
    type_map = {
        "aadhaar": "Aadhaar",
        "pan": "PAN",
        "voter_id": "Voter ID",
        "driving_licence": "Driving License",
        "unknown": "Unknown"
    }

    return {
        "document_type": type_map.get(document_type, document_type),
        "name": extracted_data.get("full_name", ""),
        "document_number": extracted_data.get("document_number", ""),
        "address": extracted_data.get("address", ""),
        "dob": extracted_data.get("date_of_birth", ""),
        "gender": extracted_data.get("gender", ""),
        "raw_text": ocr_result.get("raw_text", ""),
        "accuracy": ocr_result.get("accuracy", 0),
        "image_path": relative_image_path,
        "is_flagged": ocr_result.get("is_flagged", False),
        "reasons": ocr_result.get("reasons", []),
        "selfie_path": relative_selfie_path,
        "biometric_score": biometric_score,
        "biometric_status": biometric_status
    }


@router.post("/", response_model=schemas.RecordResponse, status_code=status.HTTP_201_CREATED)
def create_record(
    record_in: schemas.RecordCreate, 
    db: Session = Depends(get_db),
    auth: HTTPAuthorizationCredentials = Depends(security)
):
    """
    Endpoint to save a verified OCR record in the database.
    """
    user_id = None
    if auth:
        try:
            token_data = verify_token(auth.credentials)
            user_id = token_data.get("user_id")
        except Exception:
            pass

    # Validate that image_path is present and the file exists on the server
    if not record_in.image_path or not record_in.image_path.strip():
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Document image path is required. You must upload a document."
        )

    image_filename = os.path.basename(record_in.image_path)
    full_image_path = os.path.join(UPLOAD_DIR, image_filename)
    if not os.path.exists(full_image_path):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="The uploaded document image file does not exist on the server. Please upload the file again."
        )

    # Normalize the incoming record values to compare duplicates robustly.
    normalized_document_number = (record_in.document_number or '').strip().upper()
    normalized_name = (record_in.name or '').strip().upper()
    normalized_address = (record_in.address or '').strip().upper()
    normalized_dob = (record_in.age_or_dob or '').strip().upper()
    normalized_gender = (record_in.gender or '').strip().upper()

    # Check for an existing record with the same document type and document number.
    # If document_number is missing, also compare name + DOB + address as a fallback.
    duplicate_query = db.query(models.Record).filter(
        func.upper(models.Record.document_type) == record_in.document_type.strip().upper(),
        func.upper(models.Record.document_number) == normalized_document_number
    )

    duplicate = duplicate_query.first()
    if not duplicate and not normalized_document_number:
        duplicate = db.query(models.Record).filter(
            func.upper(models.Record.name) == normalized_name,
            func.upper(models.Record.age_or_dob) == normalized_dob,
            func.upper(models.Record.address) == normalized_address,
            func.upper(models.Record.document_type) == record_in.document_type.strip().upper()
        ).first()

    if duplicate:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Duplicate record detected. The same document record already exists and was saved."
        )

    # Create the SQLAlchemy model instance
    db_record = models.Record(
        name=record_in.name,
        address=record_in.address,
        age_or_dob=record_in.age_or_dob,
        gender=record_in.gender,
        document_type=record_in.document_type,
        document_number=record_in.document_number,
        image_path=record_in.image_path,
        extracted_text=record_in.extracted_text,
        accuracy=record_in.accuracy,
        is_flagged=record_in.is_flagged,
        flagged_reasons=record_in.flagged_reasons,
        selfie_path=record_in.selfie_path,
        biometric_score=record_in.biometric_score,
        biometric_status=record_in.biometric_status,
        user_id=user_id
    )

    # Save to SQLite
    db.add(db_record)
    db.commit()
    db.refresh(db_record)

    return db_record


@router.get("/", response_model=List[schemas.RecordResponse])
def get_all_records(
    db: Session = Depends(get_db),
    auth: HTTPAuthorizationCredentials = Depends(security)
):
    """
    Endpoint to fetch verification records from the database.
    Returns newest records first. Admin role fetches all; User role fetches only their own records.
    """
    user_id = None
    role = "user"
    if auth:
        try:
            token_data = verify_token(auth.credentials)
            user_id = token_data.get("user_id")
            if user_id:
                user = db.query(models.User).filter(models.User.id == user_id).first()
                if user:
                    role = user.role
        except Exception:
            pass

    if role == "admin":
        records = db.query(models.Record).order_by(models.Record.created_at.desc()).all()
    else:
        if user_id:
            records = db.query(models.Record).filter(models.Record.user_id == user_id).order_by(models.Record.created_at.desc()).all()
        else:
            records = []
    
    # Attach submitter contact info and trust score breakdown
    for r in records:
        if r.user_id:
            user = db.query(models.User).filter(models.User.id == r.user_id).first()
            r.submitter_contact = user.phone_number if user else "N/A"
        else:
            r.submitter_contact = "N/A"
        r.ai_trust_score = calculate_trust_score(r, db)
            
    return records


@router.get("/stats/summary")
def get_stats_summary(
    db: Session = Depends(get_db),
    auth: HTTPAuthorizationCredentials = Depends(security)
):
    """
    Endpoint to get document statistics summary. Admin role fetches system-wide counts; User role fetches individual counts.
    """
    user_id = None
    role = "user"
    if auth:
        try:
            token_data = verify_token(auth.credentials)
            user_id = token_data.get("user_id")
            if user_id:
                user = db.query(models.User).filter(models.User.id == user_id).first()
                if user:
                    role = user.role
        except Exception:
            pass

    if role == "admin":
        total_docs = db.query(models.Record).count()
        verified_docs = db.query(models.Record).filter(models.Record.status == "Verified").count()
        pending_docs = db.query(models.Record).filter(models.Record.status == "Pending").count()
        rejected_docs = db.query(models.Record).filter(models.Record.status == "Rejected").count()
    else:
        if user_id:
            total_docs = db.query(models.Record).filter(models.Record.user_id == user_id).count()
            verified_docs = db.query(models.Record).filter(models.Record.user_id == user_id, models.Record.status == "Verified").count()
            pending_docs = db.query(models.Record).filter(models.Record.user_id == user_id, models.Record.status == "Pending").count()
            rejected_docs = db.query(models.Record).filter(models.Record.user_id == user_id, models.Record.status == "Rejected").count()
        else:
            total_docs = verified_docs = pending_docs = rejected_docs = 0

    total_users = db.query(models.User).count()
    
    return {
        "total_documents": total_docs,
        "verified_documents": verified_docs,
        "pending_documents": pending_docs,
        "rejected_documents": rejected_docs,
        "total_users": total_users,
        "total_uploads": total_docs,
        "total_verifications": verified_docs + rejected_docs,
        "pending_verifications": pending_docs
    }


@router.get("/{record_id}", response_model=schemas.RecordResponse)
def get_record_by_id(record_id: int, db: Session = Depends(get_db)):
    """
    Endpoint to fetch a specific record details by ID.
    """
    record = db.query(models.Record).filter(models.Record.id == record_id).first()
    if not record:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Record with ID {record_id} does not exist."
        )
        
    if record.user_id:
        user = db.query(models.User).filter(models.User.id == record.user_id).first()
        record.submitter_contact = user.phone_number if user else "N/A"
    else:
        record.submitter_contact = "N/A"
        
    record.ai_trust_score = calculate_trust_score(record, db)
    return record


@router.put("/{record_id}", response_model=schemas.RecordResponse)
def update_record_details(record_id: int, record_in: schemas.RecordCreate, db: Session = Depends(get_db)):
    """
    Endpoint to update/modify an existing record in the database.
    """
    record = db.query(models.Record).filter(models.Record.id == record_id).first()
    if not record:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Record with ID {record_id} does not exist."
        )
    
    record.name = record_in.name
    record.address = record_in.address
    record.age_or_dob = record_in.age_or_dob
    record.gender = record_in.gender
    record.document_type = record_in.document_type
    record.document_number = record_in.document_number
    record.image_path = record_in.image_path
    record.extracted_text = record_in.extracted_text
    record.accuracy = record_in.accuracy
    record.is_flagged = record_in.is_flagged
    record.flagged_reasons = record_in.flagged_reasons
    record.selfie_path = record_in.selfie_path
    record.biometric_score = record_in.biometric_score
    record.biometric_status = record_in.biometric_status
    if record_in.status:
        record.status = record_in.status

    db.commit()
    db.refresh(record)
    record.ai_trust_score = calculate_trust_score(record, db)
    return record


@router.put("/{record_id}/status", response_model=schemas.RecordResponse)
def update_record_status(record_id: int, status_update: dict, db: Session = Depends(get_db)):
    """
    Endpoint to update the verification status of a document (e.g. Approve or Reject).
    """
    record = db.query(models.Record).filter(models.Record.id == record_id).first()
    if not record:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Record with ID {record_id} does not exist."
        )
    
    new_status = status_update.get("status")
    if new_status not in ["Pending", "Verified", "Rejected", "Returned"]:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid status. Must be 'Pending', 'Verified', 'Rejected', or 'Returned'."
        )
        
    record.status = new_status
    if "remarks" in status_update:
        record.remarks = status_update.get("remarks")
        
    db.commit()
    db.refresh(record)
    record.ai_trust_score = calculate_trust_score(record, db)
    return record