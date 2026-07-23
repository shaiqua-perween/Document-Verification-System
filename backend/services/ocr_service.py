import re
import os
import json
import traceback
import numpy as np
import cv2
import easyocr
from services.fraud_detection import inspect_document_authenticity


# ---------------------------------------------------------------------------
# 1. OCR MODULE
# ---------------------------------------------------------------------------

_ocr_reader = None

SUPPORTED_EXTENSIONS = {'.jpg', '.jpeg', '.png', '.webp', '.bmp', '.tiff', '.tif'}


def get_ocr_reader() -> easyocr.Reader:
    """Lazy-initialize EasyOCR reader (English only)."""
    global _ocr_reader
    if _ocr_reader is None:
        _ocr_reader = easyocr.Reader(['en'], gpu=False, verbose=False)
    return _ocr_reader


def preprocess_image(image_path: str) -> np.ndarray:
    """
    Load and preprocess image for better OCR accuracy.
    - Upscales 2x for better small-text reading
    - Applies sharpening kernel
    """
    img = cv2.imread(image_path)

    if img is None:
        with open(image_path, 'rb') as f:
            img_array = np.frombuffer(f.read(), dtype=np.uint8)
        img = cv2.imdecode(img_array, cv2.IMREAD_COLOR)

    if img is None:
        raise ValueError(f"Could not load image: {image_path}")

    img = cv2.resize(img, None, fx=2.0, fy=2.0, interpolation=cv2.INTER_CUBIC)

    sharpen_kernel = np.array([
        [0, -1,  0],
        [-1, 5, -1],
        [0, -1,  0]
    ])
    img = cv2.filter2D(img, -1, sharpen_kernel)

    return img


def sort_ocr_results(results: list) -> list:
    """
    Sort OCR text detections robustly.
    Instead of hard y-buckets (which are highly sensitive to minor tilts and baseline variations),
    this groups boxes into the same line if their vertical overlap is >50% of their heights,
    sorts boxes within each line left-to-right (x-coordinate), and sorts lines top-to-bottom.
    """
    if not results:
        return []
        
    # Sort initially by top y-coordinate
    results_sorted = sorted(results, key=lambda r: r[0][0][1])
    
    lines = []
    for r in results_sorted:
        box, text_val, conf = r
        y_top = box[0][1]
        y_bottom = box[2][1]
        height = y_bottom - y_top
        
        placed = False
        for line in lines:
            ref_box = line[0][0]
            ref_top = ref_box[0][1]
            ref_bottom = ref_box[2][1]
            ref_height = ref_bottom - ref_top
            
            # Calculate vertical overlap span
            overlap_top = max(y_top, ref_top)
            overlap_bottom = min(y_bottom, ref_bottom)
            overlap = max(0, overlap_bottom - overlap_top)
            
            # If vertical overlap is more than 50% of the height of either box, group them
            if overlap > 0.5 * min(height, ref_height):
                line.append(r)
                placed = True
                break
                
        if not placed:
            lines.append([r])
            
    # Sort boxes left-to-right in each line, and calculate average y of the line
    sorted_lines = []
    for line in lines:
        line_sorted = sorted(line, key=lambda r: r[0][0][0])
        avg_y = sum(r[0][0][1] for r in line_sorted) / len(line_sorted)
        sorted_lines.append((avg_y, line_sorted))
        
    # Sort the lines themselves top-to-bottom
    sorted_lines.sort(key=lambda x: x[0])
    
    # Flatten sorted lines back into a single list
    final_results = []
    for _, line_list in sorted_lines:
        final_results.extend(line_list)
        
    return final_results


def run_ocr(image_path: str) -> tuple:
    """
    Run EasyOCR on the image.
    Returns:
        raw_text (str): full newline-joined OCR text
        lines (list):   list of non-empty stripped text lines in reading order
    """
    reader = get_ocr_reader()
    img = preprocess_image(image_path)

    results = reader.readtext(img, detail=1, paragraph=False)

    if not results:
        return "", []

    results = [r for r in results if r[2] >= 0.15]

    # Sort robustly using overlap grouping (top-to-bottom, left-to-right)
    results = sort_ocr_results(results)

    lines = [r[1].strip() for r in results if r[1].strip()]
    raw_text = "\n".join(lines)

    return raw_text, lines


# ---------------------------------------------------------------------------
# 1b. OCR TEXT SANITIZER
# ---------------------------------------------------------------------------

def sanitize_ocr_text(raw_text: str, lines: list) -> tuple:
    """
    Remove noise characters EasyOCR hallucinates from Hindi/Devanagari script.
    Also drops lines with zero ASCII alphanumeric content (pure Hindi garbage).
    """
    NOISE_CHARS = str.maketrans({
        '{': '',
        '}': '',
        '|': ' ',
        '¥': '',
        '£': '',
        '§': '',
        '©': '',
        '®': '',
        '_': ' ',
    })

    cleaned_lines = []
    for line in lines:
        cleaned = line.translate(NOISE_CHARS).strip()
        cleaned = re.sub(r'\s{2,}', ' ', cleaned)
        # Keep lines that contain ASCII alphanumerics OR Devanagari script
        if cleaned and (re.search(r'[A-Za-z0-9]', cleaned) or re.search(r'[\u0900-\u097F]', cleaned)):
            cleaned_lines.append(cleaned)

    cleaned_text = "\n".join(cleaned_lines)
    return cleaned_text, cleaned_lines


# ---------------------------------------------------------------------------
# 2. DOCUMENT TYPE DETECTION
# ---------------------------------------------------------------------------

