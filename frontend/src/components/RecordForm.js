import React, { useState, useEffect } from 'react';
import { FiSave, FiAlertCircle, FiCheckCircle } from 'react-icons/fi';

const RecordForm = ({ extractedData, onSave, onReset, isSaving }) => {
  const [formData, setFormData] = useState({
    name: '',
    document_type: 'Unknown',
    document_number: '',
    age_or_dob: '',
    gender: '',
    address: '',
    image_path: '',
    extracted_text: '',
    accuracy: null,
    is_flagged: false,
    flagged_reasons: '',
    selfie_path: '',
    biometric_score: null,
    biometric_status: 'Not Performed'
  });

  const [validationErrors, setValidationErrors] = useState({});

  // 1. Update form data when parent extractedData changes (e.g. after backend OCR finishes)
  useEffect(() => {
    if (extractedData) {
      setFormData({
        name: extractedData.name || '',
        document_type: extractedData.document_type || 'Unknown',
        document_number: extractedData.document_number || '',
        age_or_dob: extractedData.dob || extractedData.age_or_dob || '',
        gender: extractedData.gender || '',
        address: extractedData.address || '',
        image_path: extractedData.image_path || '',
        extracted_text: extractedData.raw_text || extractedData.extracted_text || '',
        accuracy: extractedData.accuracy !== undefined ? extractedData.accuracy : null,
        is_flagged: extractedData.is_flagged || false,
        flagged_reasons: extractedData.reasons ? extractedData.reasons.join(', ') : '',
        selfie_path: extractedData.selfie_path || '',
        biometric_score: extractedData.biometric_score !== undefined ? extractedData.biometric_score : null,
        biometric_status: extractedData.biometric_status || 'Not Performed'
      });
      setValidationErrors({});
    } else {
      clearForm();
    }
  }, [extractedData]);

  const clearForm = () => {
    setFormData({
      name: '',
      document_type: 'Unknown',
      document_number: '',
      age_or_dob: '',
      gender: '',
      address: '',
      image_path: '',
      extracted_text: '',
      accuracy: null,
      is_flagged: false,
      flagged_reasons: '',
      selfie_path: '',
      biometric_score: null,
      biometric_status: 'Not Performed'
    });
    setValidationErrors({});
  };

  // 2. Perform validation checks based on document type
  const validateField = (name, value, type = formData.document_type) => {
    let error = '';
    
    if (name === 'document_type') {
      if (!value || value === 'Unknown') {
        error = 'Document type is required.';
      }
    }
    
    if (name === 'document_number') {
      if (!value || !value.trim()) {
        error = 'Document number is required.';
      } else {
        const cleanVal = value.replace(/\s/g, ''); // Remove spaces for regex tests
        
        if (type === 'Aadhaar') {
          const aadhaarRegex = /^\d{12}$/;
          if (!aadhaarRegex.test(cleanVal)) {
            error = 'Aadhaar Card must be a 12-digit number (e.g., 1234 5678 9012).';
          }
        } else if (type === 'PAN') {
          const panRegex = /^[A-Z]{5}[0-9]{4}[A-Z]$/;
          if (!panRegex.test(cleanVal.toUpperCase())) {
            error = 'PAN Card must match standard format (e.g., ABCDE1234F).';
          }
        } else if (type === 'Driving License') {
          // Indian Driving License length is usually 15 or 16 characters including code
          if (cleanVal.length < 9) {
            error = 'Driving License format invalid. Standard Indian DL format expected.';
          }
        }
      }
    }

    if (name === 'name' && (!value || !value.trim())) {
      error = 'Name is required.';
    }

    if (name === 'age_or_dob' && (!value || !value.trim())) {
      error = 'Date of birth is required.';
    }

    return error;
  };

  // 3. Handle changes in inputs
  const handleInputChange = (e) => {
    const { name, value } = e.target;
    
    setFormData(prev => {
      const updated = { ...prev, [name]: value };
      
      // If document type changes, revalidate the document number
      if (name === 'document_type') {
        const docNumErr = validateField('document_number', prev.document_number, value);
        setValidationErrors(errs => ({ ...errs, document_number: docNumErr }));
      } else {
        const fieldError = validateField(name, value);
        setValidationErrors(errs => ({ ...errs, [name]: fieldError }));
      }
      
      return updated;
    });
  };

  // 4. Handle Save button click
  const handleSubmit = (e) => {
    e.preventDefault();

    if (!formData.image_path || !formData.image_path.trim()) {
      alert("No document uploaded. Please upload a document and run the 'Extract Data' step first.");
      return;
    }

    // Validate all fields before submitting
    const nameError = validateField('name', formData.name);
    const numError = validateField('document_number', formData.document_number);
    const dobError = validateField('age_or_dob', formData.age_or_dob);
    const typeError = validateField('document_type', formData.document_type);

    const errors = {};
    if (nameError) errors.name = nameError;
    if (numError) errors.document_number = numError;
    if (dobError) errors.age_or_dob = dobError;
    if (typeError) errors.document_type = typeError;

    setValidationErrors(errors);

    if (Object.keys(errors).length > 0) {
      return; // Stop execution if validation errors exist
    }

    onSave({
      name: formData.name,
      address: formData.address,
      age_or_dob: formData.age_or_dob,
      gender: formData.gender,
      document_type: formData.document_type,
      document_number: formData.document_number,
      image_path: formData.image_path,
      extracted_text: formData.extracted_text,
      accuracy: formData.accuracy,
      is_flagged: formData.is_flagged,
      flagged_reasons: formData.flagged_reasons,
      selfie_path: formData.selfie_path,
      biometric_score: formData.biometric_score,
      biometric_status: formData.biometric_status
    });
  };

return (
  <div className="card border-0 shadow-sm rounded-4 p-4 h-100">
    <h5 className="font-outfit fw-bold text-dark mb-3">2. Verify & Save Details</h5>

    {!extractedData && (
      <div className="alert alert-light border rounded-3 py-2 px-3 d-flex align-items-center gap-2 mb-3 text-muted">
        <FiAlertCircle size={16} className="flex-shrink-0" />
        <p className="mb-0 extra-small">
          Upload a document image in Step 1 and click "Extract Data" to auto-populate the fields below — or fill them in manually.
        </p>
      </div>
    )}
    <form onSubmit={handleSubmit} className="d-flex flex-column justify-content-between h-100">
          <div>
            {formData.is_flagged && (
              <div className="alert alert-danger border-danger-subtle rounded-3 p-3 mb-3 d-flex align-items-start gap-2 shadow-xs">
                <span className="fs-6 text-danger" style={{ marginTop: '-2px' }}>⚠️</span>
                <div>
                  <h6 className="alert-heading fw-bold text-danger mb-1 font-outfit extra-small">
                    Image Tampering/Forgery Detected
                  </h6>
                  <p className="extra-small m-0 text-danger-emphasis" style={{ fontSize: '0.75rem' }}>
                    Flagged anomalies: {formData.flagged_reasons}
                  </p>
                </div>
              </div>
            )}
            <div className="row g-3">
              {/* Document Type Dropdown */}
              <div className="col-md-6">
                <label className="form-label small fw-bold text-secondary">Document Type</label>
                <select
                  name="document_type"
                  value={formData.document_type}
                  onChange={handleInputChange}
                  className={`form-select rounded-3 border-secondary-subtle ${
                    validationErrors.document_type ? 'is-invalid' : ''
                  }`}
                >
                  <option value="Unknown">Select Document Type</option>
                  <option value="Aadhaar">Aadhaar Card</option>
                  <option value="PAN">PAN Card</option>
                  <option value="Voter ID">Voter ID</option>
                  <option value="Driving License">Driving License</option>
                </select>
                {validationErrors.document_type && (
                  <div className="invalid-feedback extra-small">{validationErrors.document_type}</div>
                )}
              </div>

              {/* Document Number Field */}
              <div className="col-md-6">
                <label className="form-label small fw-bold text-secondary d-flex justify-content-between align-items-center">
                  Document Number
                  {formData.document_number && !validationErrors.document_number && (
                    <FiCheckCircle className="text-success" />
                  )}
                </label>
                <input
                  type="text"
                  name="document_number"
                  value={formData.document_number}
                  onChange={handleInputChange}
                  placeholder={`Enter ${formData.document_type} number`}
                  className={`form-control rounded-3 border-secondary-subtle ${
                    validationErrors.document_number ? 'is-invalid' : formData.document_number ? 'is-valid' : ''
                  }`}
                />
                {validationErrors.document_number && (
                  <div className="invalid-feedback extra-small">{validationErrors.document_number}</div>
                )}
              </div>

              {/* Name Field */}
              <div className="col-12">
                <label className="form-label small fw-bold text-secondary">Full Name</label>
                <input
                  type="text"
                  name="name"
                  value={formData.name}
                  onChange={handleInputChange}
                  placeholder="Enter full name"
                  className={`form-control rounded-3 border-secondary-subtle ${
                    validationErrors.name ? 'is-invalid' : ''
                  }`}
                />
                {validationErrors.name && (
                  <div className="invalid-feedback extra-small">{validationErrors.name}</div>
                )}
              </div>

              {/* Date of Birth Field */}
              <div className="col-md-6">
                <label className="form-label small fw-bold text-secondary">Date of Birth / Year</label>
                <input
                  type="text"
                  name="age_or_dob"
                  value={formData.age_or_dob}
                  onChange={handleInputChange}
                  placeholder="DD/MM/YYYY or Year of Birth"
                  className={`form-control rounded-3 border-secondary-subtle ${
                    validationErrors.age_or_dob ? 'is-invalid' : ''
                  }`}
                />
                {validationErrors.age_or_dob && (
                  <div className="invalid-feedback extra-small">{validationErrors.age_or_dob}</div>
                )}
              </div>

              {/* Gender Field */}
              <div className="col-md-6">
                <label className="form-label small fw-bold text-secondary">Gender</label>
                <select
                  name="gender"
                  value={formData.gender}
                  onChange={handleInputChange}
                  className="form-select rounded-3 border-secondary-subtle"
                >
                  <option value="">Select gender</option>
                  <option value="Male">Male</option>
                  <option value="Female">Female</option>
                  <option value="Transgender">Transgender</option>
                  <option value="Other">Other</option>
                  <option value="Prefer not to say">Prefer not to say</option>
                </select>
              </div>

              {/* Address Field */}
              <div className="col-12">
                <label className="form-label small fw-bold text-secondary">Address</label>
                <textarea
                  name="address"
                  value={formData.address}
                  onChange={handleInputChange}
                  placeholder="Enter address details (if available)"
                  rows="3"
                  className="form-control rounded-3 border-secondary-subtle"
                />
              </div>
            </div>
            
            {/* Informational Alert */}
            <div className="alert alert-info border-0 rounded-3 mt-4 py-2 px-3 d-flex align-items-center gap-2">
              <FiAlertCircle size={16} className="text-info flex-shrink-0" />
              <p className="mb-0 extra-small text-info-emphasis">
                Check extracted fields. You can correct any mistakes directly in the form before saving.
              </p>
            </div>
          </div>

          {/* Action buttons */}
          <div className="d-flex gap-2 mt-4 pt-3 border-top">
            <button
              type="submit"
              className="btn btn-success flex-grow-1 rounded-3 fw-semibold py-2 d-flex align-items-center justify-content-center"
              disabled={isSaving}
            >
              {isSaving ? (
                <>
                  <span className="spinner-border spinner-border-sm me-2" role="status" aria-hidden="true"></span>
                  Saving...
                </>
              ) : (
                <>
                  <FiSave className="me-2" />
                  Save Record
                </>
              )}
            </button>
            <button
              type="button"
              className="btn btn-light rounded-3 text-secondary border border-secondary-subtle px-3 py-2"
              onClick={onReset}
              disabled={isSaving}
            >
              Cancel
            </button>
          </div>
        </form>
  </div>
);

};

export default RecordForm;
