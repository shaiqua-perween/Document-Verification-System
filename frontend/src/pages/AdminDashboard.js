import React, { useState, useEffect } from 'react';
import { FiUsers, FiClock, FiFileText, FiXCircle, FiTrendingUp, FiShield, FiEye, FiSearch, FiSliders } from 'react-icons/fi';
import apiService from '../services/api';
import RecordDetailsModal from '../components/RecordDetailsModal';

function AdminDashboard() {
  const [stats, setStats] = useState({
    total_users: 0,
    total_uploads: 0,
    total_verifications: 0,
    pending_verifications: 0,
    verified_documents: 0,
    rejected_documents: 0
  });
  const [records, setRecords] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [selectedRecord, setSelectedRecord] = useState(null);
  const [isDetailsOpen, setIsDetailsOpen] = useState(false);

  // Search/Filter/Sort/Pagination state
  const [searchTerm, setSearchTerm] = useState('');
  const [filterStatus, setFilterStatus] = useState('All');
  const [sortBy, setSortBy] = useState('newest');
  const [currentPage, setCurrentPage] = useState(1);
  const [recordsPerPage] = useState(10);

  useEffect(() => {
    fetchAdminData();
  }, []);

  const fetchAdminData = async () => {
    try {
      setLoading(true);
      const statsData = await apiService.getStatsSummary();
      setStats(statsData);

      const recordsData = await apiService.getAllRecords();
      setRecords(recordsData);
      setError(null);
    } catch (err) {
      console.error(err);
      setError("Failed to fetch administrator statistics.");
    } finally {
      setLoading(false);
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

  // Compute document distribution stats
  const docTypeDistribution = records.reduce((acc, rec) => {
    const type = rec.document_type || 'Unknown';
    acc[type] = (acc[type] || 0) + 1;
    return acc;
  }, {});

  const openDetailsModal = (record) => {
    setSelectedRecord(record);
    setIsDetailsOpen(true);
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
    return matchesSearch && matchesStatus;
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
    <div className="container-fluid py-4">
      {/* Header */}
      <div className="mb-4 pb-3 border-bottom border-secondary border-opacity-10">
        <div className="d-flex align-items-center gap-2">
          <FiShield size={24} className="text-danger" />
          <h2 className="fw-bold text-dark font-outfit m-0">Tata Steel UISL Admin Portal</h2>
        </div>
        <p className="text-muted m-0 small">Enterprise-level system metrics, user stats, and verification pipeline telemetry.</p>
      </div>

      {error && (
        <div className="alert alert-danger border-0 shadow-sm mb-4" role="alert">
          {error}
        </div>
      )}

      {/* Admin stats grid */}
      <div className="row g-3 mb-5">
        {/* Total Users */}
        <div className="col-12 col-sm-6 col-xl-3">
          <div className="card border-0 shadow-sm h-100 bg-white" style={{ borderBottom: '4px solid var(--bs-primary)' }}>
            <div className="card-body p-3 p-xl-4">
              <div className="d-flex justify-content-between align-items-start mb-2">
                <h6 className="card-subtitle text-muted text-uppercase fw-bold m-0" style={{ fontSize: '0.7rem', letterSpacing: '0.5px' }}>Total Users</h6>
                <div className="bg-primary-subtle text-primary rounded-circle d-flex align-items-center justify-content-center" style={{ width: '32px', height: '32px' }}>
                  <FiUsers size={16} />
                </div>
              </div>
              <h3 className="card-title fw-extrabold text-dark m-0 mb-2" style={{ fontSize: '1.7rem' }}>
                {stats.total_users.toLocaleString()}
              </h3>
              <div className="d-flex align-items-center mt-3">
                <FiTrendingUp className="text-success me-1" size={12} />
                <span className="text-success fw-bold" style={{ fontSize: '0.75rem' }}>+8.4%</span>
                <span className="text-muted ms-1" style={{ fontSize: '0.75rem' }}>this month</span>
              </div>
            </div>
          </div>
        </div>

        {/* Pending Requests */}
        <div className="col-12 col-sm-6 col-xl-3">
          <div className="card border-0 shadow-sm h-100 bg-white" style={{ borderBottom: '4px solid var(--bs-warning)' }}>
            <div className="card-body p-3 p-xl-4">
              <div className="d-flex justify-content-between align-items-start mb-2">
                <h6 className="card-subtitle text-muted text-uppercase fw-bold m-0" style={{ fontSize: '0.7rem', letterSpacing: '0.5px' }}>Pending Requests</h6>
                <div className="bg-warning-subtle text-warning rounded-circle d-flex align-items-center justify-content-center" style={{ width: '32px', height: '32px' }}>
                  <FiClock size={16} />
                </div>
              </div>
              <h3 className="card-title fw-extrabold text-dark m-0 mb-2" style={{ fontSize: '1.7rem' }}>
                {stats.pending_verifications.toLocaleString()}
              </h3>
              <div className="d-flex align-items-center mt-3">
                <FiTrendingUp className="text-success me-1" size={12} />
                <span className="text-success fw-bold" style={{ fontSize: '0.75rem' }}>+12%</span>
                <span className="text-muted ms-1" style={{ fontSize: '0.75rem' }}>this month</span>
              </div>
            </div>
          </div>
        </div>

        {/* Approved */}
        <div className="col-12 col-sm-6 col-xl-3">
          <div className="card border-0 shadow-sm h-100 bg-white" style={{ borderBottom: '4px solid var(--bs-success)' }}>
            <div className="card-body p-3 p-xl-4">
              <div className="d-flex justify-content-between align-items-start mb-2">
                <h6 className="card-subtitle text-muted text-uppercase fw-bold m-0" style={{ fontSize: '0.7rem', letterSpacing: '0.5px' }}>Approved</h6>
                <div className="bg-success-subtle text-success rounded-circle d-flex align-items-center justify-content-center" style={{ width: '32px', height: '32px' }}>
                  <FiFileText size={16} />
                </div>
              </div>
              <h3 className="card-title fw-extrabold text-dark m-0 mb-2" style={{ fontSize: '1.7rem' }}>
                {stats.verified_documents.toLocaleString()}
              </h3>
              <div className="d-flex align-items-center mt-3">
                <FiTrendingUp className="text-success me-1" size={12} />
                <span className="text-success fw-bold" style={{ fontSize: '0.75rem' }}>+12%</span>
                <span className="text-muted ms-1" style={{ fontSize: '0.75rem' }}>this month</span>
              </div>
            </div>
          </div>
        </div>

        {/* Rejected */}
        <div className="col-12 col-sm-6 col-xl-3">
          <div className="card border-0 shadow-sm h-100 bg-white" style={{ borderBottom: '4px solid var(--bs-danger)' }}>
            <div className="card-body p-3 p-xl-4">
              <div className="d-flex justify-content-between align-items-start mb-2">
                <h6 className="card-subtitle text-muted text-uppercase fw-bold m-0" style={{ fontSize: '0.7rem', letterSpacing: '0.5px' }}>Rejected</h6>
                <div className="bg-danger-subtle text-danger rounded-circle d-flex align-items-center justify-content-center" style={{ width: '32px', height: '32px' }}>
                  <FiXCircle size={16} />
                </div>
              </div>
              <h3 className="card-title fw-extrabold text-dark m-0 mb-2" style={{ fontSize: '1.7rem' }}>
                {stats.rejected_documents.toLocaleString()}
              </h3>
              <div className="d-flex align-items-center mt-3">
                <FiTrendingUp className="text-success me-1" size={12} style={{ transform: 'rotate(180deg)' }} />
                <span className="text-success fw-bold" style={{ fontSize: '0.75rem' }}>-2%</span>
                <span className="text-muted ms-1" style={{ fontSize: '0.75rem' }}>this month</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="row g-4">
        {/* Document Classification Distribution */}
        <div className="col-12 col-lg-6">
          <div className="card border-0 shadow-sm rounded-4 p-4 h-100">
            <h5 className="fw-bold text-dark font-outfit mb-4">Document Classification Distribution</h5>
            <div className="d-flex flex-column gap-3">
              {Object.keys(docTypeDistribution).length === 0 ? (
                <p className="text-muted text-center py-5">No document distribution data.</p>
              ) : (
                Object.entries(docTypeDistribution).map(([type, count]) => {
                  const percent = Math.round((count / (records.length || 1)) * 100);
                  let progressColor = 'bg-primary';
                  if (type === 'PAN') progressColor = 'bg-success';
                  if (type === 'Driving License') progressColor = 'bg-info';
                  if (type === 'Voter ID') progressColor = 'bg-warning';

                  return (
                    <div key={type}>
                      <div className="d-flex justify-content-between mb-1 small fw-semibold">
                        <span className="text-dark">{type}</span>
                        <span className="text-muted">{count} files ({percent}%)</span>
                      </div>
                      <div className="progress rounded-pill" style={{ height: '8px' }}>
                        <div 
                          className={`progress-bar rounded-pill ${progressColor}`} 
                          role="progressbar" 
                          style={{ width: `${percent}%` }}
                          aria-valuenow={percent} 
                          aria-valuemin="0" 
                          aria-valuemax="100"
                        ></div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>

        {/* Verification Success telemetry */}
        <div className="col-12 col-lg-6">
          <div className="card border-0 shadow-sm rounded-4 p-4 h-100">
            <h5 className="fw-bold text-dark font-outfit mb-4">Verification Success Telemetry</h5>
            <div className="row text-center my-auto">
              <div className="col-6 mb-3">
                <h2 className="fw-extrabold text-success">{stats.verified_documents}</h2>
                <span className="text-muted extra-small text-uppercase fw-bold">Approved Docs</span>
              </div>
              <div className="col-6 mb-3">
                <h2 className="fw-extrabold text-danger">{stats.rejected_documents}</h2>
                <span className="text-muted extra-small text-uppercase fw-bold">Rejected Docs</span>
              </div>
              <div className="col-12 mt-3 pt-3 border-top border-light">
                <div className="d-flex justify-content-between text-muted small">
                  <span>Overall Approval Rate</span>
                  <span className="fw-bold text-dark">
                    {records.length > 0 
                      ? `${Math.round((stats.verified_documents / ((stats.verified_documents + stats.rejected_documents) || 1)) * 100)}%`
                      : '0%'
                    }
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Recent Verification Requests Table */}
      <div className="card border-0 shadow-sm rounded-4 mt-5">
        <div className="card-header bg-transparent border-0 px-4 pt-4 pb-2 d-flex align-items-center justify-content-between">
          <h5 className="fw-bold text-dark font-outfit m-0">Verification Requests</h5>
          <span className="badge bg-light text-dark border px-2.5 py-1.5 rounded-pill">Total: {filteredRecords.length}</span>
        </div>
        
        <div className="card-body p-4 pt-0">
          {/* Search and Filter toolbar */}
          <div className="d-flex flex-wrap justify-content-between align-items-center gap-3 mb-4 pt-3 border-top border-light">
            <div className="d-flex flex-wrap align-items-center gap-2">
              <div className="btn btn-light btn-sm d-flex align-items-center gap-2 rounded-3 py-1.5 px-3 border border-secondary-subtle text-secondary small bg-white">
                <FiSliders size={14} />
                <span>Filter</span>
              </div>
              
              <select 
                className="form-select form-select-sm rounded-3 border-secondary-subtle bg-white shadow-sm font-outfit"
                style={{ width: 'auto', minWidth: '100px', paddingRight: '2.5rem' }}
                value={filterStatus}
                onChange={(e) => { setFilterStatus(e.target.value); setCurrentPage(1); }}
              >
                <option value="All">All Statuses</option>
                <option value="Verified">Approved</option>
                <option value="Pending">Pending</option>
                <option value="Rejected">Rejected</option>
                <option value="Under Review">Under Review</option>
                <option value="Returned">Returned</option>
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
                <option value="accuracy">Sort By: Accuracy</option>
              </select>
            </div>

            {/* Search box */}
            <div className="position-relative w-100 w-sm-auto" style={{ maxWidth: '320px', minWidth: '240px' }}>
              <FiSearch className="position-absolute top-50 start-0 translate-middle-y text-secondary ms-3" size={14} />
              <input
                type="text"
                className="form-control rounded-pill border-secondary-subtle ps-5 py-2 text-dark font-outfit"
                placeholder="Search name, ID, number..."
                value={searchTerm}
                onChange={(e) => { setSearchTerm(e.target.value); setCurrentPage(1); }}
              />
            </div>
          </div>

          <div className="table-responsive rounded-3">
            <table className="table table-hover align-middle mb-0">
              <thead className="table-light border-0">
                <tr className="d-table-row">
                  <th className="px-4 py-3 border-0 text-muted fw-bold extra-small text-uppercase d-table-cell" scope="col">Request ID</th>
                  <th className="py-3 border-0 text-muted fw-bold extra-small text-uppercase d-table-cell" scope="col">Submitter Details</th>
                  <th className="py-3 border-0 text-muted fw-bold extra-small text-uppercase d-table-cell" scope="col">Document Type</th>
                  <th className="py-3 border-0 text-muted fw-bold extra-small text-uppercase d-table-cell" scope="col">Document Number</th>
                  <th className="py-3 border-0 text-muted fw-bold extra-small text-uppercase d-table-cell" scope="col">Submitted On</th>
                  <th className="py-3 border-0 text-muted fw-bold extra-small text-uppercase d-table-cell" scope="col">Status</th>
                  <th className="px-4 py-3 border-0 text-muted fw-bold extra-small text-uppercase text-end d-table-cell" scope="col">Action</th>
                </tr>
              </thead>
              <tbody>
                {currentRecords.length === 0 ? (
                  <tr>
                    <td colSpan="7" className="text-center py-5 text-muted">
                      {searchTerm || filterStatus !== 'All' ? 'No records matching filters.' : 'No document records found in the database.'}
                    </td>
                  </tr>
                ) : (
                  currentRecords.map((record) => (
                    <tr key={record.id} className="border-bottom border-light">
                      <td className="px-4 py-3 fw-bold text-dark">DV-{record.id}</td>
                      <td className="py-3">
                        <div className="fw-bold text-dark text-truncate" style={{ maxWidth: '200px' }}>{record.name || 'N/A'}</div>
                        <div className="text-muted extra-small text-truncate" style={{ maxWidth: '250px' }}>{record.address || 'No Address'}</div>
                      </td>
                      <td className="py-3">
                        <span className="badge bg-light text-dark border px-2 py-1 rounded">
                          {record.document_type}
                        </span>
                      </td>
                      <td className="py-3 fw-mono text-dark small">{record.document_number ? `**** ${String(record.document_number).slice(-4)}` : '—'}</td>
                      <td className="py-3 text-muted small">{formatDate(record.created_at)}</td>
                      <td className="py-3">
                        <span className={`badge px-2.5 py-1.5 rounded-pill fw-semibold small ${getStatusBadgeClass(record.status)}`}>
                          {record.status}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-end">
                        <div className="d-flex justify-content-end gap-2">
                          <button
                            className="btn btn-outline-primary btn-sm rounded-circle d-flex align-items-center justify-content-center p-2"
                            title="View Details"
                            onClick={() => openDetailsModal(record)}
                            style={{ width: '32px', height: '32px' }}
                          >
                            <FiEye size={16} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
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
        </div>
      </div>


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

export default AdminDashboard;