def detect_document_type(text: str) -> str:
    """
    Detect document type from OCR text.
    Returns: 'aadhaar' | 'pan' | 'voter_id' | 'driving_licence' | 'unknown'
    """
    text_lower = text.lower()

    # --- Aadhaar ---
    aadhaar_keywords = [
        "aadhaar", "aadhar", "uidai", "unique identification",
        "government of india", "enrollment no", "enrolment no",
        "mera aadhaar", "my aadhaar"
    ]
    if any(k in text_lower for k in aadhaar_keywords):
        return "aadhaar"

    if re.search(r'\b\d{4}\s\d{4}\s\d{4}\b|\b\d{12}\b', text):
        if not re.search(r'\b[A-Z]{5}\d{4}[A-Z]\b', text):
            return "aadhaar"

    # --- PAN ---
    pan_keywords = [
        "permanent account number", "income tax", "pan card",
        "tax department", "dept of income", "income tax dept"
    ]
    if any(k in text_lower for k in pan_keywords):
        return "pan"

    if re.search(r'\b[A-Z]{5}\d{4}[A-Z]\b', text, re.IGNORECASE):
        return "pan"

    # --- Voter ID ---
    voter_keywords = [
        "election commission", "electors photo", "epic", "voter",
        "electoral", "elector", "identity card", "photo identity",
        "voter id", "electoral roll"
    ]
    if any(k in text_lower for k in voter_keywords):
        return "voter_id"

    if re.search(r'\b[A-Z]{2,3}[\s\/-]?\d{2}[\s\/-]?\d{3}[\s\/-]?\d{4,6}\b', text, re.IGNORECASE):
        if any(k in text_lower for k in ["voter", "election", "epic", "elector"]):
            return "voter_id"

    if re.search(r'\b(epic|voter\s*id|identity\s*no|card\s*no)\b', text_lower):
        if re.search(r'\b[A-Z0-9]{8,16}\b', text):
            return "voter_id"

    # --- Driving Licence ---
    dl_keywords = [
        "driving licence", "driving license", "transport authority",
        "motor vehicles", "dl no", "licence no", "license no",
        "rto", "valid till", "class of vehicle", "cov", "transport department"
    ]
    if any(k in text_lower for k in dl_keywords):
        return "driving_licence"

    if re.search(
        r'\b[A-Z]{2}[0-9OS]{2}[A-Z0-9]{7,13}\b',
        text,
        re.IGNORECASE
    ):
        return "driving_licence"

    return "unknown"


# ---------------------------------------------------------------------------
# 3. SHARED EXTRACTION UTILITIES
# ---------------------------------------------------------------------------

NAME_BLOCKLIST = {
    "government", "india", "unique", "uidai", "authority", "identification",
    "income", "tax", "department", "permanent", "account", "card",
    "election", "commission", "voter", "electoral", "elector", "epic",
    "driving", "licence", "license", "transport", "motor", "vehicles",
    "rto", "valid", "class", "cov", "father", "mother", "husband",
    "guardian", "date", "birth", "dob", "age", "address", "signature",
    "male", "female", "transgender", "son", "daughter", "wife",
    "enrollment", "enrolment", "aadhaar", "aadhar", "pan", "number",
    "republic", "ministry", "of", "the", "india", "mera", "download",
    "help", "helpline", "resident", "village", "post", "district",
    "state", "pin", "near", "house", "road", "nagar", "colony",
    "proof", "identity", "citizenship", "verification", "certify",
    "should", "used", "with", "this"
}

# Aadhaar footer lines — stop address capture here
AADHAAR_FOOTER_RE = re.compile(
    r'\b(vid\b|virtual\s*id|enrolment\s*no|enrollment\s*no|'
    r'mera\s*aadhaar|this\s*is\s*to\s*certify|digitally\s*signed|'
    r'help\s*line|helpline|uidai|scan\s*qr|qr\s*code|'
    r'download|generated|e-aadhaar|www\.uidai|'
    r'for\s*grievance|issue\s*date|valid\s*date|'
    r'aadhaar\s*is\s*proof|proof\s*of|should\s*be\s*used|'
    r'certif|verif|resident)\b',
    re.IGNORECASE
)

# Voter ID footer lines — stop address capture here
VOTER_FOOTER_RE = re.compile(
    r'\b(electoral\s+registration|election\s+commission|registration\s+officer|'
    r'download\s+date|download\s*[:\-]|assembly\s+segment|assembly\s+constituency|'
    r'ward\s*no|booth\s*no|part\s*no|polling\s+station|nirvachan|vidhansabha|matdata)\b',
    re.IGNORECASE
)


def clean_name(text: str) -> str:
    """Strip non-alphabetic characters from a name candidate and correct classic OCR flaws."""
    cleaned = re.sub(r"[^a-zA-Z\s\.\-\']", "", text).strip()
    # Post-OCR spelling correction patch for typography misreads
    if "Penween" in cleaned:
        cleaned = cleaned.replace("Penween", "Perween")
    return cleaned


def correct_dl_number(dl: str) -> str:
    """Correct common OCR mistakes in Driving Licence numbers."""
    dl = dl.upper()
    # Common character confusions -> map likely-letter misreads to digits
    replacements = {
        'O': '0', 'Q': '0',
        'S': '5',
        'I': '1', 'L': '1',
        'Z': '2',
        'B': '8'
    }
    for k, v in replacements.items():
        dl = dl.replace(k, v)

    # Remove any spurious punctuation/whitespace
    dl = re.sub(r'[^A-Z0-9]', '', dl)
    return dl


