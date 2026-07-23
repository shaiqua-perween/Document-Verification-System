import os
import sys
from dotenv import load_dotenv
from sqlalchemy import create_engine, text
import cv2
import easyocr

import numpy as np

load_dotenv(dotenv_path="backend/.env")

DB_USER = os.getenv("DB_USER", "postgres")
DB_PASSWORD = os.getenv("DB_PASSWORD")
DB_HOST = os.getenv("DB_HOST", "localhost")
DB_PORT = os.getenv("DB_PORT", "5432")
DB_NAME = os.getenv("DB_NAME", "document_verification")

DATABASE_URL = f"postgresql://{DB_USER}:{DB_PASSWORD}@{DB_HOST}:{DB_PORT}/{DB_NAME}"
engine = create_engine(DATABASE_URL)

def get_last_record_image():
    with engine.connect() as conn:
        result = conn.execute(text("SELECT id, image_path FROM records ORDER BY id DESC LIMIT 1")).fetchone()
        if result:
            return result[0], result[1]
    return None, None

if __name__ == "__main__":
    rec_id, img_path = get_last_record_image()
    if not img_path:
        print("No records found in database.")
        sys.exit(1)
        
    full_img_path = os.path.join(os.getcwd(), img_path)
    print(f"Running EasyOCR on Record ID {rec_id}: {full_img_path}")
    
    if not os.path.exists(full_img_path):
        print(f"Error: Image file does not exist: {full_img_path}")
        sys.exit(1)
        
    reader = easyocr.Reader(['en'], gpu=False)
    img = cv2.imread(full_img_path)
    
    # 2x scale and sharpen matching ocr_service.py
    img = cv2.resize(img, None, fx=2.0, fy=2.0, interpolation=cv2.INTER_CUBIC)
    sharpen_kernel = np.array([
        [0, -1,  0],
        [-1, 5, -1],
        [0, -1,  0]
    ])
    img = cv2.filter2D(img, -1, sharpen_kernel)
    
    results = reader.readtext(img, detail=1, paragraph=False)
    
    print("\n--- RAW OCR DETECTIONS (box, text, confidence) ---")
    for idx, r in enumerate(results):
        box, text_val, conf = r
        print(f"[{idx}] Conf: {conf:.2f} | Text: {text_val}")
        
    def sort_ocr_results(results_list):
        if not results_list:
            return []
        results_sorted = sorted(results_list, key=lambda r: r[0][0][1])
        lines_list = []
        for r in results_sorted:
            box, text_val, conf = r
            y_top = box[0][1]
            y_bottom = box[2][1]
            height = y_bottom - y_top
            placed = False
            for line in lines_list:
                ref_box = line[0][0]
                ref_top = ref_box[0][1]
                ref_bottom = ref_box[2][1]
                ref_height = ref_bottom - ref_top
                overlap_top = max(y_top, ref_top)
                overlap_bottom = min(y_bottom, ref_bottom)
                overlap = max(0, overlap_bottom - overlap_top)
                if overlap > 0.5 * min(height, ref_height):
                    line.append(r)
                    placed = True
                    break
            if not placed:
                lines_list.append([r])
        sorted_lines = []
        for line in lines_list:
            line_sorted = sorted(line, key=lambda r: r[0][0][0])
            avg_y = sum(r[0][0][1] for r in line_sorted) / len(line_sorted)
            sorted_lines.append((avg_y, line_sorted))
        sorted_lines.sort(key=lambda x: x[0])
        final = []
        for _, l_list in sorted_lines:
            final.extend(l_list)
        return final

    # Sort robustly
    sorted_results = sort_ocr_results(results)
    
    print("\n--- SORTED LINES (Matching ocr_service.py sort) ---")
    for r in sorted_results:
        print(r[1])
