# Smart Document Verification System (v2.0)

A secure, high-performance, and responsive Web Application built for verifying official documents (such as Aadhaar Card, PAN Card, Voter ID, and Driving License). The system leverages **Hybrid OCR Extraction**, **InsightFace Biometric Matching**, **Image Forgery Detection**, and **Secure Geolocation Watermarking** to authenticate user identity and prevent metadata tampering.

---

## Key Features

1. **Hybrid OCR Parsing Engine**:
   - Advanced text extraction utilizing PaddleOCR/EasyOCR and PyTesseract.
   - Robust line-grouping algorithm based on 50% vertical overlap.
   - Domain-specific post-processing corrections for address syntax, title prefixes (W/O, S/O), location spellings (e.g. Jamshedpur), and pincodes.

2. **Biometric Face Verification**:
   - Compares the scanned photo from the ID card with a live captured selfie using the **InsightFace (buffalo_sc)** CPU-friendly engine.
   - Calibrated similarity threshold (`0.38`) to compute face-matching percentages.
   - Interactive webcam portal ensuring users capture a fresh selfie before documents are reuploaded.

3. **Anti-Forgery & Tampering Controls**:
   - Frequency-domain image integrity scanning to flag high-frequency metadata alterations or digital edits.
   - Automatic coordinate and timestamp watermarking using the user's GPS context.

4. **Dynamic Admin Verification Dashboard**:
   - Dual-column workspace containing side-by-side document and selfie previews.
   - Interactive, scroll-preserved grid list representing verification requests.
   - Multi-factor **AI Trust Score** out of 100 representing OCR confidence, blur checks, duplicate scans, tampering alerts, and field consistency.

---

## Technology Stack

* **Frontend**: React.js, TailwindCSS, Bootstrap 5, Lucide / React Icons
* **Backend**: FastAPI (Python), Uvicorn, SQLAlchemy ORM
* **Database**: PostgreSQL / SQLite (configurable via environment)
* **AI & Machine Learning**: InsightFace, ONNX Runtime, EasyOCR, PyTesseract

---

## Directory Structure

```text
document-verification-system/
├── backend/                  # FastAPI Application Core
│   ├── routes/               # API endpoints (records, authentication)
│   ├── services/             # Services (OCR parsing, Biometrics, Trust Score)
│   ├── models.py             # SQLAlchemy schemas
│   ├── schemas.py            # Pydantic serialization models
│   ├── main.py               # Main API launch gateway
│   ├── requirements.txt      # Python backend dependencies
│   └── venv/                 # Virtual environment folder
├── frontend/                 # React.js SPA Application
│   ├── src/
│   │   ├── components/       # Reusable components (Details Modal, Forms, zones)
│   │   ├── pages/            # View Pages (Dashboard, Uploads, Verification)
│   │   └── services/         # API connection handlers
│   └── package.json          # Node dependencies
├── delete_record.py          # Interactive DB deletion utility
└── README.md                 # Project Documentation
```

---

## Installation & Setup

### System Prerequisites
To compile the `insightface` binaries on Windows, you must install the **C++ Build Tools** (MSVC compiler component via Visual Studio Installer).

### 1. Backend Setup
1. Open a terminal and navigate to the backend directory:
   ```bash
   cd backend
   ```
2. Initialize and activate the virtual environment:
   ```powershell
   python -m venv venv
   .\venv\Scripts\Activate.ps1
   ```
3. Install the required Python packages:
   ```bash
   pip install -r requirements.txt
   ```
4. Configure the environment variables by checking `backend/.env`.
5. Start the FastAPI development server:
   ```bash
   uvicorn main:app --reload --port 8000
   ```

### 2. Frontend Setup
1. In a separate terminal, navigate to the frontend directory:
   ```bash
   cd frontend
   ```
2. Install the Node modules:
   ```bash
   npm install
   ```
3. Start the Webpack React dev server:
   ```bash
   npm start
   ```
4. Access the web dashboard locally at `http://localhost:3000`.

```
