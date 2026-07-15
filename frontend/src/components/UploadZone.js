import React, { useState, useRef } from 'react';
import { FiUploadCloud, FiFileText, FiRefreshCw, FiInfo } from 'react-icons/fi';

const UploadZone = ({ onFileSelected, onExtract, isLoading, file, previewUrl, onReset, selectedDocType, setSelectedDocType }) => {
  const [dragActive, setDragActive] = useState(false);
  const inputRef = useRef(null);

  // 1. Handle drag events
  const handleDrag = (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.type === "dragenter" || e.type === "dragover") {
      setDragActive(true);
    } else if (e.type === "dragleave") {
      setDragActive(false);
    }
  };

  // 2. Handle drop event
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
      <div className="alert alert-warning border-warning-subtle bg-warning-subtle text-dark-emphasis p-2 rounded-3 mb-4 d-flex align-items-start gap-2 shadow-sm">
        <FiInfo size={18} className="text-warning flex-shrink-0 mt-1" />
        <span style={{ fontSize: '0.85rem', lineHeight: '1.4' }}>
          <strong>Please note:</strong> Upload a single image document containing both the <strong>front side and back side</strong> in proper format and good quality for accurate verification.
        </span>
      </div>
      
      {/* Hidden file input */}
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

            <div className="d-grid gap-2">
              <button
                className="btn btn-primary btn-lg rounded-3 fw-semibold font-outfit d-flex align-items-center justify-content-center py-2"
                onClick={onExtract}
                disabled={isLoading}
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
                disabled={isLoading}
              >
                Reset / Change
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default UploadZone;
