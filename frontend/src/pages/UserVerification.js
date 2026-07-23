import React, { useState, useEffect } from 'react';
import { FiCheck, FiX, FiLayers, FiAlertCircle, FiUser, FiClock, FiFileText, FiShare2, FiDownloadCloud, FiSearch } from 'react-icons/fi';
import apiService from '../services/api';

const getAIVerificationSummary = (record) => {
  if (!record) return 'No record selected.';

  const parts = [];

  // Forgery / Tampering
  if (!record.image_path || !record.image_path.trim()) {
    parts.push('No document image available for verification.');
  } else if (record.is_flagged) {
    parts.push('Document appears suspicious — possible forgery or metadata tampering detected.');
  } else {
    parts.push('Document appears authentic.');
  }

  // Biometric
  if (record.biometric_status && (record.biometric_status.toLowerCase() === 'pass' || record.biometric_status.toLowerCase() === 'verified')) {
    parts.push('Biometric verification passed.');
  } else if (record.biometric_status && (record.biometric_status.toLowerCase() === 'fail' || record.biometric_status.toLowerCase() === 'failed')) {
    parts.push('Biometric verification failed.');
  } else {
    parts.push('Biometric verification not done.');
  }

  // Completeness check
  const missingFields = [];
  if (!record.name) missingFields.push('name');
  if (!record.document_number) missingFields.push('document number');
  if (!record.age_or_dob) missingFields.push('date of birth');
  if (!record.gender) missingFields.push('gender');
  if (!record.address) missingFields.push('address');

  if (missingFields.length === 0) {
    parts.push('Complete document: all fields are present.');
  } else {
    parts.push(`Incomplete document: ${missingFields.join(', ')} is not available.`);
  }

  return parts.join(' ');
};

