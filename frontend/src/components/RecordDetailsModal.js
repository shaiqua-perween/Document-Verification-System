import React, { useState, useEffect, useRef } from 'react';
import { FiInfo, FiEdit, FiSave, FiX, FiUpload, FiCamera } from 'react-icons/fi';
import apiService from '../services/api';

const RecordDetailsModal = ({ record, isOpen, isEditMode, onClose }) => {
  const [isEditing, setIsEditing] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [isReuploading, setIsReuploading] = useState(false);
  const [uploadedImagePath, setUploadedImagePath] = useState('');
  const [newExtractedText, setNewExtractedText] = useState('');
  const [newAccuracy, setNewAccuracy] = useState(0);

  // Webcam & Selfie reupload states
  const [showSelfiePrompt, setShowSelfiePrompt] = useState(false);
  const [capturedSelfieFile, setCapturedSelfieFile] = useState(null);
  const [webcamActive, setWebcamActive] = useState(false);
  const [mediaStream, setMediaStream] = useState(null);

  const fileInputRef = useRef(null);
  const videoRef = useRef(null);
  const capturedSelfieRef = useRef(null);

  // Stop camera tracks on unmount or when modal visibility changes
  useEffect(() => {
    return () => {
      if (mediaStream) {
        mediaStream.getTracks().forEach(track => track.stop());
      }
    };
  }, [mediaStream, isOpen]);

  const [formData, setFormData] = useState({
    name: '',
    document_type: '',
    document_number: '',
    age_or_dob: '',
    gender: '',
    address: ''
  });

  useEffect(() => {
    setIsEditing(isEditMode || false);
    if (record) {
      setFormData({
        name: record.name || '',
        document_type: record.document_type || '',
        document_number: record.document_number || '',
        age_or_dob: record.age_or_dob || '',
        gender: record.gender || '',
        address: record.address || ''
      });
      setUploadedImagePath(record.image_path || '');
      setNewExtractedText(record.extracted_text || '');
      setNewAccuracy(record.accuracy || 0);
    }
  }, [record, isEditMode, isOpen]);

  if (!isOpen || !record) return null;

  const formatDate = (dateStr) => {
    if (!dateStr) return '—';
    try {
      const normalizedStr = dateStr.endsWith('Z') ? dateStr : dateStr + 'Z';
      const date = new Date(normalizedStr);
      return date.toLocaleDateString('en-IN', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        hour12: true
      });
    } catch (e) {
      return dateStr;
    }
  };
  const startWebcam = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ 
        video: { width: { ideal: 480 }, height: { ideal: 480 }, facingMode: "user" } 
      });
      setMediaStream(stream);
      setWebcamActive(true);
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
      ctx.translate(canvas.width, 0);
      ctx.scale(-1, 1);
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
      
      canvas.toBlob((blob) => {
        if (blob) {
          const selfieFileObj = new File([blob], "selfie.jpg", { type: "image/jpeg" });
          capturedSelfieRef.current = selfieFileObj;
          setCapturedSelfieFile(selfieFileObj);
          stopWebcam();
          setShowSelfiePrompt(false);
          // Only open the upload image folder after capturing selfie
          if (fileInputRef.current) {
            fileInputRef.current.click();
          }
        }
      }, 'image/jpeg', 0.95);
    }
  };

  const handleInputChange = (e) => {
    const { name, value } = e.target;
    setFormData(prev => ({ ...prev, [name]: value }));
  };

  const handleReuploadFile = async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    
    const selfieFile = capturedSelfieRef.current;
    if (!selfieFile) {
      alert("Please capture a live selfie first.");
      return;
    }

    setIsReuploading(true);
    try {
      // Fetch geolocation coordinates
      let coords = { latitude: null, longitude: null };
      try {
        const position = await new Promise((resolve, reject) => {
          navigator.geolocation.getCurrentPosition(resolve, reject, {
            enableHighAccuracy: true,
            timeout: 5000
          });
        });
        coords.latitude = position.coords.latitude;
        coords.longitude = position.coords.longitude;
      } catch (geoErr) {
        console.warn("Could not retrieve GPS coordinates for watermark on reupload:", geoErr);
      }

      const response = await apiService.uploadDocument(file, coords.latitude, coords.longitude, selfieFile);
      if (response) {
        // Do NOT overwrite manually edited/verified fields in formData (preserving user edits).
        // Only update the document image path and raw OCR telemetry.
        setUploadedImagePath(response.image_path || '');
        setNewExtractedText(response.raw_text || '');
        setNewAccuracy(response.accuracy || 0);

        // Update the active record's properties so the modal visual preview updates immediately
        record.selfie_path = response.selfie_path;
        record.biometric_score = response.biometric_score;
        record.biometric_status = response.biometric_status;
        record.is_flagged = response.is_flagged;
        record.flagged_reasons = response.reasons ? response.reasons.join(', ') : '';

        // Dynamically update the overall AI Trust Score breakdown
        if (record.ai_trust_score) {
          record.ai_trust_score.trust_score = response.trust_score !== undefined ? response.trust_score : record.ai_trust_score.trust_score;
          record.ai_trust_score.ocr_confidence = `${response.accuracy}%`;
          record.ai_trust_score.biometric = response.biometric_status;
          record.ai_trust_score.biometric_score = response.biometric_score;
          record.ai_trust_score.tampering = response.is_flagged ? "High risk" : "Low risk";
          
          // Field consistency calculation based on current form fields
          const hasFields = formData.name && formData.document_number && formData.age_or_dob;
          record.ai_trust_score.field_consistency = hasFields ? "Pass" : "Fail";
        }

        alert("Verification complete! Fresh biometric scores generated successfully.");
      }
    } catch (err) {
      console.error(err);
      alert("Verification failed: " + (err.response?.data?.detail || "Failed to process document and selfie."));
    } finally {
      setIsReuploading(false);
      capturedSelfieRef.current = null; // Clear captured selfie reference after upload completes
      setCapturedSelfieFile(null); // Reset captured selfie state
    }
  };

  const handleSaveChanges = async () => {
    setIsSaving(true);
    try {
      const payload = {
        name: formData.name,
        address: formData.address,
        age_or_dob: formData.age_or_dob,
        gender: formData.gender,
        document_type: formData.document_type,
        document_number: formData.document_number,
        image_path: uploadedImagePath || record.image_path,
        extracted_text: newExtractedText || record.extracted_text,
        accuracy: newAccuracy || record.accuracy,
        status: record.status,
        selfie_path: record.selfie_path,
        biometric_score: record.biometric_score,
        biometric_status: record.biometric_status,
        is_flagged: record.is_flagged,
        flagged_reasons: record.flagged_reasons
      };
      
      await apiService.updateRecordDetails(record.id, payload);
      alert("Record updated successfully!");
      onClose();
      window.location.reload();
    } catch (err) {
      console.error(err);
      alert("Failed to update record details.");
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <>
      <div className="modal-backdrop fade show" onClick={onClose} style={{ zIndex: 1050 }}></div>

      <div className="modal show d-block fade" tabIndex="-1" role="dialog" style={{ zIndex: 1060, overflowY: 'auto' }}>
        <div className="modal-dialog modal-lg modal-dialog-centered" role="document" style={{ maxHeight: 'calc(100vh - 40px)' }}>
          <div className="modal-content border-0 shadow-lg rounded-4 overflow-hidden" style={{ maxHeight: 'calc(100vh - 80px)' }}>
            
            {/* Header */}
            <div className="modal-header border-0 bg-dark text-white p-3">
              <div className="d-flex align-items-center gap-2">
                <FiInfo size={20} className="text-primary-subtle" />
                <h5 className="modal-title font-outfit fw-bold mb-0">
                  {isEditing ? 'Edit Record Details' : 'Record Details'} - ID #{record.id}
                </h5>
              </div>
              <button type="button" className="btn-close btn-close-white shadow-none" onClick={onClose} aria-label="Close"></button>
            </div>

            {/* Body */}
            <div className="modal-body p-3 bg-light" style={{ maxHeight: 'calc(100vh - 180px)', overflowY: 'auto', minHeight: '0' }}>
              {record.is_flagged && (
                <div className="alert alert-danger border-danger-subtle rounded-3 p-3 mb-4 d-flex align-items-center gap-2 shadow-xs" style={{ fontSize: '0.85rem' }}>
                  <span className="text-danger" style={{ fontSize: '1rem' }}>⚠️</span>
                  <div className="d-flex flex-wrap align-items-center gap-1.5">
                    <strong className="text-danger">Forgery Alert:</strong>
                    <span className="text-danger-emphasis">
                      {record.flagged_reasons || "High-frequency image forgery flagged."}
                    </span>
                  </div>
                </div>
              )}
<div className="row g-3">
                
                {/* Left Column: Image Previews */}
                <div className="col-md-6 d-flex flex-column">
                  <div className="row g-2">
                    <div className={record.selfie_path ? "col-6" : "col-12"}>
                      <span className="small fw-bold text-secondary mb-2 d-block">Document Image</span>
                      <div className="border rounded-4 bg-white p-2 d-flex align-items-center justify-content-center overflow-hidden shadow-xs" style={{ minHeight: '180px', maxHeight: '200px' }}>
                        <img 
                          src={apiService.getImageUrl(uploadedImagePath || record.image_path)} 
                          alt="Document Scan" 
                          className="img-fluid rounded-3" 
                          style={{ maxHeight: '180px', objectFit: 'contain' }}
                          onError={(e) => {
                            e.target.onerror = null;
                            e.target.src = 'https://placehold.co/400x300?text=Image+Not+Found';
                          }}
                        />
                      </div>
                    </div>
                    {record.selfie_path && (
                      <div className="col-6">
                        <span className="small fw-bold text-secondary mb-2 d-block">Live Selfie</span>
                        <div className="border rounded-4 bg-white p-2 d-flex align-items-center justify-content-center overflow-hidden shadow-xs" style={{ minHeight: '180px', maxHeight: '200px' }}>
                          <img 
                            src={apiService.getImageUrl(record.selfie_path)} 
                            alt="Live Selfie" 
                            className="img-fluid rounded-3" 
                            style={{ maxHeight: '180px', objectFit: 'contain' }}
                            onError={(e) => {
                              e.target.onerror = null;
                              e.target.src = 'https://placehold.co/400x300?text=Selfie+Not+Found';
                            }}
                          />
                        </div>
                      </div>
                    )}
                  </div>

                  {record.selfie_path && (
                    <div className="mt-3 p-2 bg-white rounded-3 border d-flex justify-content-between align-items-center shadow-xs">
                      <span className="small text-muted fw-semibold">Biometric Match:</span>
                      <span className={`small fw-bold px-2.5 py-0.5 rounded-pill ${
                        (record.biometric_status || '').toLowerCase() === 'pass' || (record.biometric_status || '').toLowerCase() === 'verified' 
                          ? 'bg-success-subtle text-success border border-success-subtle' 
                          : 'bg-danger-subtle text-danger border border-danger-subtle'
                      }`}>
                        {(record.biometric_status || '').toLowerCase() === 'pass' || (record.biometric_status || '').toLowerCase() === 'verified' 
                          ? `Pass (${record.biometric_score || 0}% Match)` 
                          : `Fail (${record.biometric_score || 0}% Match)`}
                      </span>
                    </div>
                  )}

                  {isEditing ? (
                    <div className="mt-3 text-center">
                      <button 
                        type="button"
                        onClick={() => setShowSelfiePrompt(true)}
                        disabled={isReuploading}
                        className="btn btn-sm btn-outline-primary px-3 rounded-pill d-flex align-items-center justify-content-center gap-1.5 w-100 py-2 font-semibold"
                      >
                        <FiUpload size={14} />
                        {isReuploading ? 'Processing Reupload...' : 'Reupload Image'}
                      </button>
                      <input 
                        ref={fileInputRef}
                        type="file" 
                        accept="image/*" 
                        className="d-none" 
                        onChange={handleReuploadFile}
                      />
                    </div>
                  ) : null}

                  {/* Reduced AI Trust Score Card added here inside the left column below the images */}
                  {record.ai_trust_score && (
                    <div className="card border-0 bg-white rounded-3 p-3 shadow-xs mt-3 mb-1">
                      <div className="d-flex align-items-center justify-content-between gap-2 mb-1.5 flex-nowrap">
                        <span className="small fw-bold text-dark font-outfit uppercase" style={{ fontSize: '0.75rem', lineHeight: 1.2 }}>Overall AI Trust Score</span>
                        <span className={`badge rounded-pill fw-bold px-2.5 py-1 fs-7 d-inline-flex align-items-center justify-content-center flex-shrink-0 ${
                          record.ai_trust_score.trust_score >= 85 ? 'bg-success text-white' :
                          record.ai_trust_score.trust_score >= 60 ? 'bg-warning text-dark' : 'bg-danger text-white'
                        }`} style={{ whiteSpace: 'nowrap', fontSize: '0.75rem' }}>
                          {record.ai_trust_score.trust_score}/100
                        </span>
                      </div>
                      
                      <div className="row g-2 pt-1.5 border-top mt-1" style={{ fontSize: '0.72rem' }}>
                        <div className="col-6 d-flex justify-content-between border-end pe-2">
                          <span className="text-muted text-start">OCR Confidence:</span>
                          <span className="fw-semibold text-dark text-end">{record.ai_trust_score.ocr_confidence}</span>
                        </div>
                        <div className="col-6 d-flex justify-content-between ps-2">
                          <span className="text-muted text-start">Blur Check:</span>
                          <span className="fw-semibold text-dark text-end">{record.ai_trust_score.blur}</span>
                        </div>
                        <div className="col-6 d-flex justify-content-between border-end pe-2 border-top pt-1.5">
                          <span className="text-muted text-start">Duplicate Scan:</span>
                          <span className={`fw-semibold text-end ${record.ai_trust_score.duplicate === 'Yes' ? 'text-danger' : 'text-success'}`}>
                            {record.ai_trust_score.duplicate}
                          </span>
                        </div>
                        <div className="col-6 d-flex justify-content-between ps-2 border-top pt-1.5">
                          <span className="text-muted text-start">Tampering Check:</span>
                          <span className={`fw-semibold text-end ${record.ai_trust_score.tampering === 'High risk' ? 'text-danger' : 'text-success'}`}>
                            {record.ai_trust_score.tampering}
                          </span>
                        </div>
                        <div className="col-12 d-flex justify-content-between pt-1.5 border-top mt-1">
                          <span className="text-muted text-start">Field Consistency:</span>
                          <span className={`fw-semibold text-end ${record.ai_trust_score.field_consistency === 'Pass' ? 'text-success' : 'text-danger'}`}>
                            {record.ai_trust_score.field_consistency}
                          </span>
                        </div>
                      </div>
                    </div>
                  )}
                </div>

                {/* Right Column: Fields */}
                <div className="col-md-6">
                  <span className="small fw-bold text-secondary mb-2 d-block">
                    {isEditing ? 'Modify Fields' : 'Extracted & Verified Fields'}
                  </span>
                  
                  {isEditing ? (
                    <div className="card border-0 bg-white rounded-4 p-4 shadow-xs mb-2">
                      <div className="row g-2">
                        <div className="col-6">
                          <label className="extra-small text-muted d-block uppercase fw-bold mb-1">Document Type</label>
                          <select
                            name="document_type"
                            value={formData.document_type}
                            onChange={handleInputChange}
                            className="form-select form-select-sm rounded-3 border-secondary-subtle"
                          >
                            <option value="Aadhaar">Aadhaar Card</option>
                            <option value="PAN">PAN Card</option>
                            <option value="Voter ID">Voter ID</option>
                            <option value="Driving License">Driving License</option>
                            <option value="Unknown">Unknown</option>
                          </select>
                        </div>
                        <div className="col-6">
                          <label className="extra-small text-muted d-block uppercase fw-bold mb-1">Number</label>
                          <input
                            type="text"
                            name="document_number"
                            value={formData.document_number}
                            onChange={handleInputChange}
                            className="form-control form-control-sm rounded-3 border-secondary-subtle font-monospace"
                          />
                        </div>
                        <div className="col-12 border-top pt-1.5">
                          <label className="extra-small text-muted d-block uppercase fw-bold mb-1">Card Holder Name</label>
                          <input
                            type="text"
                            name="name"
                            value={formData.name}
                            onChange={handleInputChange}
                            className="form-control form-control-sm rounded-3 border-secondary-subtle"
                          />
                        </div>
                        <div className="col-6 border-top pt-1.5">
                          <label className="extra-small text-muted d-block uppercase fw-bold mb-1">Age / Date of Birth</label>
                          <input
                            type="text"
                            name="age_or_dob"
                            value={formData.age_or_dob}
                            onChange={handleInputChange}
                            className="form-control form-control-sm rounded-3 border-secondary-subtle"
                          />
                        </div>
                        <div className="col-6 border-top pt-1.5">
                          <label className="extra-small text-muted d-block uppercase fw-bold mb-1">Gender</label>
                          <select
                            name="gender"
                            value={formData.gender}
                            onChange={handleInputChange}
                            className="form-select form-select-sm rounded-3 border-secondary-subtle"
                          >
                            <option value="">Select gender</option>
                            <option value="Male">Male</option>
                            <option value="Female">Female</option>
                            <option value="Transgender">Transgender</option>
                            <option value="Other">Other</option>
                          </select>
                        </div>
                        <div className="col-12 border-top pt-1.5">
                          <label className="extra-small text-muted d-block uppercase fw-bold mb-1">Address</label>
                          <textarea
                            name="address"
                            value={formData.address}
                            onChange={handleInputChange}
                            rows="4"
                            className="form-control form-control-sm rounded-3 border-secondary-subtle small"
                            style={{ resize: 'none', overflowY: 'hidden' }}
                          />
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div className="card border-0 bg-white rounded-4 p-4 shadow-xs mb-3">
                      <div className="row g-3">
                        <div className="col-6">
                          <span className="extra-small text-muted d-block uppercase fw-semibold">Document Type</span>
                          <span className="fw-semibold text-primary font-outfit">{record.document_type}</span>
                        </div>
                        <div className="col-6">
                          <span className="extra-small text-muted d-block uppercase fw-semibold">Number</span>
                          <code className="text-dark fw-bold font-monospace">{record.document_number}</code>
                        </div>
                        <div className="col-12 border-top pt-2.5">
                          <span className="extra-small text-muted d-block uppercase fw-semibold">Card Holder Name</span>
                          <span className="fw-semibold text-dark-emphasis fs-6">{record.name || 'Not Found'}</span>
                        </div>
                        <div className="col-6 border-top pt-2.5">
                          <span className="extra-small text-muted d-block uppercase fw-semibold">Age / Date of Birth</span>
                          <span className="text-dark fw-semibold">{record.age_or_dob || 'Not Available'}</span>
                        </div>
                        <div className="col-6 border-top pt-2.5 border-start">
                          <span className="extra-small text-muted d-block uppercase fw-semibold">Gender</span>
                          <span className="text-dark fw-semibold">{record.gender || 'Not Available'}</span>
                        </div>
                        <div className="col-12 border-top pt-2.5">
                          <span className="extra-small text-muted d-block uppercase fw-semibold">Address</span>
                          <span className="text-dark small d-block" style={{ lineHeight: '1.4' }}>
                            {record.address || 'Not Available'}
                          </span>
                        </div>
                      </div>
                    </div>
                  )}

                  <span className="extra-small text-muted d-block">
                    Submission Date: <strong>{formatDate(record.created_at)}</strong>
                  </span>
                </div>

              </div>
            </div>

            {/* Footer */}
            <div className="modal-footer border-0 bg-white p-3 d-flex justify-content-between">
              <div>
                {!isEditing && (
                  <button 
                    type="button" 
                    className="btn btn-outline-secondary px-3.5 rounded-3 font-outfit d-flex align-items-center gap-1.5"
                    onClick={() => setIsEditing(true)}
                  >
                    <FiEdit size={14} /> Edit Details
                  </button>
                )}
              </div>
              <div className="d-flex gap-2">
                {isEditing ? (
                  <>
                    <button 
                      type="button" 
                      className="btn btn-success px-4 rounded-3 font-outfit d-flex align-items-center gap-1.5"
                      onClick={handleSaveChanges}
                      disabled={isSaving || isReuploading}
                    >
                      <FiSave size={14} /> {isSaving ? 'Saving...' : 'Save Changes'}
                    </button>
                    <button 
                      type="button" 
                      className="btn btn-light border px-4 rounded-3 font-outfit"
                      onClick={() => setIsEditing(false)}
                      disabled={isSaving || isReuploading}
                    >
                      Cancel
                    </button>
                  </>
                ) : (
                  <button type="button" className="btn btn-dark px-4 rounded-3 font-outfit" onClick={onClose}>
                    Close View
                  </button>
                )}
              </div>
            </div>
            
          </div>
        </div>
      </div>

      {/* Selfie capture prompt overlay */}
      {showSelfiePrompt && (
        <>
          <div className="modal-backdrop fade show" style={{ zIndex: 1065 }}></div>
          <div className="modal show d-block fade animate-fade-in" style={{ zIndex: 1070 }} role="dialog">
            <div className="modal-dialog modal-dialog-centered" style={{ maxWidth: '420px' }}>
              <div className="modal-content border-0 shadow-lg rounded-4 overflow-hidden">
                <div className="modal-header border-0 bg-dark text-white p-3">
                  <h6 className="modal-title font-outfit fw-bold mb-0">Biometric Verification Required</h6>
                  <button 
                    type="button" 
                    className="btn-close btn-close-white shadow-none" 
                    onClick={() => {
                      stopWebcam();
                      setShowSelfiePrompt(false);
                    }}
                    aria-label="Close"
                  ></button>
                </div>
                <div className="modal-body text-center p-4 bg-light">
                  <FiCamera size={40} className="text-primary mb-3" />
                  <h6 className="fw-bold text-dark font-outfit mb-2">Capture Live Selfie</h6>
                  <p className="text-muted small mb-4">
                    To reupload this document, please capture a new live selfie of the person first for biometric comparison.
                  </p>

                  {webcamActive ? (
                    <div className="d-flex flex-column align-items-center gap-3">
                      <div className="position-relative border rounded-4 overflow-hidden bg-black shadow-inner" style={{ width: '280px', height: '280px' }}>
                        <video 
                          ref={videoRef} 
                          autoPlay 
                          playsInline 
                          muted 
                          style={{ width: '100%', height: '100%', objectFit: 'cover', transform: 'scaleX(-1)' }} 
                        />
                      </div>
                      <button 
                        type="button" 
                        onClick={captureSelfie} 
                        className="btn btn-primary px-4 py-2 rounded-pill font-outfit shadow-sm fw-semibold"
                      >
                        Capture Selfie
                      </button>
                    </div>
                  ) : (
                    <button 
                      type="button" 
                      onClick={startWebcam} 
                      className="btn btn-primary px-4 py-2.5 rounded-pill font-outfit shadow-sm fw-semibold d-inline-flex align-items-center gap-2"
                    >
                      <FiCamera size={16} /> Open Webcam
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>
        </>
      )}
    </>
  );
};

export default RecordDetailsModal;
