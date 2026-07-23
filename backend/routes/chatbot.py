import os
import datetime
from typing import Optional
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
from sqlalchemy import func
from pydantic import BaseModel

from database import get_db
import models
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from routes.auth import verify_token

security = HTTPBearer(auto_error=False)

router = APIRouter(
    prefix="/api/chatbot",
    tags=["chatbot"]
)

class ChatbotQuery(BaseModel):
    message: str
    context_record_id: Optional[int] = None

@router.post("/query", status_code=status.HTTP_200_OK)
def query_chatbot(
    query_in: ChatbotQuery,
    db: Session = Depends(get_db),
    auth: HTTPAuthorizationCredentials = Depends(security)
):
    """
    AI Chatbot endpoint. Returns context-aware help based on user role and query.
    """
    # 1. Authenticate user
    user_id = None
    role = "user"
    user_contact = "N/A"
    
    if auth:
        try:
            token_data = verify_token(auth.credentials)
            user_id = token_data.get("user_id")
            if user_id:
                user = db.query(models.User).filter(models.User.id == user_id).first()
                if user:
                    role = user.role
                    user_contact = user.phone_number
        except Exception:
            pass

    # 2. Gather Database Context
    context_data = {
        "user_role": role,
        "current_time": datetime.datetime.now().strftime("%Y-%m-%d %H:%M:%S"),
        "user_contact": user_contact
    }

    # Fetch specific record context if provided
    selected_record_details = None
    if query_in.context_record_id:
        record = db.query(models.Record).filter(models.Record.id == query_in.context_record_id).first()
        if record:
            # Enforce security boundaries: users can only see their own records
            if role == "admin" or record.user_id == user_id:
                selected_record_details = {
                    "id": record.id,
                    "name": record.name,
                    "document_type": record.document_type,
                    "document_number": record.document_number,
                    "gender": record.gender,
                    "age_or_dob": record.age_or_dob,
                    "address": record.address,
                    "status": record.status,
                    "accuracy": record.accuracy,
                    "remarks": record.remarks,
                    "created_at": record.created_at.strftime("%Y-%m-%d %H:%M:%S") if record.created_at else "N/A"
                }
    
    context_data["selected_record_context"] = selected_record_details

    # Gather role-based summary context
    if role == "admin":
        # System-wide metrics for admins
        total_docs = db.query(models.Record).count()
        verified_docs = db.query(models.Record).filter(models.Record.status == "Verified").count()
        pending_docs = db.query(models.Record).filter(models.Record.status == "Pending").count()
        rejected_docs = db.query(models.Record).filter(models.Record.status == "Rejected").count()
        returned_docs = db.query(models.Record).filter(models.Record.status == "Returned").count()

        # Group by document type
        type_stats = db.query(
            models.Record.document_type, func.count(models.Record.id)
        ).group_by(models.Record.document_type).all()
        doc_type_distribution = {t[0]: t[1] for t in type_stats}

        # Detailed group by document type AND status
        status_type_stats = db.query(
            models.Record.document_type,
            models.Record.status,
            func.count(models.Record.id)
        ).group_by(models.Record.document_type, models.Record.status).all()
        
        detailed_breakdown = {}
        for row in status_type_stats:
            doc_t = row[0]
            stat = row[1]
            count = row[2]
            if doc_t not in detailed_breakdown:
                detailed_breakdown[doc_t] = {}
            detailed_breakdown[doc_t][stat] = count

        # Last 10 submissions
        recent_records = db.query(models.Record).order_by(models.Record.created_at.desc()).limit(10).all()
        recent_list = []
        for r in recent_records:
            recent_list.append({
                "id": r.id,
                "name": r.name,
                "type": r.document_type,
                "status": r.status,
                "created_at": r.created_at.strftime("%Y-%m-%d") if r.created_at else "N/A",
                "remarks": r.remarks
            })

        context_data["admin_system_summary"] = {
            "total_documents": total_docs,
            "status_counts": {
                "Verified/Approved": verified_docs,
                "Pending": pending_docs,
                "Rejected": rejected_docs,
                "Returned": returned_docs
            },
            "document_type_distribution": doc_type_distribution,
            "detailed_breakdown_by_type_and_status": detailed_breakdown,
            "recent_10_submissions": recent_list
        }
    else:
        # User-specific history
        if user_id:
            user_records = db.query(models.Record).filter(
                models.Record.user_id == user_id
            ).order_by(models.Record.created_at.desc()).limit(5).all()
            
            user_list = []
            for r in user_records:
                user_list.append({
                    "id": r.id,
                    "type": r.document_type,
                    "status": r.status,
                    "created_at": r.created_at.strftime("%Y-%m-%d") if r.created_at else "N/A",
                    "remarks": r.remarks
                })
            context_data["user_records_summary"] = user_list
        else:
            context_data["user_records_summary"] = []

    # 3. Call Google Gemini API
    gemini_api_key = os.getenv("GEMINI_API_KEY")
    if not gemini_api_key:
        # Return fallback rule-based response if no key is configured
        return {"response": get_rule_based_fallback(query_in.message, role, context_data)}

    try:
        from google import genai
        
        client = genai.Client(api_key=gemini_api_key)
        
        # Craft system instructions
        system_instruction = (
            "You are a helpful, professional, and intelligent AI Assistant integrated into "
            "the Document Data Extraction & Verification System for Tata Steel UISL.\n\n"
            f"You are conversing with a user whose role is: {role.upper()}.\n"
            "Never leak sensitive implementation details like database credentials or secret keys.\n\n"
            "--- SYSTEM INFO & RULES ---\n"
            "- Accepted Documents: Aadhaar Card, PAN Card, Voter ID, Driving License.\n"
            "- Supported Upload Formats: JPG, JPEG, PNG, BMP, WEBP, TIFF. (Note: PDF files are NOT supported by the OCR engine).\n"
            "- Image Requirements: Resolution must be high, not blurry (Laplacian variance >= 50), and fully visible (no cropped borders).\n"
            "- Security Stamps: The system overlays live GPS coordinates and local timestamps onto uploaded scans for fraud prevention.\n"
            "- Reward Points: Verified Aadhaar gets 80 pts, PAN gets 70 pts, Voter ID gets 75 pts, Driving License gets 90 pts. An extra 25 pts is awarded if OCR extraction accuracy is >= 90%.\n\n"
            "--- CONTEXT DATA ---\n"
            f"Database State context (JSON format): {context_data}\n\n"
            "--- BEHAVIOR INSTRUCTIONS ---\n"
            "1. If the user is an ADMIN:\n"
            "   - You can summarize verification queues, count document types, or list recently rejected items using the provided context.\n"
            "   - If they ask 'Why was this document flagged?', look closely at the 'remarks', 'accuracy', or if it is rejected in the context.\n"
            "   - Keep summaries concise and data-driven.\n"
            "2. If the user is a normal USER (Submitter):\n"
            "   - Explain why their specific document was rejected or remains pending using the context data.\n"
            "   - Guide them on how to fix issues: upload in good lighting, check blurriness, avoid digital cropping, ensure the document number is legible.\n"
            "   - Do NOT share information about other users' files.\n"
            "3. Answer questions directly, match the tone of an enterprise assistant, and format replies using markdown (bullet points, bold text)."
        )

        response = client.models.generate_content(
            model='gemini-2.5-flash',
            contents=query_in.message,
            config={
                'system_instruction': system_instruction,
                'temperature': 0.3
            }
        )
        return {"response": response.text}

    except Exception as e:
        print(f"[CHATBOT ERROR] {e}")
        # Fallback to rule-based logic in case of runtime genai SDK error
        return {"response": get_rule_based_fallback(query_in.message, role, context_data)}