function UserVerification() {
  const [records, setRecords] = useState([]);
  const [selectedRecord, setSelectedRecord] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [remarks, setRemarks] = useState('');
  const [notification, setNotification] = useState(null);
  const [showDetails, setShowDetails] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [filterStatus, setFilterStatus] = useState('All');
  const [filterDocType, setFilterDocType] = useState('All');
  const [sortBy, setSortBy] = useState('newest');
  const [currentPage, setCurrentPage] = useState(1);
  const [rowsPerPage, setRowsPerPage] = useState(10);

  const filteredRecords = records.filter((record) => {
    const term = searchTerm.toLowerCase();
    const matchesSearch =
      !term ||
      (record.name && record.name.toLowerCase().includes(term)) ||
      (record.document_type && record.document_type.toLowerCase().includes(term)) ||
      (record.document_number && record.document_number.toLowerCase().includes(term)) ||
      (record.status && record.status.toLowerCase().includes(term));
    const matchesStatus = filterStatus === 'All' ||
      (record.status && record.status.toLowerCase() === filterStatus.toLowerCase());
    const matchesDocType = filterDocType === 'All' ||
      (record.document_type && record.document_type.toLowerCase() === filterDocType.toLowerCase());
    return matchesSearch && matchesStatus && matchesDocType;
  }).sort((a, b) => {
    if (sortBy === 'newest') return new Date(b.created_at) - new Date(a.created_at);
    if (sortBy === 'oldest') return new Date(a.created_at) - new Date(b.created_at);
    if (sortBy === 'name') return (a.name || '').localeCompare(b.name || '');
    if (sortBy === 'accuracy') return (b.accuracy || 0) - (a.accuracy || 0);
    return 0;
  });

  const totalPages = Math.max(1, Math.ceil(filteredRecords.length / rowsPerPage));
  const paginatedRecords = filteredRecords.slice(
    (currentPage - 1) * rowsPerPage,
    currentPage * rowsPerPage
  );

  useEffect(() => {
    fetchRecords();
  }, []);

  const fetchRecords = async () => {
    try {
      setLoading(true);
      const data = await apiService.getAllRecords();
      setRecords(data);
      if (!selectedRecord && data.length > 0) {
        const firstPending = data.find(r => r.status === 'Pending') || data[0];
        setSelectedRecord(firstPending);
        setRemarks(firstPending.remarks || '');
      }
      setError(null);
    } catch (err) {
      console.error(err);
      setError("Failed to connect to backend server. Make sure FastAPI is running on port 8000.");
    } finally {
      setLoading(false);
    }
  };

  const handleUpdateStatus = async (recordId, newStatus) => {
    try {
      await apiService.updateRecordStatus(recordId, newStatus, remarks);
      showNotification('success', `Document DV-${recordId} status updated to: ${newStatus}`);
      fetchRecords();
      if (selectedRecord && selectedRecord.id === recordId) {
        setSelectedRecord({ ...selectedRecord, status: newStatus, remarks: remarks });
      }
      setRemarks('');
    } catch (err) {
      console.error(err);
      showNotification('danger', `Failed to update document status.`);
    }
  };

  const showNotification = (type, message) => {
    setNotification({ type, message });
    setTimeout(() => {
      setNotification(null);
    }, 4000);
  };

  const handleExport = () => {
    const csvRows = [
      ['ID', 'Name', 'Document Type', 'Document Number', 'Status', 'Created At'],
      ...records.map(r => [r.id, r.name, r.document_type, r.document_number, r.status, r.created_at])
    ];
    const csvContent = csvRows.map(row => row.join(',')).join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'verification_records.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleDownloadJSON = () => {
    const blob = new Blob([JSON.stringify(records, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'verification_records.json';
    a.click();
    URL.revokeObjectURL(url);
  };

  const getStatusBadgeClass = (status) => {
    switch (status) {
      case 'Verified': return 'bg-success-subtle text-success border border-success-subtle';
      case 'Rejected': return 'bg-danger-subtle text-danger border border-danger-subtle';
      case 'Returned': return 'bg-warning-subtle text-warning border border-warning-subtle';
      default: return 'bg-warning-subtle text-warning border border-warning-subtle';
    }
  };

  const formatDate = (dateStr) => {
    try {
      const date = new Date(dateStr);
      return date.toLocaleDateString('en-CA');
    } catch (e) {
      return dateStr;
    }
  };

  const renderRecordDetails = () => {
    if (!selectedRecord) return null;

    return (
      <div className="card border-0 shadow-sm rounded-4 overflow-hidden d-flex flex-column" style={{ height: 'calc(100vh - 145px)', minHeight: '500px' }}>
        {/* Dark Modal-style Header — compact, flex-shrink-0 so it never grows */}
        <div className="modal-header border-0 bg-dark text-white px-3 py-2 d-flex align-items-center justify-content-between flex-shrink-0">
          <div className="d-flex align-items-center gap-2">
            <span className="text-primary-subtle">ℹ️</span>
            <h5 className="modal-title font-outfit fw-bold mb-0" style={{ fontSize: '0.92rem' }}>
              Record Details - ID #{selectedRecord.id}
            </h5>
          </div>
          <button
            type="button"
            className="btn-close btn-close-white shadow-none"
            onClick={() => setShowDetails(false)}
            aria-label="Close"
            style={{ fontSize: '0.8rem' }}
          ></button>
        </div>

        {/* Body — strictly contained, never overflows card */}
        <div
          className="card-body p-2.5 bg-light d-flex flex-column overflow-hidden"
          style={{ flex: '1 1 0', minHeight: '0' }}
        >
          {selectedRecord.is_flagged && (
            <div className="alert alert-danger border-danger-subtle rounded-2 px-2 py-1.5 mb-2 d-flex align-items-center gap-1.5 flex-shrink-0" style={{ fontSize: '0.76rem' }}>
              <span className="text-danger">⚠️</span>
              <div><strong className="text-danger">Forgery Alert: </strong>
                <span className="text-danger-emphasis">{selectedRecord.flagged_reasons || 'High-frequency image forgery flagged.'}</span>
              </div>
            </div>
          )}

          {/* Two-column grid */}
          <div className="row g-2 align-items-stretch" style={{ flex: '1 1 0', minHeight: '0', margin: '0', height: '100%' }}>
            {/* ── LEFT: Document Image + Selfie, each takes 50% of column height ── */}
            <div className="col-5 d-flex flex-column gap-2" style={{ height: '100%', minHeight: '0' }}>

              {/* Document Image */}
              <div className="d-flex flex-column" style={{ flex: '1 1 0', minHeight: '0' }}>
                <span className="fw-bold text-secondary d-block mb-1" style={{ fontSize: '0.72rem', flexShrink: 0 }}>Document Image</span>
                <div className="border rounded-3 bg-white d-flex align-items-center justify-content-center overflow-hidden shadow-sm" style={{ flex: '1 1 0', minHeight: '0' }}>
                  <img
                    src={`http://localhost:8000/${selectedRecord.image_path}`}
                    alt="Document Scan"
                    style={{ maxWidth: '100%', maxHeight: '100%', objectFit: 'contain', padding: '6px' }}
                    onError={(e) => { e.target.onerror = null; e.target.src = 'https://placehold.co/400x260?text=Not+Found'; }}
                  />
                </div>
              </div>

              {/* Live Selfie */}
              <div className="d-flex flex-column" style={{ flex: '1 1 0', minHeight: '0' }}>
                <span className="fw-bold text-secondary d-block mb-1" style={{ fontSize: '0.72rem', flexShrink: 0 }}>Live Selfie Portrait</span>
                <div className="border rounded-3 bg-white d-flex align-items-center justify-content-center overflow-hidden shadow-sm" style={{ flex: '1 1 0', minHeight: '0' }}>
                  {selectedRecord.selfie_path ? (
                    <img
                      src={`http://localhost:8000/${selectedRecord.selfie_path}`}
                      alt="Live Selfie"
                      style={{ maxWidth: '100%', maxHeight: '100%', objectFit: 'contain', padding: '6px' }}
                      onError={(e) => { e.target.onerror = null; e.target.src = 'https://placehold.co/400x260?text=Not+Found'; }}
                    />
                  ) : (
                    <span className="text-muted" style={{ fontSize: '0.75rem' }}>No selfie captured</span>
                  )}
                </div>
              </div>
            </div>

            {/* ── RIGHT: Extracted Fields (top 60%) + AI Summary (bottom 40%) ── */}
            <div className="col-7 d-flex flex-column gap-2" style={{ height: '100%', minHeight: '0' }}>

              {/* Extracted Fields */}
              <div className="d-flex flex-column" style={{ flex: '3 1 0', minHeight: '0' }}>
                <span className="fw-bold text-secondary d-block mb-1" style={{ fontSize: '0.72rem', flexShrink: 0 }}>Extracted &amp; Verified Fields</span>
                <div className="card border-0 bg-white rounded-3 shadow-sm overflow-hidden" style={{ flex: '1 1 0', minHeight: '0', overflowY: 'auto', overflowX: 'hidden' }}>
                  <div className="p-2.5">
                    <div className="row g-0">
                      <div className="col-6 pb-2 ps-3 pe-2 pt-2">
                        <span className="d-block text-muted fw-semibold mb-0.5" style={{ fontSize: '0.62rem', textTransform: 'uppercase' }}>Document Type</span>
                        <span className="fw-semibold text-primary font-outfit" style={{ fontSize: '0.9rem' }}>{selectedRecord.document_type}</span>
                      </div>
                      <div className="col-6 pb-2 ps-3 pe-2 pt-2">
                        <span className="d-block text-muted fw-semibold mb-0.5" style={{ fontSize: '0.62rem', textTransform: 'uppercase' }}>Number</span>
                        <code className="text-dark fw-bold" style={{ fontSize: '0.85rem' }}>{selectedRecord.document_number}</code>
                      </div>
                      <div className="col-12 border-top pt-3 pb-2 ps-3 pe-2">
                        <span className="d-block text-muted fw-semibold mb-0.5" style={{ fontSize: '0.62rem', textTransform: 'uppercase' }}>Card Holder Name</span>
                        <span className="fw-bold text-dark-emphasis" style={{ fontSize: '1.02rem' }}>{selectedRecord.name || 'Not Found'}</span>
                      </div>
                      <div className="col-6 border-top pt-3 pb-2 ps-3 pe-2">
                        <span className="d-block text-muted fw-semibold mb-0.5" style={{ fontSize: '0.62rem', textTransform: 'uppercase' }}>Age / Date of Birth</span>
                        <span className="text-dark fw-semibold" style={{ fontSize: '0.88rem' }}>{selectedRecord.age_or_dob || 'Not Available'}</span>
                      </div>
                      <div className="col-6 border-top pt-3 pb-2 ps-3 pe-2 border-start">
                        <span className="d-block text-muted fw-semibold mb-0.5" style={{ fontSize: '0.62rem', textTransform: 'uppercase' }}>Gender</span>
                        <span className="text-dark fw-semibold" style={{ fontSize: '0.88rem' }}>{selectedRecord.gender || 'Not Available'}</span>
                      </div>
                      <div className="col-12 border-top pt-3 pb-2 ps-3 pe-2">
                        <span className="d-block text-muted fw-semibold mb-0.5" style={{ fontSize: '0.62rem', textTransform: 'uppercase' }}>Address</span>
                        <span className="text-dark d-block" style={{ fontSize: '0.85rem', lineHeight: '1.35', whiteSpace: 'normal', overflowWrap: 'anywhere', wordBreak: 'break-word' }}>{selectedRecord.address || 'Not Available'}</span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* AI Summary */}
              <div className="d-flex flex-column" style={{ flex: '1.6 1 0', minHeight: '0' }}>
                <span className="fw-bold text-secondary d-block mb-1" style={{ fontSize: '0.72rem', flexShrink: 0 }}>AI Verification Summary</span>
                <div className="card border-0 bg-white rounded-3 shadow-sm d-flex flex-column overflow-hidden" style={{ flex: '1 1 0', minHeight: '0' }}>
                  <div className="p-3 d-flex flex-column overflow-hidden" style={{ flex: '1 1 0', minHeight: '0' }}>
                    <div className="d-flex align-items-center gap-2 mb-2 flex-shrink-0">
                      <span style={{ fontSize: '0.9rem' }}>🤖</span>
                      <span className="fw-bold text-dark font-outfit" style={{ fontSize: '0.75rem', fontWeight: '600' }}>AI Verification Summary</span>
                    </div>
                    <p className="text-dark-emphasis mb-0 overflow-hidden" style={{ fontSize: '0.85rem', lineHeight: '1.45', overflowWrap: 'break-word', flex: '1 1 0' }}>
                      {getAIVerificationSummary(selectedRecord)}
                    </p>
                  </div>
                </div>
              </div>

            </div>
          </div>
        </div>
      </div>
    );
  };

  if (loading) {
    return (
      <div className="d-flex justify-content-center align-items-center py-5">
        <div className="spinner-border text-primary" role="status">
          <span className="visually-hidden">Loading...</span>
        </div>
      </div>
    );
  }

  return (
  <div className="container-fluid animate-fade-in" style={{ paddingBottom: '24px' }}>

      {/* Page Header */}
      <div className="mb-3">
        <h2 className="fw-bold text-dark font-outfit m-0" style={{ fontSize: '1.3rem' }}>User Verifications</h2>
        <p className="text-muted m-0 small">Review submissions, inspect document scan, and take action.</p>
      </div>

      {/* Local Notification Banner */}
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
          <FiAlertCircle size={22} className={notification.type === 'success' ? 'text-success' : 'text-danger'} />
          <div className="small fw-semibold">{notification.message}</div>
        </div>
      )}

      {error && (
        <div className="alert alert-danger border-0 shadow-sm mb-4" role="alert">
          {error}
        </div>
      )}

      {/* Single-Row Grid */}
      <div>
        <div className="row g-3 align-items-stretch">
          {/* LEFT COLUMN */}
          <div className="col-12 col-lg-8 d-flex flex-column">
            {showDetails && selectedRecord && renderRecordDetails()}
            
            <div 
              className={`card border-0 shadow-sm rounded-4 p-3 flex-column ${showDetails ? 'd-none' : 'd-flex'}`}
              style={{ 
                height: 'calc(100vh - 145px)', 
                minHeight: '500px', 
                overflow: 'hidden'
              }}
            >
                <div className="d-flex flex-column flex-md-row justify-content-between align-items-stretch align-items-md-center gap-3 mb-3">
                  <div>
                    <h5 className="font-outfit fw-bold text-dark mb-1">Verification Requests</h5>
                    <p className="text-muted extra-small mb-0">Select a request to review</p>
                  </div>

                  {/* Action buttons */}
                  <div className="d-flex align-items-center gap-2">
                    <button
                      className="btn btn-outline-secondary btn-sm d-flex align-items-center gap-1.5 rounded-pill py-1.5 px-3 shadow-sm text-dark bg-white border-secondary-subtle"
                      onClick={handleExport}
                      style={{ fontSize: '0.8rem', fontWeight: '500' }}
                    >
                      <FiShare2 size={13} /> Export
                    </button>
                    <button
                      className="btn btn-sm d-flex align-items-center gap-1.5 rounded-pill py-1.5 px-3 shadow-sm text-white"
                      onClick={handleDownloadJSON}
                      style={{ fontSize: '0.8rem', fontWeight: '500', backgroundColor: '#6f42c1' }}
                    >
                      <FiDownloadCloud size={13} /> Download
                    </button>
                  </div>
                </div>

                {/* Filter and Sort row */}
                <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3 pt-2 border-top border-light">
                  <div className="d-flex flex-wrap align-items-center gap-2">
                    <select
                      className="form-select form-select-sm rounded-3 border-secondary-subtle bg-white shadow-sm font-outfit"
                      style={{ width: 'auto', minWidth: '95px', fontSize: '0.8rem', paddingRight: '2rem' }}
                      value={filterStatus}
                      onChange={(e) => setFilterStatus(e.target.value)}
                    >
                      <option value="All">All Statuses</option>
                      <option value="Verified">Approved</option>
                      <option value="Pending">Pending</option>
                      <option value="Rejected">Rejected</option>
                      <option value="Returned">Returned</option>
                    </select>

                    <select
                      className="form-select form-select-sm rounded-3 border-secondary-subtle bg-white shadow-sm font-outfit"
                      style={{ width: 'auto', minWidth: '115px', fontSize: '0.8rem', paddingRight: '2rem' }}
                      value={filterDocType}
                      onChange={(e) => setFilterDocType(e.target.value)}
                    >
                      <option value="All">All Doc Types</option>
                      <option value="Aadhaar">Aadhaar</option>
                      <option value="PAN">PAN</option>
                      <option value="Driving License">Driving License</option>
                      <option value="Voter ID">Voter ID</option>
                    </select>

                    <select
                      className="form-select form-select-sm rounded-3 border-secondary-subtle bg-white shadow-sm font-outfit"
                      style={{ width: 'auto', minWidth: '105px', fontSize: '0.8rem', paddingRight: '2rem' }}
                      value={sortBy}
                      onChange={(e) => setSortBy(e.target.value)}
                    >
                      <option value="newest">Sort: Newest</option>
                      <option value="oldest">Sort: Oldest</option>
                      <option value="name">Sort: Name</option>
                      <option value="accuracy">Sort: Accuracy</option>
                    </select>

                    <div className="d-flex align-items-center gap-1.5 ms-1">
                      <label className="text-muted small mb-0">Show</label>
                      <select
                        className="form-select form-select-sm rounded-3 border-secondary-subtle bg-white shadow-sm font-outfit"
                        style={{ width: 'auto', minWidth: '72px', fontSize: '0.8rem', paddingRight: '1.6rem' }}
                        value={rowsPerPage}
                        onChange={(e) => {
                          setRowsPerPage(Number(e.target.value));
                          setCurrentPage(1);
                        }}
                      >
                        <option value={10}>10</option>
                        <option value={20}>20</option>
                        <option value={30}>30</option>
                        <option value={40}>40</option>
                        <option value={50}>50</option>
                      </select>
                      <span className="text-muted small">records</span>
                    </div>
                  </div>

                  <div className="position-relative w-100 w-sm-auto" style={{ maxWidth: '240px' }}>
                    <FiSearch className="position-absolute top-50 start-0 translate-middle-y text-secondary ms-2" size={13} />
                    <input
                      type="text"
                      className="form-control form-control-sm rounded-pill border-secondary-subtle ps-4 py-1 text-dark font-outfit"
                      placeholder="Search requests..."
                      value={searchTerm}
                      onChange={(e) => setSearchTerm(e.target.value)}
                      style={{ fontSize: '0.8rem' }}
                    />
                  </div>
                </div>

                {/* Queue Table */}
                {filteredRecords.length === 0 ? (
                  <div className="text-center py-4 text-muted small bg-light rounded-3 border">No records found matching filters.</div>
                ) : (
                  <div
                    className="table-responsive border rounded-3 bg-white"
                    style={{ flex: '1 1 0', minHeight: '0', overflowY: 'auto', display: 'block' }}
                  >
                    <table className="table table-hover align-middle mb-0" style={{ cursor: 'pointer' }}>
                      <thead className="table-light d-table-header-group">
                        <tr className="d-table-row">
                          <th className="py-2.5 px-3 text-muted fw-bold extra-small text-uppercase d-table-cell" scope="col">ID</th>
                          <th className="py-2.5 px-3 text-muted fw-bold extra-small text-uppercase d-table-cell" scope="col">User</th>
                          <th className="py-2.5 px-3 text-muted fw-bold extra-small text-uppercase d-table-cell" scope="col">Document</th>
                          <th className="py-2.5 px-3 text-muted fw-bold extra-small text-uppercase d-table-cell" scope="col">Status</th>
                          <th className="py-2.5 px-3 text-muted fw-bold extra-small text-uppercase text-end d-table-cell" scope="col">Action</th>
                        </tr>
                      </thead>
                      <tbody>
                        {paginatedRecords.map((record) => (
                          <tr
                            key={record.id}
                            onClick={() => { setSelectedRecord(record); setRemarks(record.remarks || ''); }}
                            className={`border-bottom border-light d-table-row ${selectedRecord?.id === record.id ? 'bg-primary-subtle' : ''}`}
                          >
                            <td className="py-3 px-3 text-dark fw-semibold small d-table-cell">DV-{record.id}</td>
                            <td className="py-3 px-3 text-dark small d-table-cell">{record.name || 'Not Available'}</td>
                            <td className="py-3 px-3 text-dark small d-table-cell">{record.document_type}</td>
                            <td className="py-3 px-3 d-table-cell">
                              <span className={`badge px-3 py-1.5 rounded-pill fw-semibold small ${getStatusBadgeClass(record.status)}`}>
                                {record.status === 'Verified' ? 'Approved' : record.status}
                              </span>
                            </td>
                            <td className="py-3 px-3 text-end d-table-cell">
                              <button
                                className="btn btn-primary btn-sm rounded-pill px-3 py-1 fw-bold text-white font-outfit"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setSelectedRecord(record);
                                  setRemarks(record.remarks || '');
                                  setShowDetails(true);
                                }}
                                style={{ fontSize: '0.75rem' }}
                              >
                                👁 View
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}

                {filteredRecords.length > 0 && (
                  <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mt-3 pt-2 border-top border-light">
                    <span className="text-muted small">
                      Showing {Math.min((currentPage - 1) * rowsPerPage + 1, filteredRecords.length)}-{Math.min(currentPage * rowsPerPage, filteredRecords.length)} of {filteredRecords.length} records
                    </span>
                    <div className="d-flex align-items-center gap-2">
                      <button
                        className="btn btn-outline-secondary btn-sm rounded-pill"
                        onClick={() => setCurrentPage((prev) => Math.max(1, prev - 1))}
                        disabled={currentPage === 1}
                      >
                        Previous
                      </button>
                      <span className="small text-muted">Page {currentPage} of {totalPages}</span>
                      <button
                        className="btn btn-outline-secondary btn-sm rounded-pill"
                        onClick={() => setCurrentPage((prev) => Math.min(totalPages, prev + 1))}
                        disabled={currentPage === totalPages}
                      >
                        Next
                      </button>
                    </div>
                  </div>
                )}
              </div>
          </div>

          <div className="col-12 col-lg-4 d-flex flex-column">
            <div
              className="card border-0 shadow-sm rounded-4 px-3 pt-3 pb-3 d-flex flex-column"
              style={{
                height: selectedRecord?.is_flagged ? 'auto' : 'calc(100vh - 145px)',
                minHeight: '500px',
                maxHeight: selectedRecord?.is_flagged ? 'none' : 'calc(100vh - 145px)',
                fontSize: '0.82rem',
                overflowY: selectedRecord?.is_flagged ? 'visible' : 'auto',
                overflowX: 'hidden'
              }}
            >
              <h5 className="font-outfit fw-bold text-dark mb-3" style={{ fontSize: '0.95rem' }}>Decision</h5>

              {selectedRecord ? (
                <div className="d-flex flex-column gap-2.5 justify-content-between flex-grow-1" style={{ minHeight: 0 }}>
                  <div className="d-flex flex-column gap-2.5" style={{ overflowWrap: 'break-word', wordBreak: 'break-word', paddingRight: '2px' }}>

                    {/* Warning Banner if Flagged */}
                    {selectedRecord.is_flagged && (
                      <div className="alert alert-danger border-danger-subtle rounded-2 p-2 d-flex align-items-start gap-1.5 mb-0" style={{ fontSize: '0.72rem' }}>
                        <span className="text-danger flex-shrink-0">⚠️</span>
                        <div>
                          <strong className="text-danger d-block" style={{ fontSize: '0.7rem' }}>Tampering/Forgery Detected</strong>
                          <span className="text-danger-emphasis" style={{ lineHeight: '1.25' }}>{selectedRecord.flagged_reasons || 'High-frequency image forgery flagged.'}</span>
                        </div>
                      </div>
                    )}

                    {selectedRecord.ai_trust_score && (
                      <div className="card border-0 bg-light rounded-3 px-3 py-2.5 shadow-sm mt-2">
                        <div className="d-flex align-items-start justify-content-between gap-3 mb-2 pt-1 flex-nowrap">
                          <span className="fw-bold text-dark font-outfit uppercase" style={{ fontSize: '0.72rem', lineHeight: '1.3', paddingTop: '1px' }}>AI Trust Score</span>
                          <span className={`badge rounded-pill fw-bold px-2.5 py-1.5 flex-shrink-0 ${
                            selectedRecord.ai_trust_score.trust_score >= 85 ? 'bg-success text-white' :
                            selectedRecord.ai_trust_score.trust_score >= 60 ? 'bg-warning text-dark' : 'bg-danger text-white'
                          }`} style={{ fontSize: '0.82rem', minWidth: '55px', whiteSpace: 'nowrap' }}>
                            {selectedRecord.ai_trust_score.trust_score}/100
                          </span>
                        </div>
                        <div className="row g-0 border-top mt-1" style={{ fontSize: '0.78rem' }}>
                          <div className="col-12 d-flex justify-content-between py-1 border-bottom border-light">
                            <span className="text-muted">OCR Confidence:</span>
                            <span className="fw-semibold text-dark">{selectedRecord.ai_trust_score.ocr_confidence}</span>
                          </div>
                          <div className="col-12 d-flex justify-content-between py-1 border-bottom border-light">
                            <span className="text-muted">Blur Quality:</span>
                            <span className="fw-semibold text-dark">{selectedRecord.ai_trust_score.blur}</span>
                          </div>
                          <div className="col-12 d-flex justify-content-between py-1 border-bottom border-light">
                            <span className="text-muted">Duplicate Check:</span>
                            <span className={`fw-semibold ${selectedRecord.ai_trust_score.duplicate === 'Yes' ? 'text-danger' : 'text-success'}`}>{selectedRecord.ai_trust_score.duplicate === 'Yes' ? 'Duplicate Detected' : 'No Duplicate'}</span>
                          </div>
                          <div className="col-12 d-flex justify-content-between py-1 border-bottom border-light">
                            <span className="text-muted">Tampering / Forgery:</span>
                            <span className={`fw-semibold ${selectedRecord.ai_trust_score.tampering === 'High risk' ? 'text-danger' : 'text-success'}`}>{selectedRecord.ai_trust_score.tampering === 'High risk' ? 'Yes (High Risk)' : 'No Tampering'}</span>
                          </div>
                          <div className="col-12 d-flex justify-content-between py-1 border-bottom border-light">
                            <span className="text-muted">Field Consistency:</span>
                            <span className={`fw-semibold ${selectedRecord.ai_trust_score.field_consistency === 'Pass' ? 'text-success' : 'text-danger'}`}>{selectedRecord.ai_trust_score.field_consistency}</span>
                          </div>
                          <div className="col-12 d-flex justify-content-between py-1">
                            <span className="text-muted">Biometric Match:</span>
                            <span className={`fw-semibold ${selectedRecord.ai_trust_score.biometric === 'Pass' ? 'text-success' : selectedRecord.ai_trust_score.biometric === 'Fail' ? 'text-danger' : 'text-secondary'}`}>
                              {selectedRecord.ai_trust_score.biometric && selectedRecord.ai_trust_score.biometric !== 'Not Performed'
                                ? (selectedRecord.ai_trust_score.biometric === 'Pass'
                                    ? `Pass (${selectedRecord.ai_trust_score.biometric_score || 0}% Match)`
                                    : `Fail (${selectedRecord.ai_trust_score.biometric_score || 0}% Match)`)
                                : 'No Match'}
                            </span>
                          </div>
                        </div>
                      </div>
                    )}

                    <div className="d-flex flex-column gap-2">
                      <label className="form-label text-muted fw-normal mb-0" style={{ fontSize: '0.72rem' }}>Remarks</label>
                      <textarea
                        className="form-control form-control-sm rounded-3"
                        rows="2"
                        placeholder="Add any remarks (optional)..."
                        value={remarks}
                        onChange={(e) => setRemarks(e.target.value)}
                        style={{ fontSize: '0.78rem', minHeight: '70px', resize: 'vertical' }}
                      ></textarea>
                    </div>

                    <div className="alert alert-warning border-warning-subtle rounded-2 px-2.5 py-2 d-flex align-items-center gap-2 mb-0 w-100 mt-1 flex-shrink-0" style={{ fontSize: '0.72rem', lineHeight: '1.35' }}>
                      <span className="text-warning flex-shrink-0">★</span>
                      <span className="text-dark-emphasis fw-semibold">Reward points credited automatically on approval.</span>
                    </div>
                  </div>
                  <div>
                    <div className="d-flex flex-column gap-2 pt-2 border-top mt-1 flex-shrink-0">
                      <button
                        className="btn btn-success w-100 rounded-3 fw-bold py-1.5 text-white d-flex align-items-center justify-content-center gap-2"
                        onClick={() => handleUpdateStatus(selectedRecord.id, 'Verified')}
                        disabled={selectedRecord.status === 'Verified'}
                        style={{ fontSize: '0.8rem' }}
                      >✓ Approve</button>
                      <button
                        className="btn btn-danger w-100 rounded-3 fw-bold py-1.5 text-white d-flex align-items-center justify-content-center gap-2"
                        onClick={() => handleUpdateStatus(selectedRecord.id, 'Rejected')}
                        disabled={selectedRecord.status === 'Rejected'}
                        style={{ fontSize: '0.8rem' }}
                      >✗ Reject</button>
                      <button
                        className="btn btn-warning w-100 rounded-3 fw-bold py-1.5 text-dark d-flex align-items-center justify-content-center gap-2"
                        onClick={() => handleUpdateStatus(selectedRecord.id, 'Returned')}
                        disabled={selectedRecord.status === 'Returned'}
                        style={{ fontSize: '0.8rem' }}
                      >↩ Return</button>
                    </div>
                    <div className="text-center mt-1.5">
                      <span className="text-muted" style={{ fontSize: '0.65rem', fontWeight: '600' }}>All actions are logged for audit compliance</span>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="text-center text-muted py-5 bg-light rounded-3 border small flex-grow-1 d-flex align-items-center justify-content-center">No request loaded</div>
              )}
            </div>
          </div>
        </div>

      </div>
    </div>
  );
}

export default UserVerification;
