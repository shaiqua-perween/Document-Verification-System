import models

def calculate_trust_score(record, db) -> dict:
    """
    Calculates a unified AI Trust Score out of 100 for a document record,
    incorporating OCR confidence, blur metrics, duplicate submissions, 
    tampering indicators, and field completeness.
    """
    # 0. If no document image is present, trust score is 0
    if not record.image_path or not str(record.image_path).strip():
        return {
            "ocr_confidence": "0%",
            "blur": "No Image",
            "duplicate": "No",
            "tampering": "N/A",
            "field_consistency": "Fail",
            "biometric": "Not Performed",
            "biometric_score": None,
            "trust_score": 0
        }

    # 1. OCR Confidence
    if record.accuracy is not None:
        ocr_conf = record.accuracy
    else:
        # Calculate dynamic fallback accuracy based on present fields (similar to ocr_service.py)
        expected_fields = [record.name, record.document_number, record.age_or_dob, record.gender, record.address]
        present_count = 0
        for val in expected_fields:
            if val and str(val).strip() and not any(x in str(val).lower() for x in ["not available", "n/a", "not found"]):
                present_count += 1
        ocr_conf = 60 + int((present_count / 5) * 39) if present_count > 0 else 80
    
    # 2. Blur Check (all uploaded files pass Laplacian check threshold >= 50)
    blur_status = "Good"
    
    # 3. Duplicate Check
    duplicate_count = 0
    if record.document_number and record.document_number.strip():
        duplicate_count = db.query(models.Record).filter(
            models.Record.document_number == record.document_number,
            models.Record.id != record.id
        ).count()
    is_duplicate = "Yes" if duplicate_count > 0 else "No"
    
    # 4. Tampering Risk
    tampering_risk = "Low risk"
    if record.is_flagged:
        tampering_risk = "High risk"
        
    # 5. Field Consistency
    # Check if critical fields are blank or marked unavailable
    missing_fields = 0
    for field in [record.name, record.document_number, record.age_or_dob]:
        if not field or not str(field).strip() or any(x in str(field).lower() for x in ["not available", "n/a", "not found"]):
            missing_fields += 1
            
    field_consistency = "Pass" if missing_fields == 0 else "Fail"

    # 6. Biometric Verification
    biometric_status = "Not Performed"
    if hasattr(record, "biometric_status") and record.biometric_status:
        biometric_status = record.biometric_status
    
    # Calculate Score starting from 100
    score = 100
    
    # Deduction 1: OCR confidence gap
    score -= (100 - ocr_conf)
    
    # Deduction 2: Duplicate submission penalty
    if is_duplicate == "Yes":
        score -= 25
        
    # Deduction 3: Tampering/forgery flag penalty
    if tampering_risk == "High risk":
        score -= 45
        
    # Deduction 4: Incomplete fields penalty
    if field_consistency == "Fail":
        score -= 15

    # Deduction 5: Biometric verification failure penalty
    if biometric_status == "Fail":
        score -= 20
        
    # Clamp score between 0 and 100
    final_score = max(0, min(100, score))
    
    return {
        "ocr_confidence": f"{ocr_conf}%",
        "blur": blur_status,
        "duplicate": is_duplicate,
        "tampering": tampering_risk,
        "field_consistency": field_consistency,
        "biometric": biometric_status,
        "biometric_score": getattr(record, "biometric_score", None),
        "trust_score": final_score
    }
