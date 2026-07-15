import React, { useState, useEffect } from 'react';
import { FiEye, FiTrash2, FiSearch, FiLayers, FiRefreshCw, FiShare2, FiDownloadCloud, FiSliders, FiDownload } from 'react-icons/fi';
import apiService from '../services/api';
import RecordDetailsModal from '../components/RecordDetailsModal';

function VerificationHistory() {
  const [records, setRecords] = useState([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  
  // Details Modal state
  const [selectedRecord, setSelectedRecord] = useState(null);
  const [isDetailsOpen, setIsDetailsOpen] = useState(false);

  // Filter/Sort state
  const [filterStatus, setFilterStatus] = useState('All');
  const [sortBy, setSortBy] = useState('newest');
  const [filterDocType, setFilterDocType] = useState('All');

  // Pagination state
  const [currentPage, setCurrentPage] = useState(1);
  const [recordsPerPage, setRecordsPerPage] = useState(10);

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
    a.setAttribute('download', `verification_records_${new Date().toISOString().slice(0,10)}.csv`);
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
    a.setAttribute('download', `verification_records_${new Date().toISOString().slice(0,10)}.json`);
    a.click();
  };

  useEffect(() => {
    fetchRecords();
  }, []);

  const fetchRecords = async () => {
    try {
      setLoading(true);
      const data = await apiService.getAllRecords();
      setRecords(data);
      setError(null);
    } catch (err) {
      console.error(err);
      setError("Failed to connect to backend server. Make sure FastAPI is running on port 8000.");
    } finally {
      setLoading(false);
    }
  };

  const getBadgeClass = (docType) => {
    switch (docType) {
      case 'Aadhaar': return 'bg-primary-subtle text-primary border border-primary-subtle';
      case 'PAN': return 'bg-success-subtle text-success border border-success-subtle';
      case 'Driving License': return 'bg-info-subtle text-info border border-info-subtle';
      default: return 'bg-secondary-subtle text-secondary border border-secondary-subtle';
    }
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

  const getRewardPoints = (record) => {
    const basePoints = {
      Aadhaar: 80,
      PAN: 70,
      'Driving License': 90,
      'Voter ID': 75
    };

    const typePoints = basePoints[record.document_type] || 60;
    const accuracyBonus = record.accuracy >= 90 ? 25 : record.accuracy >= 70 ? 10 : 0;

    return record.status === 'Verified' ? typePoints + accuracyBonus : 0;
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

  // Pagination calculations
  const indexOfLastRecord = currentPage * recordsPerPage;
  const indexOfFirstRecord = indexOfLastRecord - recordsPerPage;
  const currentRecords = filteredRecords.slice(indexOfFirstRecord, indexOfLastRecord);
  const totalPages = Math.ceil(filteredRecords.length / recordsPerPage);

  const paginate = (pageNumber) => setCurrentPage(pageNumber);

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

  const openDetailsModal = (record) => {
    setSelectedRecord(record);
    setIsDetailsOpen(true);
  };

  return (
    <div className="container-fluid py-4">
      {/* Page Header */}
      <div className="d-flex flex-column flex-md-row justify-content-between align-items-md-center gap-3 mb-4 pb-3 border-bottom border-secondary border-opacity-10">
        <div>
          <h2 className="fw-bold text-dark font-outfit m-0">Verification History</h2>
          <p className="text-muted m-0 small">A secure audit trail of all extracted and saved identity documents.</p>
        </div>
        <button 
          className="btn btn-outline-secondary btn-sm d-flex align-items-center gap-2 rounded-3 py-2 px-3"
          onClick={fetchRecords}
        >
          <FiRefreshCw />
          Refresh Data
        </button>
      </div>

      {error && (
        <div className="alert alert-danger border-0 shadow-sm mb-4" role="alert">
          {error}
        </div>
      )}

      {/* Main Content Table Card */}
      <div className="card border-0 shadow-sm rounded-4 p-4">
        <div className="d-flex flex-column flex-md-row justify-content-between align-items-stretch align-items-md-center gap-3 mb-4">
          <div>
            <h5 className="font-outfit fw-bold text-dark mb-1">Archived Documents ({filteredRecords.length})</h5>
            <p className="text-muted small mb-0">Search and filter verification entries in real-time.</p>
          </div>
          
          {/* Action buttons on the right side of the card header */}
          <div className="d-flex align-items-center gap-2">
            <button 
              className="btn btn-outline-secondary d-flex align-items-center gap-2 rounded-pill py-2 px-4 shadow-sm text-dark bg-white border-secondary-subtle hover-bg-light"
              onClick={handleExport}
              style={{ fontSize: '0.85rem', fontWeight: '500' }}
            >
              <FiShare2 size={15} />
              Export
            </button>
            <button 
              className="btn d-flex align-items-center gap-2 rounded-pill py-2 px-4 shadow-sm text-white"
              onClick={handleDownloadJSON}
              style={{ fontSize: '0.85rem', fontWeight: '500', backgroundColor: '#6f42c1' }}
            >
              <FiDownloadCloud size={15} />
              Download
            </button>
          </div>
        </div>

        {/* Filter and Sort row below title */}
        <div className="d-flex flex-wrap justify-content-between align-items-center gap-3 mb-4 pt-3 border-top border-light">
          <div className="d-flex flex-wrap align-items-center gap-2">
            <select 
              className="form-select form-select-sm rounded-3 border-secondary-subtle bg-white shadow-sm font-outfit"
              style={{ width: 'auto', minWidth: '100px', paddingRight: '2.5rem' }}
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
              style={{ width: 'auto', minWidth: '130px', paddingRight: '2.5rem' }}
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
              style={{ width: 'auto', minWidth: '120px', paddingRight: '2.5rem' }}
              value={sortBy}
              onChange={(e) => { setSortBy(e.target.value); setCurrentPage(1); }}
            >
              <option value="newest">Sort By: Newest</option>
              <option value="oldest">Sort By: Oldest</option>
              <option value="name">Sort By: Name</option>
            </select>

            <select 
              className="form-select form-select-sm rounded-3 border-secondary-subtle bg-white shadow-sm font-outfit"
              style={{ width: 'auto', minWidth: '140px', paddingRight: '2.5rem' }}
              value={recordsPerPage}
              onChange={(e) => { setRecordsPerPage(Number(e.target.value)); setCurrentPage(1); }}
            >
              <option value={10}>Show: 10 records</option>
              <option value={20}>Show: 20 records</option>
              <option value={30}>Show: 30 records</option>
              <option value={40}>Show: 40 records</option>
              <option value={50}>Show: 50 records</option>
            </select>
          </div>

          {/* Search box */}
          <div className="position-relative w-100 w-sm-auto" style={{ maxWidth: '320px', minWidth: '240px' }}>
            <FiSearch className="position-absolute top-50 start-0 translate-middle-y text-secondary ms-3" />
            <input
              type="text"
              className="form-control rounded-pill border-secondary-subtle ps-5 py-2 text-dark font-outfit"
              placeholder="Search holder, type, status..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
            />
          </div>
        </div>

        {loading ? (
          <div className="d-flex justify-content-center align-items-center py-5">
            <div className="spinner-border text-primary" role="status">
              <span className="visually-hidden">Loading...</span>
            </div>
          </div>
        ) : filteredRecords.length === 0 ? (
          <div className="text-center py-5 border rounded-4 bg-light text-muted">
            <FiLayers size={48} className="text-secondary-subtle mb-3" />
            <h6 className="fw-semibold">No History Records Found</h6>
            <p className="small mb-0">
              {searchTerm ? 'No results match your search query.' : 'No document verification history exists yet.'}
            </p>
          </div>
        ) : (
          <>
            <div className="table-responsive rounded-3">
             <table className="table table-hover align-middle mb-0">
              <thead className="table-light border-0 d-table-header-group">
                <tr className="d-table-row">
                  <th className="px-4 py-3 border-0 text-muted fw-bold extra-small text-uppercase d-table-cell" scope="col">ID</th>
                  <th className="py-3 border-0 text-muted fw-bold extra-small text-uppercase d-table-cell" scope="col">Card Holder Name</th>
                  <th className="py-3 border-0 text-muted fw-bold extra-small text-uppercase d-table-cell" scope="col">Document Type</th>
                  <th className="py-3 border-0 text-muted fw-bold extra-small text-uppercase d-table-cell" scope="col">Document Number</th>
                  <th className="py-3 border-0 text-muted fw-bold extra-small text-uppercase d-table-cell" scope="col">Upload Date</th>
                  <th className="py-3 border-0 text-muted fw-bold extra-small text-uppercase d-table-cell" scope="col">Accuracy</th>
                  <th className="py-3 border-0 text-muted fw-bold extra-small text-uppercase d-table-cell" scope="col">Reward Points</th>
                  <th className="py-3 border-0 text-muted fw-bold extra-small text-uppercase d-table-cell" scope="col">Verification Status</th>
                </tr>
              </thead>
              <tbody>
                {currentRecords.map((record) => (
                  <tr key={record.id} className="border-bottom border-light" onClick={() => openDetailsModal(record)} style={{ cursor: 'pointer' }}>
                    <td className="px-4 py-3 fw-bold text-dark">#{record.id}</td>
                    <td>
                      <span className="fw-semibold text-dark-emphasis">{record.name || 'Not Available'}</span>
                    </td>
                    <td>
                      <span className={`badge px-2.5 py-1.5 rounded-pill text-xs fw-semibold ${getBadgeClass(record.document_type)}`}>
                        {record.document_type}
                      </span>
                    </td>
                    <td>
                      <code className="bg-light px-2 py-1 rounded text-dark font-monospace small">
                        {record.document_number ? `**** ${String(record.document_number).slice(-4)}` : '—'}
                      </code>
                    </td>
                    <td className="text-muted small">{formatDate(record.created_at)}</td>
                    <td className="fw-semibold text-dark small">{record.accuracy !== null && record.accuracy !== undefined ? `${record.accuracy}%` : 'N/A'}</td>
                    <td>
                      <span className={`badge px-2.5 py-1.5 rounded-pill fw-semibold small ${getRewardPoints(record) > 0 ? 'bg-success-subtle text-success border border-success-subtle' : 'bg-secondary-subtle text-secondary border border-secondary-subtle'}`}>
                        {getRewardPoints(record)} pts
                      </span>
                    </td>
                    <td>
                      <span className={`badge px-2.5 py-1.5 rounded-pill fw-semibold small ${getStatusBadgeClass(record.status)}`}>
                        {record.status}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Pagination controls */}
          {totalPages > 1 && (
            <div className="d-flex justify-content-between align-items-center mt-4 pt-3 border-top border-light">
              <span className="text-muted small">
                Showing {indexOfFirstRecord + 1} to {Math.min(indexOfLastRecord, filteredRecords.length)} of {filteredRecords.length} entries
              </span>
              <nav aria-label="Page navigation">
                <ul className="pagination pagination-sm m-0">
                  <li className={`page-item ${currentPage === 1 ? 'disabled' : ''}`}>
                    <button className="page-link rounded-start-3" onClick={() => paginate(currentPage - 1)}>Previous</button>
                  </li>
                  {[...Array(totalPages).keys()].map(page => (
                    <li key={page + 1} className={`page-item ${currentPage === page + 1 ? 'active' : ''}`}>
                      <button className="page-link" onClick={() => paginate(page + 1)}>{page + 1}</button>
                    </li>
                  ))}
                  <li className={`page-item ${currentPage === totalPages ? 'disabled' : ''}`}>
                    <button className="page-link rounded-end-3" onClick={() => paginate(currentPage + 1)}>Next</button>
                  </li>
                </ul>
              </nav>
            </div>
          )}
          </>
        )}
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

export default VerificationHistory;