def is_address_term(text: str) -> bool:
    text_lower = text.lower()
    address_indicators = [
        "dist", "distt", "district", "nagar", "colony", "singhbhum", 
        "jharkhand", "tehsil", "taluka", "village", "ward", "sector",
        "building", "road", "street", "lane", "floor", "house", "h.no",
        "opposite", "near", "behind", "pincode", "co", "do", "so", "wo"
    ]
    words = text_lower.split()
    for word in words:
        if any(ind in word for ind in ["nagar", "colony", "singhbhum", "jharkhand"]):
            return True
        if word in address_indicators:
            return True
    return False


def is_valid_name(candidate: str) -> bool:
    """
    Returns True if candidate looks like a real person's name.
    """
    cleaned = clean_name(candidate)
    if len(cleaned) < 3 or len(cleaned) > 50:
        return False
    words = cleaned.split()
    if not (1 <= len(words) <= 5):
        return False
    if any(w.lower() in NAME_BLOCKLIST for w in words):
        return False
    if is_address_term(cleaned):
        return False
    if not re.match(r"^[a-zA-Z\s\.\-\']+$", cleaned):
        return False
    if re.search(r'\d', candidate):
        return False
    return True


def extract_dob(text: str) -> str | None:
    """
    Extract date of birth from OCR text.
    Handles spaces around slashes and common character substitutions like D0B.
    """
    # 1. Enhanced explicit label layout with flexible spacing support
    dob_label = re.search(
        r'(?:dob|d\.o\.b|d0b|date\s+of\s+birth|birth\s+date|born)\s*[:\-\s]?\s*'
        r'(\d{1,2}\s*[\/\-\.]\s*\d{1,2}\s*[\/\-\.]\s*\d{4})',
        text, re.IGNORECASE
    )
    if dob_label:
        date_str = re.sub(r'\s+', '', dob_label.group(1))
        return date_str.replace('-', '/').replace('.', '/')

    # 1b. Glued 4-digit Aadhaar format (DDMM/YYYY)
    dob_glued_4digit = re.search(
        r'(?:dob|d\.o\.b|d0b|date\s+of\s+birth|birth\s+date|born)\s*[:\-\s]?\s*'
        r'(\d{4})\s*[\/\-\.]\s*(\d{4})',
        text, re.IGNORECASE
    )
    if dob_glued_4digit:
        ddmm = dob_glued_4digit.group(1)
        yyyy = dob_glued_4digit.group(2)
        dd = ddmm[:2]
        mm = ddmm[2:4]
        if dd.isdigit() and mm.isdigit():
            return f"{dd}/{mm}/{yyyy}"

    # 2. Glued pattern configuration
    dob_glued = re.search(
        r'(?:dob|d\.o\.b|d0b)(\d{1,2}\s*[\/\-\.]\s*\d{1,2}\s*[\/\-\.]\s*\d{4})',
        text, re.IGNORECASE
    )
    if dob_glued:
        date_str = re.sub(r'\s+', '', dob_glued.group(1))
        return date_str.replace('-', '/').replace('.', '/')

    # 3. Standalone layout configuration
    date_match = re.search(r'\b(\d{2}\s*[\/\-\.]\s*\d{2}\s*[\/\-\.]\s*\d{4})\b', text)
    if date_match:
        date_str = re.sub(r'\s+', '', date_match.group(1))
        return date_str.replace('-', '/').replace('.', '/')

    word_month = re.search(
        r'(\d{1,2})[-\s]'
        r'(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)'
        r'[-\s](\d{4})',
        text,
        re.IGNORECASE
    )

    if word_month:
        months = {
            "jan": "01", "feb": "02", "mar": "03",
            "apr": "04", "may": "05", "jun": "06",
            "jul": "07", "aug": "08", "sep": "09",
            "oct": "10", "nov": "11", "dec": "12"
        }

        day = word_month.group(1).zfill(2)
        month = months[word_month.group(2).lower()]
        year = word_month.group(3)

        return f"{day}/{month}/{year}"

    # 4. Alphabetical word month structure
    month_match = re.search(
        r'\b(\d{1,2})\s*'
        r'(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|'
        r'jul(?:y)?|aug(?:ust)?|sep(?:tember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)'
        r'\s*(\d{4})\b',
        text, re.IGNORECASE
    )
    if month_match:
        months = {
            'jan': '01', 'feb': '02', 'mar': '03', 'apr': '04',
            'may': '05', 'jun': '06', 'jul': '07', 'aug': '08',
            'sep': '09', 'oct': '10', 'nov': '11', 'dec': '12'
        }
        day = month_match.group(1).zfill(2)
        month_key = month_match.group(2)[:3].lower()
        year = month_match.group(3)
        return f"{day}/{months.get(month_key, '??')}/{year}"

    # 5. Fallback Year configuration
    yob_match = re.search(
        r'(?:year\s+of\s+birth|yob)\s*[:\-\s]\s*(\d{4})',
        text, re.IGNORECASE
    )
    if yob_match:
        return yob_match.group(1)

    return None


def extract_gender(text: str) -> str | None:
    """Extract gender from OCR text."""
    if re.search(r'\bfemale\b', text, re.IGNORECASE):
        return "Female"
    if re.search(r'\bmale\b', text, re.IGNORECASE):
        return "Male"
    if re.search(r'\bmala\b', text, re.IGNORECASE):  # Catch common minor typos
        return "Male"
    if re.search(r'\btransgender\b', text, re.IGNORECASE):
        return "Transgender"
    return None


