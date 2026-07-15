import React, { useState, useEffect } from 'react';
import { FiCheck, FiX, FiLayers, FiAlertCircle, FiUser, FiClock, FiFileText, FiShare2, FiDownloadCloud, FiSearch } from 'react-icons/fi';
import apiService from '../services/api';

function UserVerification() {
  const [records, setRecords] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [notification, setNotification] = useState(null);

  // Selected Record State
  const [selectedRecord, setSelectedRecord] = useState(null);
  const [remarks, setRemarks] = useState('');

  // Filter/Sort state
  const [filterStatus, setFilterStatus] = useState('All');
  const [sortBy, setSortBy] = useState('newest');
  const [searchTerm, setSearchTerm] = useState('');
  const [filterDocType, setFilterDocType] = useState('All');

  // Export functions
  const handleExport = () => {
    if (filteredRecords.length === 0) return alert("No records to export.");
    const headers = ["ID", "Name", "Document Type", "Document Number", "Created At", "Status"];
    const csvRows = [
      headers.join(","),
      ...filteredRecords.map(r => [
        r.id,
        `"${(r.name || '').replace(/"/g, '""')}"`,
        r.document_type,
        `"${r.document_number}"`,
        r.created_at,
        r.status
      ].join(","))
    ];
    const blob = new Blob([csvRows.join("\n")], { type: 'text/csv' });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.setAttribute('href', url);
    a.setAttribute('download', `verification_queue_${new Date().toISOString().slice(0,10)}.csv`);
    a.click();
  };

  const handleDownloadJSON = () => {
    if (filteredRecords.length === 0) return alert("No records to download.");
    // Filter out the accuracy field from exported JSON
    const cleanRecords = filteredRecords.map(({ accuracy, ...rest }) => rest);
    const blob = new Blob([JSON.stringify(cleanRecords, null, 2)], { type: 'application/json' });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.setAttribute('href', url);
    a.setAttribute('download', `verification_queue_${new Date().toISOString().slice(0,10)}.json`);
    a.click();
  };

  const filteredRecords = records.filter(record => {
    const term = searchTerm.toLowerCase();
    const matchesSearch = (
      String(record.id).includes(term) ||
      `dv-${record.id}`.includes(term) ||
      (record.name && record.name.toLowerCase().includes(term)) ||
      (record.document_type && record.document_type.toLowerCase().includes(term)) ||
      (record.document_number && record.document_number.toLowerCase().includes(term)) ||
      (record.status && record.status.toLowerCase().includes(term))
    );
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

  useEffect(() => {
    fetchRecords();
  }, []);

  const fetchRecords = async () => {
    try {
      setLoading(true);
      const data = await apiService.getAllRecords();
      setRecords(data);
      
      // Auto-select the first pending record if none is selected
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
      fetchRecords(); // Refresh the list
      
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

  const getStatusBadgeClass = (status) => {
    switch (status) {
      case 'Verified': return 'bg-success-subtle text-success border border-success-subtle';
      case 'Rejected': return 'bg-danger-subtle text-danger border border-danger-subtle';
      case 'Under Review': return 'bg-info-subtle text-info border border-info-subtle';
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
    <div className="container-fluid py-4 animate-fade-in">
      
      {/* Page Header */}
      <div className="mb-4 pb-2">
        <h2 className="fw-bold text-dark font-outfit m-0">User Verifications</h2>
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

      {/* 2-Row Grid Layout */}
      <div className="d-flex flex-column gap-4">
        
        {/* ================= ROW 1: QUEUE TABLE & USER INFORMATION ================= */}
        <div className="row g-4">
          {/* QUEUE TABLE COLUMN */}
          <div className="col-12 col-lg-8">
            <div className="card border-0 shadow-sm rounded-4 p-4 h-100">
              <div className="d-flex flex-column flex-md-row justify-content-between align-items-stretch align-items-md-center gap-3 mb-3">
                <div>
                  <h5 className="font-outfit fw-bold text-dark mb-1">Queue</h5>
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
                </div>

                <div className="position-relative w-100 w-sm-auto" style={{ maxWidth: '240px' }}>
                  <FiSearch className="position-absolute top-50 start-0 translate-middle-y text-secondary ms-2" size={13} />
                  <input
                    type="text"
                    className="form-control form-control-sm rounded-pill border-secondary-subtle ps-4 py-1 text-dark font-outfit"
                    placeholder="Search queue..."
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
                <div className="table-responsive border rounded-3 bg-white" style={{ maxHeight: '280px', overflowY: 'auto' }}>
                  <table className="table table-hover align-middle mb-0" style={{ cursor: 'pointer' }}>
                    <thead className="table-light d-table-header-group">
                      <tr className="d-table-row">
                        <th className="py-2.5 px-3 text-muted fw-bold extra-small text-uppercase d-table-cell" scope="col">ID</th>
                        <th className="py-2.5 px-3 text-muted fw-bold extra-small text-uppercase d-table-cell" scope="col">User</th>
                        <th className="py-2.5 px-3 text-muted fw-bold extra-small text-uppercase d-table-cell" scope="col">Document</th>
                        <th className="py-2.5 px-3 text-muted fw-bold extra-small text-uppercase text-end d-table-cell" scope="col">Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredRecords.map((record) => (
                        <tr 
                          key={record.id} 
                          onClick={() => { setSelectedRecord(record); setRemarks(record.remarks || ''); }}
                          className={`border-bottom border-light d-table-row ${selectedRecord?.id === record.id ? 'bg-primary-subtle' : ''}`}
                        >
                          <td className="py-3 px-3 text-dark fw-semibold small d-table-cell">DV-{record.id}</td>
                          <td className="py-3 px-3 text-dark small d-table-cell">{record.name || 'Not Available'}</td>
                          <td className="py-3 px-3 text-dark small d-table-cell">{record.document_type}</td>
                          <td className="py-3 px-3 text-end d-table-cell">
                            <span className={`badge px-3 py-1.5 rounded-pill fw-semibold small ${getStatusBadgeClass(record.status)}`}>
                              {record.status === 'Verified' ? 'Approved' : record.status}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>

          {/* USER INFORMATION COLUMN */}
          <div className="col-12 col-lg-4">
            <div className="card border-0 shadow-sm rounded-4 p-4 h-100 d-flex flex-column">
              <h5 className="font-outfit fw-bold text-dark mb-1">User Information</h5>
              <p className="text-muted extra-small mb-3">Submission details</p>
              
              {selectedRecord ? (
                <div className="d-flex flex-column justify-content-between flex-grow-1 pb-1" style={{ fontSize: '0.85rem' }}>
                  <div className="d-flex justify-content-between border-bottom border-light pb-2">
                    <span className="text-muted">Request ID</span>
                    <span className="fw-bold text-dark">DV-{selectedRecord.id}</span>
                  </div>
                  <div className="d-flex justify-content-between border-bottom border-light pb-2">
                    <span className="text-muted">Document Type</span>
                    <span className="fw-semibold text-dark">{selectedRecord.document_type}</span>
                  </div>
                  <div className="d-flex justify-content-between border-bottom border-light pb-2">
                    <span className="text-muted">Document No</span>
                    <span className="fw-semibold text-dark text-end">{selectedRecord.document_number || 'N/A'}</span>
                  </div>
                  <div className="d-flex justify-content-between border-bottom border-light pb-2">
                    <span className="text-muted">Full Name</span>
                    <span className="fw-semibold text-dark text-end">{selectedRecord.name || 'N/A'}</span>
                  </div>
                  <div className="d-flex justify-content-between border-bottom border-light pb-2">
                    <span className="text-muted">Submitted On</span>
                    <span className="fw-semibold text-dark text-end">{formatDate(selectedRecord.created_at)}</span>
                  </div>
                  <div className="d-flex justify-content-between border-bottom border-light pb-2">
                    <span className="text-muted">Submitter Contact</span>
                    <span className="text-primary text-truncate text-end" style={{ maxWidth: '180px' }}>{selectedRecord.submitter_contact || 'N/A'}</span>
                  </div>
                  <div className="d-flex justify-content-between align-items-center pt-1">
                    <span className="text-muted">Staged Status</span>
                    <span className={`badge px-3 py-1.5 rounded-pill fw-semibold ${getStatusBadgeClass(selectedRecord.status)}`}>
                      {selectedRecord.status === 'Verified' ? 'Approved' : selectedRecord.status}
                    </span>
                  </div>
                </div>
              ) : (
                <div className="text-center text-muted py-5 bg-light rounded-3 border small flex-grow-1 d-flex align-items-center justify-content-center">Select a record to load info</div>
              )}
            </div>
          </div>
        </div>

        {/* ================= ROW 2: DOCUMENT SCAN & AUDITOR DECISION ================= */}
        <div className="row g-4">
          {/* DOCUMENT SCAN COLUMN */}
          <div className="col-12 col-lg-8">
            <div className="card border-0 shadow-sm rounded-4 p-4 h-100">
              <h5 className="font-outfit fw-bold text-dark mb-1 d-flex align-items-center gap-2">
                <FiLayers /> Uploaded Document
              </h5>
              <p className="text-muted extra-small mb-3">Front and back side as submitted by the user</p>
              
              {selectedRecord ? (
                <div className="bg-light rounded-3 d-flex justify-content-center align-items-center p-2 border" style={{ minHeight: '380px' }}>
                  <img 
                    src={`http://localhost:8000/${selectedRecord.image_path}`} 
                    alt="Document Scan Preview" 
                    className="rounded-2 img-fluid"
                    style={{ maxHeight: '550px', objectFit: 'contain' }} 
                  />
                </div>
              ) : (
                <div className="text-center text-muted py-5 bg-light rounded-3 border">Select a record to view document scan</div>
              )}
            </div>
          </div>

          {/* AUDITOR DECISION COLUMN */}
          <div className="col-12 col-lg-4">
            <div className="card border-0 shadow-sm rounded-4 p-4 h-100">
              <h5 className="font-outfit fw-bold text-dark mb-1">Decision</h5>
              <p className="text-muted extra-small mb-3">Approve or reject this submission</p>
              
              {selectedRecord ? (
                <div className="d-flex flex-column gap-3">
                  <div>
                    <label className="form-label text-muted fw-normal mb-1" style={{ fontSize: '0.82rem' }}>Remarks</label>
                    <textarea 
                      className="form-control form-control-sm rounded-3" 
                      rows="3" 
                      placeholder="Add any remarks(optional)..." 
                      value={remarks} 
                      onChange={(e) => setRemarks(e.target.value)}
                      style={{ fontSize: '0.85rem' }}
                    ></textarea>
                  </div>

                  <div className="bg-light p-3 rounded-3 border">
                    <div className="fw-semibold text-dark mb-1 d-flex align-items-center gap-1.5" style={{ fontSize: '0.9rem' }}>
                      <span className="text-warning me-2">★</span> Reward points
                    </div>
                    <div className="text-muted" style={{ fontSize: '0.8rem' }}>
                      Points automatically calculated and credited on approval.
                    </div>
                  </div>

                  <div className="d-flex flex-column gap-2 pt-2 border-top">
                    <button 
                      className="btn btn-success rounded-3 fw-bold py-2 d-flex align-items-center justify-content-center gap-1.5 text-white"
                      onClick={() => handleUpdateStatus(selectedRecord.id, 'Verified')}
                      disabled={selectedRecord.status === 'Verified'}
                    >
                      ✓ Approve
                    </button>
                    <button 
                      className="btn btn-danger rounded-3 fw-bold py-2 d-flex align-items-center justify-content-center gap-1.5 text-white"
                      onClick={() => handleUpdateStatus(selectedRecord.id, 'Rejected')}
                      disabled={selectedRecord.status === 'Rejected'}
                    >
                      ✗ Reject
                    </button>
                    <button 
                      className="btn btn-warning rounded-3 fw-bold py-2 d-flex align-items-center justify-content-center gap-1.5 text-dark"
                      onClick={() => handleUpdateStatus(selectedRecord.id, 'Returned')}
                      disabled={selectedRecord.status === 'Returned'}
                    >
                      Return
                    </button>
                  </div>

                  <div className="text-center mt-2">
                    <span className="badge bg-dark text-white rounded-pill px-3 py-1.5" style={{ fontSize: '0.65rem', fontWeight: 'bold', letterSpacing: '0.5px' }}>
                      ALL ACTIONS ARE LOGGED FOR AUDIT
                    </span>
                  </div>
                </div>
              ) : (
                <div className="text-center text-muted py-5 bg-light rounded-3 border small">No request loaded</div>
              )}
            </div>
          </div>
        </div>

      </div>
    </div>
  );
}

export default UserVerification;
