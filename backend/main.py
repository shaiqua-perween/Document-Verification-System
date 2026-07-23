import os
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

# Import the database engine, Base class, and API routes
from database import engine, Base
from routes import records, auth, chatbot
from sqlalchemy import text

# 1. Create database tables automatically on application startup
Base.metadata.create_all(bind=engine)

# 1a. Ensure PostgreSQL DB has required columns if missing
try:
    with engine.connect() as conn:
        # Check if gender column exists in records table using PostgreSQL information_schema
        result = conn.execute(text("""
            SELECT EXISTS (
                SELECT 1 FROM information_schema.COLUMNS 
                WHERE TABLE_NAME='records' AND COLUMN_NAME='gender'
            )
        """))
        gender_exists = result.scalar()
        if not gender_exists:
            conn.execute(text("ALTER TABLE records ADD COLUMN gender VARCHAR"))
            conn.commit()
            
        # Check if status column exists in records table
        result = conn.execute(text("""
            SELECT EXISTS (
                SELECT 1 FROM information_schema.COLUMNS 
                WHERE TABLE_NAME='records' AND COLUMN_NAME='status'
            )
        """))
        status_exists = result.scalar()
        if not status_exists:
            conn.execute(text("ALTER TABLE records ADD COLUMN status VARCHAR DEFAULT 'Pending'"))
            conn.commit()

        # Check if user_id column exists in records table
        result = conn.execute(text("""
            SELECT EXISTS (
                SELECT 1 FROM information_schema.COLUMNS 
                WHERE TABLE_NAME='records' AND COLUMN_NAME='user_id'
            )
        """))
        user_id_exists = result.scalar()
        if not user_id_exists:
            conn.execute(text("ALTER TABLE records ADD COLUMN user_id INTEGER"))
            conn.commit()

        # Check if role column exists in users table
        result = conn.execute(text("""
            SELECT EXISTS (
                SELECT 1 FROM information_schema.COLUMNS 
                WHERE TABLE_NAME='users' AND COLUMN_NAME='role'
            )
        """))
        role_exists = result.scalar()
        if not role_exists:
            conn.execute(text("ALTER TABLE users ADD COLUMN role VARCHAR DEFAULT 'user'"))
            conn.commit()

        # Ensure profile columns exist on the users table
        for column_name, column_def in {
            "first_name": "VARCHAR",
            "last_name": "VARCHAR",
            "email": "VARCHAR",
            "address": "TEXT",
            "profile_image": "VARCHAR",
            "reward_points": "INTEGER DEFAULT 0",
            "verification_status": "VARCHAR DEFAULT 'Pending'",
        }.items():
            result = conn.execute(text(f"""
                SELECT EXISTS (
                    SELECT 1 FROM information_schema.COLUMNS
                    WHERE TABLE_NAME='users' AND COLUMN_NAME='{column_name}'
                )
            """))
            column_exists = result.scalar()
            if not column_exists:
                conn.execute(text(f"ALTER TABLE users ADD COLUMN {column_name} {column_def}"))
                conn.commit()

        # Check if is_flagged column exists in records table
        result = conn.execute(text("""
            SELECT EXISTS (
                SELECT 1 FROM information_schema.COLUMNS 
                WHERE TABLE_NAME='records' AND COLUMN_NAME='is_flagged'
            )
        """))
        is_flagged_exists = result.scalar()
        if not is_flagged_exists:
            conn.execute(text("ALTER TABLE records ADD COLUMN is_flagged BOOLEAN DEFAULT FALSE"))
            conn.commit()
            
        # Check if flagged_reasons column exists in records table
        result = conn.execute(text("""
            SELECT EXISTS (
                SELECT 1 FROM information_schema.COLUMNS 
                WHERE TABLE_NAME='records' AND COLUMN_NAME='flagged_reasons'
            )
        """))
        flagged_reasons_exists = result.scalar()
        if not flagged_reasons_exists:
            conn.execute(text("ALTER TABLE records ADD COLUMN flagged_reasons TEXT"))
            conn.commit()

        # Check if selfie_path column exists in records table
        result = conn.execute(text("""
            SELECT EXISTS (
                SELECT 1 FROM information_schema.COLUMNS 
                WHERE TABLE_NAME='records' AND COLUMN_NAME='selfie_path'
            )
        """))
        selfie_path_exists = result.scalar()
        if not selfie_path_exists:
            conn.execute(text("ALTER TABLE records ADD COLUMN selfie_path VARCHAR"))
            conn.commit()

        # Check if biometric_score column exists in records table
        result = conn.execute(text("""
            SELECT EXISTS (
                SELECT 1 FROM information_schema.COLUMNS 
                WHERE TABLE_NAME='records' AND COLUMN_NAME='biometric_score'
            )
        """))
        biometric_score_exists = result.scalar()
        if not biometric_score_exists:
            conn.execute(text("ALTER TABLE records ADD COLUMN biometric_score INTEGER"))
            conn.commit()

        # Check if biometric_status column exists in records table
        result = conn.execute(text("""
            SELECT EXISTS (
                SELECT 1 FROM information_schema.COLUMNS 
                WHERE TABLE_NAME='records' AND COLUMN_NAME='biometric_status'
            )
        """))
        biometric_status_exists = result.scalar()
        if not biometric_status_exists:
            conn.execute(text("ALTER TABLE records ADD COLUMN biometric_status VARCHAR DEFAULT 'Not Performed'"))
            conn.commit()
except Exception as e:
    # If table doesn't exist yet, it will be created by Base.metadata.create_all()
    print(f"Column check skipped: {e}")

# 2. Initialize the FastAPI Application
app = FastAPI(
    title="Document Data Extraction & Verification System",
    description="Backend API powered by FastAPI, SQLite, and Google Gemini Vision for extracting and verifying identity document details.",
    version="2.0.0"
)

# 3. Configure CORS (Cross-Origin Resource Sharing)
# This allows our React frontend (running on a different port, e.g. 3000 or 5173) to communicate with this API.
origins = [
    "http://localhost:3000",
    "http://localhost:5173",
    "http://127.0.0.1:3000",
    "http://127.0.0.1:5173",
    "*"  # Allows access from other clients for local development testing
]

app.add_middleware(
    CORSMiddleware,
    allow_origins=origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# 4. Mount the 'uploads' folder as a static directory
# This allows the frontend to fetch and display uploaded images via URLs like http://localhost:8000/uploads/xyz.png
UPLOAD_DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)), "uploads")
os.makedirs(UPLOAD_DIR, exist_ok=True)
app.mount("/uploads", StaticFiles(directory=UPLOAD_DIR), name="uploads")

# 5. Include API Routes
app.include_router(auth.router)
app.include_router(records.router)
app.include_router(chatbot.router)

# Route to handle favicon.ico requests (silences browser console 404 warnings)
from fastapi import Response
@app.get("/favicon.ico", include_in_schema=False)
def get_favicon():
    return Response(status_code=204)

# 6. Root Route (Health Check)
@app.get("/")
def read_root():
    return {
        "message": "Welcome to the Document Data Extraction & Verification System API!",
        "status": "Running",
        "documentation": "/docs"  # FastAPI's auto-generated Swagger UI docs route
    }