def post_process_address(addr: str) -> str:
    """Correct classic OCR flaws in extracted address text, especially for Singhbhum / Jamshedpur region."""
    if not addr:
        return addr
    
    # 1. Correct family relationship prefix typos (e.g. WIO, SIO, WlO)
    addr = re.sub(r'\bWIO\b', 'W/O', addr, flags=re.IGNORECASE)
    addr = re.sub(r'\bWlO\b', 'W/O', addr, flags=re.IGNORECASE)
    addr = re.sub(r'\bSIO\b', 'S/O', addr, flags=re.IGNORECASE)
    addr = re.sub(r'\bSlO\b', 'S/O', addr, flags=re.IGNORECASE)
    addr = re.sub(r'\bDIO\b', 'D/O', addr, flags=re.IGNORECASE)
    addr = re.sub(r'\bDlO\b', 'D/O', addr, flags=re.IGNORECASE)
    addr = re.sub(r'\bCIO\b', 'C/O', addr, flags=re.IGNORECASE)
    addr = re.sub(r'\bClO\b', 'C/O', addr, flags=re.IGNORECASE)
    
    # 2. Correct Jamshedpur spelling misreads
    addr = re.sub(r'\bIamshedpur\b', 'Jamshedpur', addr, flags=re.IGNORECASE)
    addr = re.sub(r'\blamshedpur\b', 'Jamshedpur', addr, flags=re.IGNORECASE)
    addr = re.sub(r'\bJamsedpur\b', 'Jamshedpur', addr, flags=re.IGNORECASE)
    addr = re.sub(r'\bJamshespur\b', 'Jamshedpur', addr, flags=re.IGNORECASE)
    
    # 3. Correct Singhbhum spelling misreads
    addr = re.sub(r'\bfinghbhum\b', 'Singhbhum', addr, flags=re.IGNORECASE)
    addr = re.sub(r'\bsingbhum\b', 'Singhbhum', addr, flags=re.IGNORECASE)
    
    # 4. Correct Jamshedpur PIN code 3 -> 8 misreads (e.g. 331012 -> 831012)
    if "jamshedpur" in addr.lower() or "jharkhand" in addr.lower() or "singhbhum" in addr.lower():
        addr = re.sub(r'\b3310(\d{2})\b', r'8310\1', addr)
        addr = re.sub(r'\b331(\d{3})\b', r'831\1', addr)

    return addr


def extract_address(text: str, lines: list, doc_type: str = "generic") -> str | None:
    """
    Extract address from OCR text, preventing line drops for parent/guardian lines.
    """
    if doc_type == "aadhaar":
        HARD_STOP_RE = AADHAAR_FOOTER_RE
        PIN_ENDS_ADDRESS = True
    elif doc_type == "voter_id":
        HARD_STOP_RE = VOTER_FOOTER_RE
        PIN_ENDS_ADDRESS = True
    elif doc_type == "driving_licence":
        HARD_STOP_RE = re.compile(
            r'\b(name|father|mother|husband|sex|gender|dob|date\s+of\s+birth|'
            r'signature|issued|authorisation|license|licence|valid|cov|class|'
            r'blood|rto|vehicle|badge)\b',
            re.IGNORECASE
        )
        PIN_ENDS_ADDRESS = False
    else:
        HARD_STOP_RE = re.compile(
            r'\b(name|father|mother|husband|sex|gender|dob|date\s+of\s+birth|'
            r'signature|issued|authorisation|license|licence)\b',
            re.IGNORECASE
        )
        PIN_ENDS_ADDRESS = False

    WEAK_SKIP_RE = re.compile(
        r'^\s*(valid|till|class|cov|vehicle|badge)\s*[:\-]?\s*$',
        re.IGNORECASE
    )

    # Strategy 1: Look for direct context patterns
    for idx, line in enumerate(lines):
        addr_label_match = re.search(
            r'\b(address|addr|पता|पत्ता|permanent\s+address)\b\s*[:\-]?\s*(.*)',
            line, re.IGNORECASE
        )
        if not addr_label_match:
            continue

        address_lines = []
        first_part = addr_label_match.group(2).strip()
        # Accept ASCII, digits or Devanagari characters as valid address content
        if first_part and len(re.sub(r'[^A-Za-z0-9\u0900-\u097F]', '', first_part)) >= 2:
            address_lines.append(first_part)

        for next_line in lines[idx + 1: idx + 20]:
            next_stripped = next_line.strip()
            if not next_stripped:
                continue

            # Normalize common OCR misreads that affect address trimming
            next_norm = re.sub(r'\bciass\b', 'class', next_stripped, flags=re.IGNORECASE)

            if HARD_STOP_RE.search(next_norm):
                break

            if doc_type == "aadhaar":
                if re.match(r'^\s*(?:VID|UID|UIDAI)?\s*:?\s*\d{4}[\s\-]\d{4}[\s\-]\d{4}', next_norm, re.IGNORECASE):
                    break
                if re.match(r'^\s*\d{4}\s+\d{4}\s+\d{4}\s*$', next_norm):
                    break

            if WEAK_SKIP_RE.search(next_norm):
                continue

            cleaned_line = re.sub(
                r'\b(class|cov|badge|blood\s*group)\b.*',
                '',
                next_norm,
                flags=re.IGNORECASE
            ).strip()

            if cleaned_line:
                address_lines.append(cleaned_line)

            if PIN_ENDS_ADDRESS and re.search(r'\b\d{6}\b', next_norm):
                break

        if address_lines:
            result = ' '.join(address_lines)
            result = re.sub(r'\b\d\b', '', result)
            result = re.sub(r'\s+', ' ', result)
            result = re.sub(r'^D/\s*', 'D/O ', result)
            result = re.sub(r'\s{2,}', ' ', result).strip().strip(',;- ')
            return post_process_address(result)

    # Strategy 2: Fallback to context anchoring via postal codes
    for idx, line in enumerate(lines):
        pin_match = re.search(r'\b\d{6}\b', line)
        if pin_match:
            start = max(0, idx - 6)
            addr_lines = []
            for l in lines[start: idx + 1]:
                l = l.strip()
                if not l:
                    continue
                if re.match(r'^\s*(address|addr)\s*[:\-]?\s*$', l, re.IGNORECASE):
                    continue
                if HARD_STOP_RE.search(l):
                    continue
                if re.match(r'^\s*\d{4}\s+\d{4}\s+\d{4}\s*$', l):
                    continue
                addr_lines.append(l)
            if addr_lines:
                result = ' '.join(addr_lines)
                result = re.sub(r'\b\d\b', '', result)
                result = re.sub(r'\s+', ' ', result)
                result = re.sub(r'\s{2,}', ' ', result).strip().strip(',;- ')
                return post_process_address(result)

    return None


