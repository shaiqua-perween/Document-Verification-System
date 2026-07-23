import React, { useState, useEffect } from 'react';
import { FiCheckCircle, FiInfo } from 'react-icons/fi';
import apiService from '../services/api';
import UploadZone from '../components/UploadZone';
import RecordForm from '../components/RecordForm';
import RecordDetailsModal from '../components/RecordDetailsModal';

function UploadPage() {
  // Component State variables
  const [file, setFile] = useState(null);
  const [previewUrl, setPreviewUrl] = useState('');
  const [selfieFile, setSelfieFile] = useState(null);
  const [selfiePreviewUrl, setSelfiePreviewUrl] = useState('');
  const [extractedData, setExtractedData] = useState(null);
  const [selectedDocType, setSelectedDocType] = useState('');
  const [, setUserLocation] = useState({ latitude: null, longitude: null });
  
  // Modal states
  const [selectedRecord, setSelectedRecord] = useState(null);
  const [isDetailsOpen, setIsDetailsOpen] = useState(false);

  // Loading indicator states
  const [isLoading, setIsLoading] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  // Notification Banner states
  const [notification, setNotification] = useState(null);

  // Helper to show auto-dismissing banner alerts
  const showNotification = (type, message) => {
    setNotification({ type, message });
    setTimeout(() => {
      setNotification(null);
    }, 4500); // Dissolve banner after 4.5 seconds
  };

  // User action handlers
  const handleFileSelected = (selectedFile) => {
    setFile(selectedFile);
    setPreviewUrl(URL.createObjectURL(selectedFile));
    setExtractedData(null); // Reset previous OCR extracts
  };

  const handleSelfieSelected = (selectedSelfie) => {
    if (!selectedSelfie) {
      setSelfieFile(null);
      if (selfiePreviewUrl) {
        URL.revokeObjectURL(selfiePreviewUrl);
      }
      setSelfiePreviewUrl('');
      return;
    }
    setSelfieFile(selectedSelfie);
    setSelfiePreviewUrl(URL.createObjectURL(selectedSelfie));
    setExtractedData(null);
  };

  const getCurrentLocation = () => {
    return new Promise((resolve) => {
      if (!navigator.geolocation) {
        resolve({ latitude: null, longitude: null });
        return;
      }

      navigator.geolocation.getCurrentPosition(
        (position) => {
          resolve({
            latitude: position.coords.latitude,
            longitude: position.coords.longitude,
          });
        },
        (error) => {
          console.warn('Geolocation failed:', error);
          resolve({ latitude: null, longitude: null });
        },
        {
          enableHighAccuracy: true,
          timeout: 8000,
          maximumAge: 10000,
        }
      );
    });
  };

  // Sends the image to the FastAPI server 
  const handleExtract = async () => {
    if (!file || !selectedDocType || !selfieFile) return;
    
    setIsLoading(true);
    try {
      const coords = await getCurrentLocation();
      if (coords.latitude !== null && coords.longitude !== null) {
        setUserLocation(coords);
      } else {
        showNotification('warning', 'Location access unavailable. Upload will continue without GPS coordinates.');
      }

      const data = await apiService.uploadDocument(file, coords.latitude, coords.longitude, selfieFile);
      
      if (selectedDocType && data.document_type !== "Unknown" && data.document_type !== selectedDocType) {
        showNotification('danger', `Mismatch Error: You selected ${selectedDocType} but uploaded a ${data.document_type}.`);
        setIsLoading(false);
        return;
      }
      
      setExtractedData(data);
      let successMsg = `Extraction Complete! Classified document as ${data.document_type}. Accuracy Level: ${data.accuracy}%`;
      if (data.biometric_score !== null && data.biometric_score !== undefined) {
        successMsg += ` | Biometric Match: ${data.biometric_score}%`;
      }
      showNotification('success', successMsg);
    } catch (err) {
      const errMsg = err.response?.data?.detail || 'Failed to extract text. Make sure API Key is valid.';
      showNotification('danger', errMsg);
      console.error(err);
    } finally {
      setIsLoading(false);
    }
  };

  // Saves the edited Pydantic payload to our database
  const handleSave = async (recordPayload) => {
    // 1. Validation: Selected document type matches form document type
    if (selectedDocType && recordPayload.document_type !== selectedDocType) {
      showNotification('danger', `Mismatch Error: Form Document Type (${recordPayload.document_type}) does not match selected upload type (${selectedDocType}).`);
      return;
    }

    // 2. Validation: Form details match extracted details (if any exist)
    if (extractedData) {
      const mismatches = [];
      if (extractedData.name && recordPayload.name !== extractedData.name) mismatches.push("Name");
      if (extractedData.document_number && recordPayload.document_number !== extractedData.document_number) mismatches.push("Document Number");
      if (extractedData.dob && recordPayload.age_or_dob !== extractedData.dob) mismatches.push("Date of Birth");
      if (extractedData.gender && recordPayload.gender !== extractedData.gender) mismatches.push("Gender");
      
      if (mismatches.length > 0) {
        showNotification('danger', `Mismatch Error: Manually entered details do not match extracted details for: ${mismatches.join(", ")}`);
        return;
      }
    }

    setIsSaving(true);
    try {
      await apiService.saveRecord(recordPayload);
      let successMsg = 'Verification record successfully saved to database!';
      if (recordPayload.biometric_score !== null && recordPayload.biometric_score !== undefined) {
        successMsg += ` (Biometric Match: ${recordPayload.biometric_score}%)`;
      }
      showNotification('success', successMsg);
      
      // Clear forms after successful save
      handleReset();
    } catch (err) {
      const errMsg = err.response?.data?.detail || 'Failed to save record to database.';
      showNotification('danger', errMsg);
      console.error(err);
    } finally {
      setIsSaving(false);
    }
  };

  // Resets the active uploader and editor states back to empty
  const handleReset = () => {
    setFile(null);
    if (previewUrl) {
      URL.revokeObjectURL(previewUrl); // Clean browser memory leak
    }
    setPreviewUrl('');
    setSelfieFile(null);
    if (selfiePreviewUrl) {
      URL.revokeObjectURL(selfiePreviewUrl);
    }
    setSelfiePreviewUrl('');
    setExtractedData(null);
  };

  const openDetailsModal = (record) => {
    setSelectedRecord(record);
    setIsDetailsOpen(true);
  };

  return (
    <div className="container-fluid py-4 position-relative">
      
      {/* Welcome Branding Header */}
      <div className="mb-4 pb-3 border-bottom border-secondary border-opacity-10">
        <h2 className="fw-bold text-dark font-outfit m-0">Upload & Verify Documents</h2>
        <p className="text-muted m-0 small">Process Aadhaar, PAN, Voter ID or Driving License. Extracted data will automatically be populated below.</p>
      </div>

      {/* Floating Toast Notification Banner */}
      {notification && (
        <div 
          className={`alert alert-${notification.type} border-0 shadow rounded-3 px-4 py-3 mb-4 animate-fade-in d-flex align-items-center gap-3`} 
          role="alert"
          style={{ 
            position: 'fixed', 
            top: '50%', 
            left: '50%', 
            transform: 'translate(-50%, -50%)',
            zIndex: 9999, 
            minWidth: '320px', 
            maxWidth: '550px' 
          }}
        >
          {notification.type === 'success' ? (
            <FiCheckCircle size={22} className="text-success flex-shrink-0" />
          ) : (
            <FiInfo size={22} className="text-danger flex-shrink-0" />
          )}
          <div className="small fw-semibold">{notification.message}</div>
        </div>
      )}

      <div className="row g-4">
        {/* Step 1: Uploading Column */}
        <div className="col-lg-5 col-12">
          <UploadZone
            file={file}
            previewUrl={previewUrl}
            onFileSelected={handleFileSelected}
            selfieFile={selfieFile}
            selfiePreviewUrl={selfiePreviewUrl}
            onSelfieSelected={handleSelfieSelected}
            onExtract={handleExtract}
            isLoading={isLoading}
            onReset={handleReset}
            selectedDocType={selectedDocType}
            setSelectedDocType={setSelectedDocType}
          />
        </div>

        {/* Step 2: Verification Form Column */}
        <div className="col-lg-7 col-12">
          <RecordForm
            extractedData={extractedData}
            onSave={handleSave}
            onReset={handleReset}
            isSaving={isSaving}
          />
        </div>

      </div>

      {/* Details Dialog Modal */}
      <RecordDetailsModal
        record={selectedRecord}
        isOpen={isDetailsOpen}
        onClose={() => {
          setIsDetailsOpen(false);
          setSelectedRecord(null);
        }}
      />
    </div>
  );
}

export default UploadPage;
