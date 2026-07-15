import React, { useState, useEffect } from 'react';
import { FiInfo, FiEdit, FiSave, FiX, FiUpload } from 'react-icons/fi';
import apiService from '../services/api';

const RecordDetailsModal = ({ record, isOpen, isEditMode, onClose }) => {
  const [isEditing, setIsEditing] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [isReuploading, setIsReuploading] = useState(false);
  const [uploadedImagePath, setUploadedImagePath] = useState('');
  const [newExtractedText, setNewExtractedText] = useState('');
  const [newAccuracy, setNewAccuracy] = useState(0);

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

  const handleInputChange = (e) => {
    const { name, value } = e.target;
    setFormData(prev => ({ ...prev, [name]: value }));
  };

  const handleReuploadFile = async (e) => {
    const file = e.target.files[0];
    if (!file) return;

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

      const response = await apiService.uploadOnlyDocument(file, coords.latitude, coords.longitude);
      if (response && response.image_path) {
        setUploadedImagePath(response.image_path);
        alert("New image uploaded successfully!");
      }
    } catch (err) {
      console.error(err);
      alert("Failed to upload new document image.");
    } finally {
      setIsReuploading(false);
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
        status: record.status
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
        <div className="modal-dialog modal-lg modal-dialog-centered" role="document">
          <div className="modal-content border-0 shadow-lg rounded-4 overflow-hidden">
            
            {/* Header */}
            <div className="modal-header border-0 bg-dark text-white p-4">
              <div className="d-flex align-items-center gap-2">
                <FiInfo size={20} className="text-primary-subtle" />
                <h5 className="modal-title font-outfit fw-bold mb-0">
                  {isEditing ? 'Edit Record Details' : 'Record Details'} - ID #{record.id}
                </h5>
              </div>
              <button type="button" className="btn-close btn-close-white shadow-none" onClick={onClose} aria-label="Close"></button>
            </div>

            {/* Body */}
            <div className="modal-body p-4 bg-light">
              <div className="row g-4">
                
                {/* Left Column: Image Preview */}
                <div className="col-md-5 d-flex flex-column">
                  <span className="small fw-bold text-secondary mb-2 d-block">Document Image</span>
                  <div className="border rounded-4 bg-white p-2 d-flex align-items-center justify-content-center overflow-hidden shadow-xs" style={{ minHeight: '220px', flex: 1 }}>
                    <img 
                      src={apiService.getImageUrl(uploadedImagePath || record.image_path)} 
                      alt="Document Scan" 
                      className="img-fluid rounded-3" 
                      style={{ maxHeight: '280px', objectFit: 'contain' }}
                      onError={(e) => {
                        e.target.onerror = null;
                        e.target.src = 'https://placehold.co/400x300?text=Image+Not+Found';
                      }}
                    />
                  </div>
                  {isEditing ? (
                    <div className="mt-3 text-center">
                      <label className="btn btn-sm btn-outline-primary px-3 rounded-pill cursor-pointer d-flex align-items-center justify-content-center gap-1.5 w-100 py-2">
                        <FiUpload size={14} />
                        {isReuploading ? 'Uploading Image...' : 'Reupload Image'}
                        <input 
                          type="file" 
                          accept="image/*" 
                          className="d-none" 
                          onChange={handleReuploadFile}
                          disabled={isReuploading}
                        />
                      </label>
                    </div>
                  ) : (
                    <span className="extra-small text-muted text-center mt-2">
                      Saved path: <code>{uploadedImagePath || record.image_path}</code>
                    </span>
                  )}
                </div>

                {/* Right Column: Fields */}
                <div className="col-md-7">
                  <span className="small fw-bold text-secondary mb-2 d-block">
                    {isEditing ? 'Modify Fields' : 'Extracted & Verified Fields'}
                  </span>
                  
                  {isEditing ? (
                    <div className="card border-0 bg-white rounded-4 p-3 shadow-xs mb-3">
                      <div className="row g-3">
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
                        <div className="col-12 border-top pt-2">
                          <label className="extra-small text-muted d-block uppercase fw-bold mb-1">Card Holder Name</label>
                          <input
                            type="text"
                            name="name"
                            value={formData.name}
                            onChange={handleInputChange}
                            className="form-control form-control-sm rounded-3 border-secondary-subtle"
                          />
                        </div>
                        <div className="col-6 border-top pt-2">
                          <label className="extra-small text-muted d-block uppercase fw-bold mb-1">Age / Date of Birth</label>
                          <input
                            type="text"
                            name="age_or_dob"
                            value={formData.age_or_dob}
                            onChange={handleInputChange}
                            className="form-control form-control-sm rounded-3 border-secondary-subtle"
                          />
                        </div>
                        <div className="col-6 border-top pt-2">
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
                        <div className="col-12 border-top pt-2">
                          <label className="extra-small text-muted d-block uppercase fw-bold mb-1">Accuracy (%)</label>
                          <input
                            type="number"
                            name="accuracy"
                            value={newAccuracy}
                            onChange={(e) => setNewAccuracy(Number(e.target.value))}
                            className="form-control form-control-sm rounded-3 border-secondary-subtle"
                          />
                        </div>
                        <div className="col-12 border-top pt-2">
                          <label className="extra-small text-muted d-block uppercase fw-bold mb-1">Address</label>
                          <textarea
                            name="address"
                            value={formData.address}
                            onChange={handleInputChange}
                            rows="3"
                            className="form-control form-control-sm rounded-3 border-secondary-subtle small"
                          />
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div className="card border-0 bg-white rounded-4 p-3 shadow-xs mb-3">
                      <div className="row g-3">
                        <div className="col-6">
                          <span className="extra-small text-muted d-block uppercase fw-semibold">Document Type</span>
                          <span className="fw-semibold text-primary font-outfit">{record.document_type}</span>
                        </div>
                        <div className="col-6">
                          <span className="extra-small text-muted d-block uppercase fw-semibold">Number</span>
                          <code className="text-dark fw-bold font-monospace">{record.document_number}</code>
                        </div>
                        <div className="col-12 border-top pt-2">
                          <span className="extra-small text-muted d-block uppercase fw-semibold">Card Holder Name</span>
                          <span className="fw-semibold text-dark-emphasis">{record.name || 'Not Found'}</span>
                        </div>
                        <div className="col-12 border-top pt-2">
                          <span className="extra-small text-muted d-block uppercase fw-semibold">Age / Date of Birth</span>
                          <span className="text-dark">{record.age_or_dob || 'Not Available'}</span>
                        </div>
                        <div className="col-12 border-top pt-2">
                          <span className="extra-small text-muted d-block uppercase fw-semibold">Gender</span>
                          <span className="text-dark">{record.gender || 'Not Available'}</span>
                        </div>
                        <div className="col-12 border-top pt-2">
                          <span className="extra-small text-muted d-block uppercase fw-semibold">Accuracy</span>
                          <span className="text-dark fw-bold">{record.accuracy !== null && record.accuracy !== undefined ? `${record.accuracy}%` : 'Not Available'}</span>
                        </div>
                        <div className="col-12 border-top pt-2">
                          <span className="extra-small text-muted d-block uppercase fw-semibold">Address</span>
                          <span className="text-dark small d-block" style={{ lineHeight: '1.4' }}>
                            {record.address || 'Not Available'}
                          </span>
                        </div>
                      </div>
                    </div>
                  )}

                  <span className="extra-small text-muted d-block">
                    Verification Date: <strong>{formatDate(record.created_at)}</strong>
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
    </>
  );
};

export default RecordDetailsModal;