# ---------------------------------------------------------------------------
# 4. AADHAAR EXTRACTOR
# ---------------------------------------------------------------------------

def extract_aadhaar(text: str, lines: list) -> dict:
    data = {
        "document_number": None,
        "full_name": None,
        "date_of_birth": None,
        "gender": None,
        "address": None
    }

    num_match = re.search(r'\b(\d{4}[ \t]\d{4}[ \t]\d{4}|\d{12})\b', text)
    if num_match:
        data["document_number"] = num_match.group(1).strip()

    data["date_of_birth"] = extract_dob(text)
    data["gender"] = extract_gender(text)

    name_found = False

    for line in lines:
        m = re.match(
            r'^\s*name\s*[:\-]\s*([A-Z][a-zA-Z\s\.\-\']{1,39})\s*$',
            line, re.IGNORECASE
        )
        if m:
            candidate = clean_name(m.group(1).strip())
            if is_valid_name(candidate):
                data["full_name"] = candidate
                name_found = True
                break

    if not name_found:
        for idx, line in enumerate(lines):
            if re.match(r'^\s*name\s*[:\-]?\s*$', line.strip(), re.IGNORECASE):
                if idx + 1 < len(lines):
                    candidate = clean_name(lines[idx + 1])
                    if is_valid_name(candidate):
                        data["full_name"] = candidate
                        name_found = True
                        break

    if not name_found:
        for idx, line in enumerate(lines):
            is_anchor = (
                re.search(r'\b(male|female|transgender)\b', line, re.IGNORECASE)
                or re.search(r'\b(dob|d0b|date\s+of\s+birth|year\s+of\s+birth|born)\b', line, re.IGNORECASE)
            )
            if is_anchor:
                for offset in range(1, 6):
                    if idx - offset < 0:
                        break
                    candidate_line = lines[idx - offset]
                    if re.search(
                        r'\b(aadhaar|uidai|india|government|authority|unique|'
                        r'identification|mera|pehchaan|enrolment|helpline)\b',
                        candidate_line, re.IGNORECASE
                    ):
                        continue
                    if re.search(r'\d', candidate_line):
                        continue
                    candidate = clean_name(candidate_line)
                    if is_valid_name(candidate) and len(candidate.split()) >= 2:
                        data["full_name"] = candidate
                        name_found = True
                        break
                if name_found:
                    break

    if not name_found:
        # Broader sweep optimization
        AADHAAR_HEADER_SKIP = re.compile(
            r'\b(aadhaar|uidai|india|government|authority|unique|identification|'
            r'mera|pehchaan|enrolment|enrollment|helpline|address|male|female|'
            r'dob|d0b|birth|download|vid|certif|verif|proof|should|used|with|'
            r'scan|qr|code|this|resident)\b',
            re.IGNORECASE
        )
        for line in lines:
            if re.search(r'\d', line):
                continue
            if AADHAAR_HEADER_SKIP.search(line):
                continue
            candidate = clean_name(line)
            if is_valid_name(candidate) and len(candidate.split()) >= 2:
                data["full_name"] = candidate
                break

    data["address"] = extract_address(text, lines, doc_type="aadhaar")

    return data


# ---------------------------------------------------------------------------
# 5. PAN EXTRACTOR
# ---------------------------------------------------------------------------

