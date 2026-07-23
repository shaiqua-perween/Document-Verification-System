import os
import sys
from dotenv import load_dotenv
from sqlalchemy import create_engine, text

# Load env variables from backend/.env
load_dotenv(dotenv_path="backend/.env")

DB_USER = os.getenv("DB_USER", "postgres")
DB_PASSWORD = os.getenv("DB_PASSWORD")
DB_HOST = os.getenv("DB_HOST", "localhost")
DB_PORT = os.getenv("DB_PORT", "5432")
DB_NAME = os.getenv("DB_NAME", "document_verification")

DATABASE_URL = f"postgresql://{DB_USER}:{DB_PASSWORD}@{DB_HOST}:{DB_PORT}/{DB_NAME}"

engine = create_engine(DATABASE_URL)

def list_records():
    with engine.connect() as conn:
        result = conn.execute(text("SELECT id, name, document_type, document_number, status FROM records ORDER BY id"))
        records = [dict(row._mapping) for row in result]
        if not records:
            print("No records found in the database.")
            return False
        
        print("\n--- Current Saved Records ---")
        print(f"{'ID':<6} | {'Name':<20} | {'Type':<15} | {'Doc Number':<18} | {'Status':<10}")
        print("-" * 75)
        for r in records:
            name = r['name'] or 'N/A'
            doc_num = r['document_number'] or 'N/A'
            print(f"DV-{r['id']:<3} | {name:<20} | {r['document_type']:<15} | {doc_num:<18} | {r['status']:<10}")
        return True

def delete_record(record_id):
    with engine.connect() as conn:
        # Check if record exists
        check = conn.execute(text("SELECT id FROM records WHERE id = :id"), {"id": record_id}).fetchone()
        if not check:
            print(f"\n[ERROR] Record ID DV-{record_id} does not exist.")
            return
        
        # Delete record
        conn.execute(text("DELETE FROM records WHERE id = :id"), {"id": record_id})
        conn.commit()
        print(f"\n[SUCCESS] Record ID DV-{record_id} has been deleted successfully!")

if __name__ == "__main__":
    try:
        if list_records():
            print("\nEnter the numeric ID of the record you want to delete (e.g., 23):")
            user_input = input(">> ").strip()
            if user_input.isdigit():
                delete_record(int(user_input))
            else:
                print("Invalid input. Please enter a valid number.")
    except Exception as e:
        print("An error occurred:", e)
