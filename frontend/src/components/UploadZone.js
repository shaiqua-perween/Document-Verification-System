import React, { useState, useRef, useEffect } from 'react';
import { FiUploadCloud, FiFileText, FiRefreshCw, FiInfo, FiCamera, FiTrash2 } from 'react-icons/fi';

const UploadZone = ({ 
  onFileSelected, 
  onExtract, 
  isLoading, 
  file, 
  previewUrl, 
  onReset, 
  selectedDocType, 
  setSelectedDocType,
  selfieFile,
  selfiePreviewUrl,
  onSelfieSelected
}) => {
  const [dragActive, setDragActive] = useState(false);
  const [webcamActive, setWebcamActive] = useState(false);
  const [mediaStream, setMediaStream] = useState(null);
  
  const inputRef = useRef(null);
  const videoRef = useRef(null);

  // Stop webcam tracks if component unmounts to prevent active camera light remaining on
  useEffect(() => {
    return () => {
      if (mediaStream) {
        mediaStream.getTracks().forEach(track => track.stop());
      }
    };
  }, [mediaStream]);

  const startWebcam = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ 
        video: { width: { ideal: 480 }, height: { ideal: 480 }, facingMode: "user" } 
      });
      setMediaStream(stream);
      setWebcamActive(true);
      // Wait short frame for video element to mount in DOM
      setTimeout(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
        }
      }, 150);
    } catch (err) {
      alert("Webcam access denied or unavailable. Please check your camera permissions.");
      console.error(err);
    }
  };

  const stopWebcam = () => {
    if (mediaStream) {
      mediaStream.getTracks().forEach(track => track.stop());
      setMediaStream(null);
    }
    setWebcamActive(false);
  };

  const captureSelfie = () => {
    if (videoRef.current) {
      const video = videoRef.current;
      const canvas = document.createElement('canvas');
      canvas.width = video.videoWidth || 480;
      canvas.height = video.videoHeight || 480;
      
      const ctx = canvas.getContext('2d');
      // Mirror horizontal axis for standard selfie preview orientation
      ctx.translate(canvas.width, 0);
      ctx.scale(-1, 1);
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
      
      canvas.toBlob((blob) => {
        if (blob) {
          const selfieFileObj = new File([blob], "selfie.jpg", { type: "image/jpeg" });
          onSelfieSelected(selfieFileObj);
          stopWebcam();
        }
      }, 'image/jpeg', 0.95);
    }
  };

  // 1. Handle drag events for document
  const handleDrag = (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.type === "dragenter" || e.type === "dragover") {
      setDragActive(true);
    } else if (e.type === "dragleave") {
      setDragActive(false);
    }
  };

  // 2. Handle drop event for document
  const handleDrop = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);

    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      validateAndSetFile(e.dataTransfer.files[0]);
    }
  };

  // 3. Handle file selection via input click
  const handleChange = (e) => {
    e.preventDefault();
    if (e.target.files && e.target.files[0]) {
      validateAndSetFile(e.target.files[0]);
    }
  };

  // 4. Validate file type
  const validateAndSetFile = (selectedFile) => {
    const validTypes = ['image/jpeg', 'image/png', 'image/jpg', 'image/bmp', 'image/webp', 'image/tiff', 'image/x-tiff'];
    if (!validTypes.includes(selectedFile.type)) {
      alert("Invalid file type! Please upload an image file (PNG, JPG, JPEG, BMP, WEBP, or TIFF).");
      return;
    }
    onFileSelected(selectedFile);
  };

  const onButtonClick = () => {
    inputRef.current.click();
  };

  return (
    <div className="card border-0 shadow-sm rounded-4 p-4 h-100">
      <h5 className="font-outfit fw-bold text-dark mb-3">1. Upload Document</h5>
      
      {/* Document Type Selection */}
      <div className="mb-3">
        <label className="form-label fw-semibold small text-muted mb-1">Select Document Type:</label>
        <select 
          className="form-select rounded-3 text-dark font-outfit" 
          value={selectedDocType}
          onChange={(e) => setSelectedDocType(e.target.value)}
        >
          <option value="" disabled>-- Select Document --</option>
          <option value="Aadhaar">Aadhaar Card</option>
          <option value="PAN">PAN Card</option>
          <option value="Voter ID">Voter ID</option>
          <option value="Driving License">Driving License</option>
        </select>
      </div>

      {/* Upload Guidelines Alert */}
      <div className="alert alert-warning border-warning-subtle bg-warning-subtle text-dark-emphasis p-2 rounded-3 mb-3 d-flex align-items-start gap-2 shadow-sm">
        <FiInfo size={18} className="text-warning flex-shrink-0 mt-1" />
        <span style={{ fontSize: '0.85rem', lineHeight: '1.4' }}>
          <strong>Please note:</strong> Upload a single image document containing both the <strong>front side and back side</strong> in proper format.
        </span>
      </div>

      {/* Biometric Webcam Capture Section */}
      <div className="mb-4">
        <label className="form-label fw-semibold small text-muted mb-1">
          Biometric Verification (Live Webcam Selfie)
        </label>
        
        {webcamActive ? (
          /* Live Webcam Feed container */
          <div className="border border-primary rounded-4 overflow-hidden bg-dark position-relative p-2 mb-3">
            <video 
              ref={videoRef} 
              autoPlay 
              playsInline 
              className="w-100 rounded-3" 
              style={{ height: '220px', objectFit: 'cover', transform: 'scaleX(-1)' }} 
            />
            <div className="d-flex justify-content-center gap-2 mt-2">
              <button 
                type="button" 
                className="btn btn-success btn-sm fw-semibold rounded-pill py-1.5 px-3"
                onClick={captureSelfie}
              >
                Capture Photo
              </button>
              <button 
                type="button" 
                className="btn btn-outline-light btn-sm fw-semibold rounded-pill py-1.5 px-3"
                onClick={stopWebcam}
              >
                Cancel
              </button>
            </div>
          </div>
        ) : (
          /* Normal State: button or captured preview */
          <div className="d-flex align-items-center gap-3 p-3 bg-light rounded-3 border border-secondary-subtle">
            {!selfieFile ? (
              <button
                type="button"
                className="btn btn-sm btn-primary fw-semibold rounded-pill py-1.5 px-3 d-flex align-items-center gap-1.5"
                onClick={startWebcam}
                disabled={isLoading}
              >
                <FiCamera size={14} />
                Open Webcam
              </button>
            ) : (
              <div className="position-relative border rounded-circle overflow-hidden flex-shrink-0" style={{ width: '48px', height: '48px' }}>
                <img src={selfiePreviewUrl} alt="Selfie Preview" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
              </div>
            )}
            
            <div className="overflow-hidden flex-grow-1">
              <p className="mb-0 text-dark fw-medium small text-truncate">
                {selfieFile ? "Live Selfie Captured" : "No webcam selfie taken"}
              </p>
              <p className="mb-0 text-muted extra-small">
                {selfieFile ? "Ready for biometric match" : "Required for identity match"}
              </p>
            </div>

            {selfieFile && (
              <div className="d-flex gap-2">
                <button
                  type="button"
                  className="btn btn-sm btn-outline-secondary rounded-pill py-1 px-2.5 extra-small"
                  onClick={startWebcam}
                  disabled={isLoading}
                >
                  Retake
                </button>
                <button
                  type="button"
                  className="btn btn-sm btn-outline-danger rounded-pill py-1 px-2.5 extra-small"
                  onClick={() => onSelfieSelected(null)}
                  disabled={isLoading}
                >
                  Remove
                </button>
              </div>
            )}
          </div>
        )}
      </div>
      
      {/* Hidden file input for document */}
      <input
        ref={inputRef}
        type="file"
        className="d-none"
        accept="image/*"
        onChange={handleChange}
        disabled={isLoading}
      />

      {/* Drag & Drop Zone */}
      {!file ? (
        <div
          className={`upload-dropzone d-flex flex-column align-items-center justify-content-center border border-2 border-dashed rounded-4 p-5 text-center transition-all ${
            dragActive ? 'border-primary bg-primary-subtle text-primary' : 'border-secondary-subtle bg-light text-muted'
          }`}
          onDragEnter={handleDrag}
          onDragOver={handleDrag}
          onDragLeave={handleDrag}
          onDrop={handleDrop}
          onClick={onButtonClick}
          style={{ cursor: 'pointer', minHeight: '260px' }}
        >
          <FiUploadCloud size={48} className="text-primary mb-3 upload-icon-pulse" />
          <p className="fw-semibold mb-1">Drag and drop your document here</p>
          <p className="text-muted small mb-3">or click to browse from files</p>
          <span className="badge bg-secondary-subtle text-secondary px-3 py-2 rounded-pill">
            Aadhaar, PAN, or Driving License
          </span>
        </div>
      ) : (
        /* Preview Zone when file is loaded */
        <div className="d-flex flex-column align-items-center justify-content-between h-100">
          <div className="position-relative w-100 border rounded-4 overflow-hidden bg-light d-flex align-items-center justify-content-center p-2" style={{ height: '220px' }}>
            <img
              src={previewUrl}
              alt="Document Preview"
              className="img-fluid rounded-3"
              style={{ maxHeight: '100%', maxWidth: '100%', objectFit: 'contain' }}
            />
          </div>
          
          <div className="w-100 mt-3">
            <div className="d-flex align-items-center bg-light p-3 rounded-3 mb-4 border border-secondary-subtle">
              <FiFileText size={24} className="text-primary me-2 flex-shrink-0" />
              <div className="overflow-hidden">
                <p className="mb-0 fw-semibold text-truncate small text-dark">{file.name}</p>
                <p className="mb-0 text-muted extra-small">{(file.size / 1024).toFixed(1)} KB</p>
              </div>
            </div>
          </div>
        </div>
      )}

      <div className="d-grid gap-2 mt-4">
        <button
          className="btn btn-primary btn-lg rounded-3 fw-semibold font-outfit d-flex align-items-center justify-content-center py-2"
          onClick={onExtract}
          disabled={isLoading || !file || !selectedDocType || !selfieFile}
        >
          {isLoading ? (
            <>
              <span className="spinner-border spinner-border-sm me-2" role="status" aria-hidden="true"></span>
              Running OCR Engine...
            </>
          ) : (
            <>
              <FiRefreshCw className="me-2" />
              Extract Data
            </>
          )}
        </button>
        
        <button
          className="btn btn-outline-secondary rounded-3 fw-semibold py-2"
          onClick={onReset}
          disabled={isLoading || !file}
        >
          Reset / Change
        </button>

        {(!selectedDocType || !selfieFile) && (
          <div className="text-danger extra-small fw-semibold text-center mt-1 animate-pulse" style={{ fontSize: '0.78rem' }}>
            ⚠️ Select Document Type and take a Live Selfie to extract data.
          </div>
        )}
      </div>
    </div>
  );
};

export default UploadZone;