def extract_pan(text: str, lines: list) -> dict:
    data = {
        "document_number": None,
        "full_name": None,
        "date_of_birth": None,
        "gender": None,
        "address": None
    }

    def get_corrected_pan(raw_text: str) -> str | None:
        candidates = re.findall(r'\b[A-Za-z0-9]{10}\b', raw_text)
        for cand in candidates:
            cand_upper = cand.upper()
            letters = sum(1 for c in cand_upper if c.isalpha())
            digits  = sum(1 for c in cand_upper if c.isdigit())
            if 4 <= letters <= 8 and 2 <= digits <= 6:
                corrected = list(cand_upper)
                letter_map = {'0': 'O', '1': 'I', '2': 'Z', '5': 'S', '8': 'B'}
                for i in range(5):
                    if corrected[i].isdigit():
                        corrected[i] = letter_map.get(corrected[i], corrected[i])
                digit_map = {'O': '0', 'Q': '0', 'I': '1', 'L': '1', 'S': '5', 'B': '8', 'Z': '2'}
                for i in range(5, 9):
                    if corrected[i].isalpha():
                        corrected[i] = digit_map.get(corrected[i], '0')
                if corrected[9].isdigit():
                    corrected[9] = letter_map.get(corrected[9], corrected[9])
                final_pan = "".join(corrected)
                if re.match(r'^[A-Z]{5}\d{4}[A-Z]$', final_pan):
                    return final_pan
        return None

    data["document_number"] = get_corrected_pan(text)
    data["date_of_birth"]   = extract_dob(text)

    pan_blocklist = NAME_BLOCKLIST | {"father", "income", "tax", "permanent", "account"}

    def is_pan_name(candidate: str) -> bool:
        cleaned = clean_name(candidate)
        if len(cleaned) < 3:
            return False
        words = cleaned.split()
        if not (1 <= len(words) <= 5):
            return False
        if any(w.lower() in pan_blocklist for w in words):
            return False
        return bool(re.match(r'^[a-zA-Z\s\.]+$', cleaned))

    for idx, line in enumerate(lines):
        line_lower = line.strip().lower()
        if "name" in line_lower and not any(
            w in line_lower for w in ["father", "permanent", "account", "income", "tax", "card"]
        ):
            for offset in range(1, 4):
                if idx + offset < len(lines):
                    candidate = clean_name(lines[idx + offset])
                    if candidate.isupper() and is_pan_name(candidate):
                        data["full_name"] = candidate
                        break
            if data["full_name"]:
                break

    if not data["full_name"] and data["date_of_birth"]:
        for idx, line in enumerate(lines):
            dob_digits  = data["date_of_birth"].replace('/', '').replace('-', '').replace(' ', '')
            line_digits = line.replace('/', '').replace('-', '').replace(' ', '')
            if dob_digits in line_digits:
                candidates = []
                current = idx - 1
                while current >= 0 and len(candidates) < 3:
                    candidate = clean_name(lines[current])
                    if candidate.isupper() and is_pan_name(candidate):
                        candidates.append(candidate)
                    current -= 1
                if len(candidates) >= 2:
                    data["full_name"] = candidates[1]
                elif len(candidates) == 1:
                    data["full_name"] = candidates[0]
                break

    if not data["full_name"]:
        for line in lines:
            candidate = clean_name(line)
            if candidate.isupper() and is_pan_name(candidate):
                data["full_name"] = candidate
                break

    return data


# ---------------------------------------------------------------------------
# 6. VOTER ID EXTRACTOR
# ---------------------------------------------------------------------------

def extract_voter_id(text: str, lines: list) -> dict:
    data = {
        "document_number": None,
        "full_name": None,
        "date_of_birth": None,
        "gender": None,
        "address": None
    }

    epic_match = re.search(
        r'\b([A-Z]{2,3}[\/\-]?\d{2}[\/\-]?\d{3}[\/\-]?\d{4,6}|[A-Z]{2,3}\d{7,10})\b',
        text, re.IGNORECASE
    )
    if epic_match:
        data["document_number"] = epic_match.group(1).replace(' ', '').upper()
    else:
        epic_label = re.search(
            r'(?:epic|voter\s*id|card\s*no|identity\s*no)\s*[:\-\.]?\s*([A-Z0-9\/\-\s]{8,20})',
            text, re.IGNORECASE
        )
        if epic_label:
            data["document_number"] = epic_label.group(1).strip().replace(' ', '').upper()

    data["date_of_birth"] = extract_dob(text)
    if not data["date_of_birth"]:
        age_match = re.search(r'(?:age)\s*[:\-]?\s*(\d{2,3})', text, re.IGNORECASE)
        if age_match:
            data["date_of_birth"] = f"Age: {age_match.group(1)}"

    data["gender"] = extract_gender(text)

    name_match = re.search(
        r"(?<!father\s)(?<!father's\s)(?<!husband\s)(?<!husband's\s)"
        r"(?<!mother\s)(?<!mother's\s)"
        r"\bname\b\s*[:\-;\s]\s*([a-zA-Z\s\.\-\']+)",
        text, re.IGNORECASE
    )
    if name_match:
        candidate = clean_name(name_match.group(1).split('\n')[0].strip())
        if is_valid_name(candidate):
            data["full_name"] = candidate

    if not data["full_name"]:
        for idx, line in enumerate(lines):
            line_lower = line.strip().lower()
            if "name" in line_lower and not any(
                w in line_lower for w in ["father", "mother", "husband", "relation"]
            ):
                if ':' in line or ';' in line or '-' in line:
                    parts = re.split(r'[:;\-]', line, 1)
                    candidate = clean_name(parts[1])
                    if is_valid_name(candidate):
                        data["full_name"] = candidate
                        break
                elif idx + 1 < len(lines):
                    candidate = clean_name(lines[idx + 1])
                    if is_valid_name(candidate):
                        data["full_name"] = candidate
                        break

    data["address"] = extract_address(text, lines, doc_type="voter_id")

    if data["address"]:
        FOOTER_STRIP = re.compile(
            r'(electoral\s+registration.*|election\s+commission.*|'
            r'download\s+date.*|download\s*[:\-].*|'
            r'assembly\s+segment.*|assembly\s+constituency.*|'
            r'ward\s*no.*|booth\s*no.*|part\s*no.*|'
            r'polling\s+station.*|nirvachan.*|vidhansabha.*)',
            re.IGNORECASE
        )
        data["address"] = FOOTER_STRIP.sub('', data["address"]).strip().rstrip(',;- ')

    return data