def get_rule_based_fallback(message: str, role: str, context: dict) -> str:
    """Fallback handler in case Gemini API is offline or key is missing."""
    msg = message.lower()
    
    # 1. Check selected record context query (high priority)
    selected = context.get("selected_record_context")
    if selected and ("why" in msg or "reason" in msg or "reject" in msg or "pending" in msg or "status" in msg):
        status = selected.get("status")
        remarks = selected.get("remarks") or "No detailed remarks provided by the auditor."
        doc_type = selected.get("document_type")
        return (
            f"Regarding document **DV-{selected.get('id')}** ({doc_type}):\n"
            f"- **Current Status**: {status}\n"
            f"- **Auditor Remarks**: \"*{remarks}*\"\n\n"
            "If it was rejected, please ensure the document is flat, well-lit, and not blurry, then re-upload."
        )

    # 2. Check admin statistics queries (specific data metrics query)
    if role == "admin" and ("stats" in msg or "how many" in msg or "count" in msg or "summary" in msg or "rejected" in msg or "verified" in msg or "approved" in msg or "pending" in msg):
        summary = context.get("admin_system_summary", {})
        if summary:
            counts = summary.get("status_counts", {})
            breakdown = summary.get("detailed_breakdown_by_type_and_status", {})
            
            resp = (
                "### Database Summary Report (Admin):\n"
                f"- **Total Uploads**: {summary.get('total_documents')} documents\n"
                f"- **Approved / Verified**: {counts.get('Verified/Approved')} files\n"
                f"- **Pending Action**: {counts.get('Pending')} files\n"
                f"- **Rejected**: {counts.get('Rejected')} files\n\n"
                "**Document Status Breakdown by Type**:\n"
            )
            for doc_t, stats in breakdown.items():
                stats_str = ", ".join([f"{k}: {v}" for k, v in stats.items()])
                resp += f"- **{doc_t}**: {stats_str}\n"
            return resp

    # 3. Check formats query
    if "format" in msg or "file" in msg or "png" in msg or "jpg" in msg or "pdf" in msg:
        return (
            "The Document Verification System supports the following image formats for upload:\n"
            "- **JPG / JPEG**\n"
            "- **PNG**\n"
            "- **BMP**\n"
            "- **WEBP**\n"
            "- **TIFF**\n\n"
            "Please note that **PDF** is not supported directly by our EasyOCR engine. Ensure scans are clear and uncropped."
        )
    
    # 4. Check accepted documents list (low priority)
    if "document" in msg or "what can i" in msg or "aadhaar" in msg or "pan" in msg or "voter" in msg or "license" in msg:
        return (
            "We currently accept the following identity documents:\n"
            "1. **Aadhaar Card** (80 reward points on approval)\n"
            "2. **PAN Card** (70 reward points on approval)\n"
            "3. **Voter ID Card** (75 reward points on approval)\n"
            "4. **Driving License** (90 reward points on approval)\n\n"
            "Make sure the full document boundaries are visible in the photo."
        )

    # General response
    if role == "admin":
        return (
            "Hello Admin. I am your Document Verification Assistant.\n\n"
            "You can ask me to:\n"
            "- Summarize overall database metrics.\n"
            "- Explain specific user uploads (provide a document ID).\n"
            "- Clarify accepted formats and security measures (EXIF geotagging/ELA scans)."
        )
    else:
        return (
            "Hello! I am your Document Verification Assistant.\n\n"
            "You can ask me questions like:\n"
            "- *'What formats are supported?'*\n"
            "- *'What documents can I upload?'*\n"
            "- *'Why was my Aadhaar rejected?'* (if you select it in the form/modal)."
        )
