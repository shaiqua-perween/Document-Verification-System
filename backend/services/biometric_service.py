import os
import cv2
import numpy as np
import traceback

from insightface.app import FaceAnalysis

# Global instance of FaceAnalysis
app_face = None

def get_insightface_app():
    global app_face
    if app_face is None:
        try:
            # Dynamically determine the correct root path depending on where the command is executed
            cwd = os.getcwd()
            if os.path.basename(cwd) == 'backend':
                model_root = 'insightface'
            else:
                model_root = 'backend/insightface'

            # We initialize standard detector & feature extractor (buffalo_sc is CPU friendly and fast)
            app_face = FaceAnalysis(name='buffalo_sc', root=model_root, providers=['CPUExecutionProvider'])
            # det_size=(640, 640) allows detecting tiny faces in high-res full page scans
            app_face.prepare(ctx_id=-1, det_size=(640, 640))
        except Exception as e:
            print(f"[BIOMETRIC] Failed to initialize InsightFace: {e}")
    return app_face


def verify_biometric_match(id_card_path: str, selfie_path: str) -> dict:
    """
    Compares the face on the ID card with the live selfie using InsightFace (ArcFace).
    Returns:
        dict: {
            "status": "Pass" | "Fail",
            "score": int (0-100),
            "message": str
        }
    """
    app = get_insightface_app()
    if app is None:
        return {
            "status": "Fail",
            "score": 0,
            "message": "Biometric verification engine (InsightFace) is unavailable."
        }

    # 1. Load images
    id_img = cv2.imread(id_card_path)
    if id_img is None:
        return {
            "status": "Fail",
            "score": 0,
            "message": "Failed to load ID Card document image."
        }

    selfie_img = cv2.imread(selfie_path)
    if selfie_img is None:
        return {
            "status": "Fail",
            "score": 0,
            "message": "Failed to load live selfie portrait image."
        }

    # 2. Extract faces
    try:
        id_faces = app.get(id_img)
        selfie_faces = app.get(selfie_img)
    except Exception as e:
        print(f"[BIOMETRIC] InsightFace extraction crashed: {e}")
        return {
            "status": "Fail",
            "score": 0,
            "message": f"Biometric feature extraction error: {str(e)}"
        }

    if len(id_faces) == 0:
        return {
            "status": "Fail",
            "score": 0,
            "message": "No face detected on the ID Card document."
        }

    if len(selfie_faces) == 0:
        return {
            "status": "Fail",
            "score": 0,
            "message": "No face detected in the captured live selfie."
        }

    # 3. Pick the largest face in both images
    id_face = max(id_faces, key=lambda f: (f.bbox[2] - f.bbox[0]) * (f.bbox[3] - f.bbox[1]))
    selfie_face = max(selfie_faces, key=lambda f: (f.bbox[2] - f.bbox[0]) * (f.bbox[3] - f.bbox[1]))

    # 4. Compute Cosine Similarity between the normalized embeddings
    try:
        similarity = float(np.dot(id_face.normed_embedding, selfie_face.normed_embedding))
    except Exception as e:
         print(f"[BIOMETRIC] Dot product calculation failed: {e}")
         return {
             "status": "Fail",
             "score": 0,
             "message": "Failed to calculate embedding similarity."
         }

    # 5. Calibrate matching score and verdict (InsightFace/ArcFace threshold is ~0.40)
    # Cosine Similarity >= 0.38 indicates a pass.
    if similarity >= 0.38:
      score = int(80 + ((similarity - 0.38) / 0.62) * 20)
      status = "Pass"
    else:
      score = int(max(0, similarity * 210))
      status = "Fail"

    score = max(0, min(100, score))
    message = f"Identity verified successfully with {score}% match." if status == "Pass" else f"Identity verification failed: mismatch detected ({score}% match)."

    return {
        "status": status,
        "score": score,
        "message": message
    }