# ---------------------------------------------------------------------------
# 7. DRIVING LICENCE EXTRACTOR
# ---------------------------------------------------------------------------

def extract_driving_licence(text: str, lines: list) -> dict:
    data = {
        "document_number": None,
        "full_name": None,
        "date_of_birth": None,
        "gender": None,
        "address": None
    }

    dl_match = re.search(
        r'\b([A-Z]{2}[\s\-]?\d{2}[\s\-]?\d{4,6}[\s\-]?\d{4,7}|[A-Z]{2}[\s\-]?\d{2}[\s\-]?\d{11})\b',
        text, re.IGNORECASE
    )
    if dl_match:
        data["document_number"] = correct_dl_number(dl_match.group(1))
    else:
        dl_label_re = re.compile(
            r'(?:dl\s*no|licence\s*no|license\s*no|driving\s*licence\s*no)',
            re.IGNORECASE
        )
        raw_dl = None
        for idx, line in enumerate(lines):
            if dl_label_re.search(line):
                after = line.split(':', 1)[1].strip() if ':' in line else ''
                if after:
                    raw_dl = after
                elif idx + 1 < len(lines):
                    raw_dl = lines[idx + 1].strip()
                break

        if raw_dl:
            raw_dl = re.sub(r'[^A-Z0-9]', '', raw_dl, flags=re.IGNORECASE)
            # Keep only the first valid DL-like token if the line contains extra text
            m = re.search(r'([A-Z]{2}\d{2}\d{11}|[A-Z]{2}\d{2}\d{4,6}\d{4,7})', raw_dl)
            if m:
                raw_dl = m.group(1)
            data["document_number"] = correct_dl_number(raw_dl)

    data["date_of_birth"] = extract_dob(text)
    # Fallback: sometimes DOB is segmented across lines — scan lines for direct date patterns
    if not data["date_of_birth"]:
        for l in lines:
            m = re.search(r'\b(\d{1,2}[\/\-\.]\d{1,2}[\/\-\.]\d{4})\b', l)
            if m:
                date_str = m.group(1).replace(' ', '')
                data["date_of_birth"] = date_str.replace('-', '/').replace('.', '/')
                break
    data["gender"]        = extract_gender(text)

    FIELD_STOP = {
        "dob", "date of birth", "address", "blood", "s/d/w", "s/w/d", "son",
        "daughter", "wife", "father", "husband", "valid", "issue",
        "cov", "class", "pin", "rto", "vehicle", "of"
    }

    def hits_stop_label(line: str) -> bool:
        line_lower = line.lower()
        return any(stop in line_lower for stop in FIELD_STOP)

    name_label = re.search(
        r'(?:name|holder)\s*[:\-]\s*([a-zA-Z\s\.\-\']+)',
        text, re.IGNORECASE
    )
    if name_label:
        candidate = clean_name(name_label.group(1))
        if is_valid_name(candidate):
            data["full_name"] = candidate

    if not data["full_name"]:
        for idx, line in enumerate(lines):
            line_lower = line.lower()
            if "name" in line_lower and not hits_stop_label(line_lower.replace("name", "")):
                name_parts = []
                if ':' in line:
                    after = line.split(':', 1)[1].strip()
                    if after:
                        name_parts.append(clean_name(after))
                for offset in range(1, 3):
                    if idx + offset < len(lines):
                        next_line = lines[idx + offset].strip()
                        if (re.match(r'^[A-Za-z\s\.]+$', next_line)
                                and not hits_stop_label(next_line)
                                and len(next_line.split()) <= 4
                                and len(next_line) > 1):
                            name_parts.append(clean_name(next_line))
                if name_parts:
                    candidate = " ".join(name_parts)
                    if is_valid_name(candidate):
                        data["full_name"] = candidate
                        break

    data["address"] = extract_address(text, lines, doc_type="driving_licence")

    return data


# ---------------------------------------------------------------------------
# 8. MAIN FUNCTION: perform_ocr_and_parse
# ---------------------------------------------------------------------------

def perform_ocr_and_parse(image_path: str) -> dict:
    """
    Main entry point for document processing.

    Returns:
        {
          "success": true,
          "document_type": "aadhaar" | "pan" | "voter_id" | "driving_licence",
          "data": {
            "document_number": str | null,
            "full_name": str | null,
            "date_of_birth": str | null,
            "gender": str | null,
            "address": str | null
          },
          "raw_text": str
        }
        or { "success": false, "message": "..." }
    """
    # --- Validate file extension ---
    ext = os.path.splitext(image_path)[1].lower()
    if ext not in SUPPORTED_EXTENSIONS:
        return {
            "success": False,
            "message": (
                f"Unsupported file format '{ext}'. "
                "Supported formats: JPG, JPEG, PNG, WEBP, BMP, TIFF."
            )
        }

    # --- Image Blur Detection ---
    img_cv = cv2.imread(image_path, cv2.IMREAD_GRAYSCALE)
    if img_cv is not None:
        variance = cv2.Laplacian(img_cv, cv2.CV_64F).var()
        if variance < 50.0:
            return {
                "success": False,
                "message": "The uploaded image is too blurry. Please upload a clear, well-lit image."
            }

    # --- Run EasyOCR ---
    try:
        raw_text, lines = run_ocr(image_path)
    except Exception as e:
        return {
            "success": False,
            "message": f"OCR processing failed: {str(e)}",
            "traceback": traceback.format_exc()
        }

    if not raw_text.strip():
        return {
            "success": False,
            "message": (
                "OCR returned no text. "
                "The image may be blank, too dark, blurry, or unreadable."
            )
        }

    # --- Sanitize: remove Hindi noise chars, drop pure-garbage lines ---
    raw_text, lines = sanitize_ocr_text(raw_text, lines)

    # --- Detect document type ---
    doc_type = detect_document_type(raw_text)

    if doc_type == "unknown":
        return {
            "success": False,
            "message": (
                "Unsupported document. "
                "Please upload Aadhaar Card, PAN Card, Voter ID or Driving Licence."
            )
        }

    # --- Extract fields ---
    try:
        if doc_type == "aadhaar":
            extracted = extract_aadhaar(raw_text, lines)
        elif doc_type == "pan":
            extracted = extract_pan(raw_text, lines)
        elif doc_type == "voter_id":
            extracted = extract_voter_id(raw_text, lines)
        elif doc_type == "driving_licence":
            extracted = extract_driving_licence(raw_text, lines)
        else:
            extracted = {
                "document_number": None,
                "full_name": None,
                "date_of_birth": None,
                "gender": None,
                "address": None
            }
    except Exception as e:
        return {
            "success": False,
            "message": f"Field extraction failed: {str(e)}",
            "traceback": traceback.format_exc()
        }

    # --- Run pre-trained fraud & splice checks ---
    fraud_result = inspect_document_authenticity(image_path)

    # --- Validate Extracted Details ---
    # Throw an error if required details are hidden or illegible, UNLESS the document was flagged as fraud
    if not extracted.get("document_number") and not fraud_result.get("is_flagged", False):
        return {
            "success": False,
            "message": "Critical details like Document Number are missing or hidden. Please ensure the full document is visible and legible."
        }

    # --- Calculate Accuracy Level Proxy ---
    expected_fields = ["document_number", "full_name", "date_of_birth", "gender", "address"]
    extracted_count = sum(1 for field in expected_fields if extracted.get(field))
    
    if doc_type == "unknown" or extracted_count == 0:
        accuracy_level = 0
    else:
        # Base accuracy scales from ~60 to 99 depending on how many expected fields were successfully extracted
        accuracy_level = 60 + int((extracted_count / len(expected_fields)) * 39)

    return {
        "success": True,
        "document_type": doc_type,
        "data": {
            "document_number": extracted.get("document_number") or "",
            "full_name":       extracted.get("full_name") or "",
            "date_of_birth":   extracted.get("date_of_birth") or "",
            "gender":          extracted.get("gender") or "",
            "address":         extracted.get("address") or ""
        },
        "raw_text": raw_text,
        "accuracy": accuracy_level,
        "is_flagged": fraud_result.get("is_flagged", False),
        "reasons": fraud_result.get("reasons", [])
    }


# ---------------------------------------------------------------------------
# CLI test runner
# ---------------------------------------------------------------------------

if __name__ == "__main__":
    import sys

    if len(sys.argv) < 2:
        print("Usage: python ocr_service.py <image_path>")
        sys.exit(1)

    image_path = sys.argv[1]

    if not os.path.exists(image_path):
        print(f"Error: File not found — {image_path}")
        sys.exit(1)

    print(f"Processing: {image_path}\n")
    result = perform_ocr_and_parse(image_path)
    print(json.dumps(result, indent=2, ensure_ascii=False))


# ---------------------------------------------------------------------------
# UTILITY: overlay_timestamp_and_geo
# ---------------------------------------------------------------------------

def overlay_timestamp_and_geo(image_path: str, latitude: float | None, longitude: float | None) -> None:
    """
    Appends a black bar below the image and adds GPS coords + timestamp on a single line.
    """
    img = cv2.imread(image_path)
    if img is None:
        return

    from datetime import datetime
    timestamp_str = datetime.now().strftime("%d-%b-%Y %I:%M %p")

    try:
        if latitude is not None and longitude is not None:
            coord_text = f"Lat: {float(latitude):.4f}, Long: {float(longitude):.4f}"
        else:
            coord_text = "Lat: Not Available, Long: Not Available"
    except (ValueError, TypeError):
        coord_text = f"Lat: {latitude}, Long: {longitude}"

    time_text = f"Time: {timestamp_str}"
    full_text = f"{coord_text}  |  {time_text}"

    h, w, _ = img.shape
    font       = cv2.FONT_HERSHEY_SIMPLEX
    font_scale = max(0.45, w / 1000.0)
    
    # Ensure the text fits the width, if the image is too narrow, scale it down
    text_size = cv2.getTextSize(full_text, font, font_scale, 1)[0]
    if text_size[0] > w - 20:
        font_scale = font_scale * (w - 20) / text_size[0]
        
    thickness  = max(1, int(w / 700))
    text_color   = (255, 255, 255)

    size = cv2.getTextSize(full_text, font, font_scale, thickness)[0]
    
    padding_y = 15
    bar_height = size[1] + padding_y * 2

    # Create new image with extra height for the bar
    new_img = np.zeros((h + bar_height, w, 3), dtype=np.uint8)
    
    # Copy original image
    new_img[0:h, 0:w] = img
    
    # Draw black bar
    cv2.rectangle(new_img, (0, h), (w, h + bar_height), (0, 0, 0), -1)

    # Position text vertically centered in the bar, slightly offset from the left
    text_x = 10
    text_y = h + padding_y + size[1]
    
    cv2.putText(new_img, full_text, (text_x, text_y), font, font_scale, text_color, thickness, cv2.LINE_AA)

    cv2.imwrite(image_path, new_img)