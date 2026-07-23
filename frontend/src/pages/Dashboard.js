import React, { useState, useEffect } from 'react';
import { FiUsers, FiFileText, FiCheckCircle, FiClock, FiActivity, FiEye, FiArrowUpRight, FiFilter, FiAlertTriangle, FiTrash2, FiAward, FiSearch, FiSliders, FiEdit } from 'react-icons/fi';
import { useNavigate } from 'react-router-dom';
import apiService from '../services/api';

function Dashboard({ onViewDetails }) {
  const navigate = useNavigate();
  const [stats, setStats] = useState({
    total_documents: 0,
    verified_documents: 0,
    pending_documents: 0,
    rejected_documents: 0
  });
  const [recentRecords, setRecentRecords] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [totalRewardPoints, setTotalRewardPoints] = useState(0);

  // Search/Filter/Sort/Pagination state
  const [searchTerm, setSearchTerm] = useState('');
  const [filterStatus, setFilterStatus] = useState('All');
  const [filterDocType, setFilterDocType] = useState('All');
  const [sortBy, setSortBy] = useState('newest');
  const [currentPage, setCurrentPage] = useState(1);
  const [recordsPerPage] = useState(10);

  useEffect(() => {
    fetchDashboardData();
  }, []);

  const fetchDashboardData = async () => {
    try {
      setLoading(true);
      // Fetch summary statistics
      const statsData = await apiService.getStatsSummary();
      setStats(statsData);

      // Fetch all records
      const records = await apiService.getAllRecords();
      setRecentRecords(records);
      
      // Calculate reward points matching the getRewardPoints logic in history
      const totalPoints = records.reduce((sum, record) => {
        const basePoints = {
          Aadhaar: 80,
          PAN: 70,
          'Driving License': 90,
          'Voter ID': 75
        };
        const typePoints = basePoints[record.document_type] || 60;
        const accuracyBonus = record.accuracy >= 90 ? 25 : record.accuracy >= 70 ? 10 : 0;
        const points = record.status === 'Verified' ? typePoints + accuracyBonus : 0;
        return sum + points;
      }, 0);
      
      setTotalRewardPoints(totalPoints);
      setError(null);
    } catch (err) {
      console.error("Error fetching dashboard data:", err);
      setError("Failed to fetch dashboard data. Please make sure the backend is running.");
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

  const filteredRecords = recentRecords.filter(record => {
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
      {/* Welcome Branding Header */}
      <div className="d-flex flex-column flex-md-row align-items-start align-items-md-center justify-content-between gap-3 mb-4 pb-3 border-bottom border-secondary border-opacity-10">
        <div>
          <h2 className="fw-bold text-dark font-outfit m-0">Tata Steel UISL Verification Dashboard</h2>
          <p className="text-muted m-0 small">Overview of document extraction activity, verification statuses, and processing metrics.</p>
        </div>
        <div className="bg-primary-subtle text-primary border border-primary-subtle px-3 py-1.5 rounded-3 fw-semibold small">
          Active Node: Jamshedpur HQ
        </div>
      </div>

      {error && (
        <div className="alert alert-danger border-0 shadow-sm mb-4" role="alert">
          {error}
        </div>
      )}

      {/* Stats Cards Layout: 4 Cards Above, 1 Card Below */}
      {/* Row 1: 4 Cards Above */}
      <div className="row g-4 mb-4">
        {/* Total Documents Card */}
        <div className="col-12 col-sm-6 col-xl-3">
          <div className="card border-0 shadow-sm h-100 position-relative overflow-hidden" style={{ borderLeft: '4px solid #002d62 !important' }}>
            <div className="card-body p-4 d-flex align-items-center">
              <div className="bg-primary-subtle p-3 rounded-4 me-3 text-primary">
                <FiFileText size={24} style={{ color: '#002d62' }} />
              </div>
              <div>
                <h6 className="card-subtitle text-muted text-uppercase fw-bold mb-1 extra-small">Total Documents</h6>
                <h3 className="card-title fw-extrabold m-0 text-dark" style={{ fontSize: '1.8rem' }}>{stats.total_documents}</h3>
              </div>
            </div>
            <div className="position-absolute bg-primary opacity-5" style={{ width: '120px', height: '120px', right: '-40px', bottom: '-40px', borderRadius: '50%' }}></div>
          </div>
        </div>

        {/* Verified Documents Card */}
        <div className="col-12 col-sm-6 col-xl-3">
          <div className="card border-0 shadow-sm h-100 position-relative overflow-hidden" style={{ borderLeft: '4px solid #198754 !important' }}>
            <div className="card-body p-4 d-flex align-items-center">
              <div className="bg-success-subtle p-3 rounded-4 me-3 text-success">
                <FiCheckCircle size={24} />
              </div>
              <div>
                <h6 className="card-subtitle text-muted text-uppercase fw-bold mb-1 extra-small">Verified</h6>
                <h3 className="card-title fw-extrabold m-0 text-dark" style={{ fontSize: '1.8rem' }}>{stats.verified_documents}</h3>
              </div>
            </div>
            <div className="position-absolute bg-success opacity-5" style={{ width: '120px', height: '120px', right: '-40px', bottom: '-40px', borderRadius: '50%' }}></div>
          </div>
        </div>

        {/* Pending Documents Card */}
        <div className="col-12 col-sm-6 col-xl-3">
          <div className="card border-0 shadow-sm h-100 position-relative overflow-hidden" style={{ borderLeft: '4px solid #ffc107 !important' }}>
            <div className="card-body p-4 d-flex align-items-center">
              <div className="bg-warning-subtle p-3 rounded-4 me-3 text-warning">
                <FiClock size={24} />
              </div>
              <div>
                <h6 className="card-subtitle text-muted text-uppercase fw-bold mb-1 extra-small">Pending Review</h6>
                <h3 className="card-title fw-extrabold m-0 text-dark" style={{ fontSize: '1.8rem' }}>{stats.pending_documents}</h3>
              </div>
            </div>
            <div className="position-absolute bg-warning opacity-5" style={{ width: '120px', height: '120px', right: '-40px', bottom: '-40px', borderRadius: '50%' }}></div>
          </div>
        </div>

        {/* Rejected Documents Card */}
        <div className="col-12 col-sm-6 col-xl-3">
          <div className="card border-0 shadow-sm h-100 position-relative overflow-hidden" style={{ borderLeft: '4px solid #dc3545 !important' }}>
            <div className="card-body p-4 d-flex align-items-center">
              <div className="bg-danger-subtle p-3 rounded-4 me-3 text-danger">
                <FiAlertTriangle size={24} />
              </div>
              <div>
                <h6 className="card-subtitle text-muted text-uppercase fw-bold mb-1 extra-small">Rejected</h6>
                <h3 className="card-title fw-extrabold m-0 text-dark" style={{ fontSize: '1.8rem' }}>{stats.rejected_documents}</h3>
              </div>
            </div>
            <div className="position-absolute bg-danger opacity-5" style={{ width: '120px', height: '120px', right: '-40px', bottom: '-40px', borderRadius: '50%' }}></div>
          </div>
        </div>
      </div>

      {/* Combined Feature Panel (Reward Points + Status Breakdown) */}
      <div className="row g-4 mb-5">
        {/* Left Column: My Reward Points Earned */}
        <div className="col-12 col-md-5 col-xl-4">
          <div className="card border-0 shadow-sm h-100 rounded-4 overflow-hidden position-relative" style={{ background: 'linear-gradient(135deg, #6f42c1 0%, #4f2d8c 100%)', color: '#fff' }}>
            <div className="card-body p-4 d-flex flex-column justify-content-between position-relative" style={{ zIndex: 2 }}>
              <div>
                <div className="d-flex align-items-center justify-content-between mb-3">
                  <span className="badge bg-white bg-opacity-20 text-white rounded-pill px-3 py-1.5 fw-bold small font-outfit" style={{ fontSize: '0.7rem' }}>
                    🏆 Gamified Rewards
                  </span>
                  <FiAward size={24} className="text-warning" />
                </div>
                <h5 className="font-outfit fw-bold mb-1 text-white-50 small text-uppercase" style={{ letterSpacing: '0.5px' }}>My Reward Points Earned</h5>
                <h2 className="fw-extrabold m-0 text-white" style={{ fontSize: '2.5rem', letterSpacing: '-0.5px' }}>
                  {totalRewardPoints.toLocaleString()} <span style={{ fontSize: '1rem', fontWeight: '500' }}>PTS</span>
                </h2>
              </div>
              <div className="mt-4 pt-3 border-top border-white border-opacity-10">
                <p className="extra-small m-0 text-white-50" style={{ lineHeight: '1.4' }}>
                  Points are dynamically earned and calculated from verified and approved document extractions. Keep up the high accuracy uploads!
                </p>
              </div>
            </div>
            {/* Background design elements */}
            <div className="position-absolute bg-white opacity-5" style={{ width: '150px', height: '150px', right: '-30px', top: '-30px', borderRadius: '50%' }}></div>
            <div className="position-absolute bg-warning opacity-10" style={{ width: '200px', height: '200px', left: '-50px', bottom: '-50px', borderRadius: '50%' }}></div>
          </div>
        </div>

        {/* Right Column: Status Breakdown Distribution */}
        <div className="col-12 col-md-7 col-xl-8">
          <div className="card border-0 shadow-sm h-100 rounded-4 p-4 bg-white">
            <h5 className="fw-bold text-dark font-outfit mb-2">Status Breakdown Distribution</h5>
            <p className="text-muted extra-small mb-4">Overall distribution and approval metrics across all uploaded document submissions.</p>
            
            <div className="d-flex flex-column gap-3 my-auto">
              {/* Approved Bar */}
              <div>
                <div className="d-flex justify-content-between mb-1 small fw-semibold">
                  <span className="text-dark small">Approved / Verified</span>
                  <span className="text-muted small">
                    {stats.verified_documents} files ({stats.total_documents > 0 ? Math.round((stats.verified_documents / stats.total_documents) * 100) : 0}%)
                  </span>
                </div>
                <div className="progress rounded-pill bg-light" style={{ height: '8px' }}>
                  <div 
                    className="progress-bar rounded-pill bg-success" 
                    role="progressbar" 
                    style={{ width: `${stats.total_documents > 0 ? (stats.verified_documents / stats.total_documents) * 100 : 0}%` }}
                    aria-valuenow={stats.verified_documents} 
                    aria-valuemin="0" 
                    aria-valuemax={stats.total_documents}
                  ></div>
                </div>
              </div>

              {/* Pending Bar */}
              <div>
                <div className="d-flex justify-content-between mb-1 small fw-semibold">
                  <span className="text-dark small">Pending Review</span>
                  <span className="text-muted small">
                    {stats.pending_documents} files ({stats.total_documents > 0 ? Math.round((stats.pending_documents / stats.total_documents) * 100) : 0}%)
                  </span>
                </div>
                <div className="progress rounded-pill bg-light" style={{ height: '8px' }}>
                  <div 
                    className="progress-bar rounded-pill bg-warning" 
                    role="progressbar" 
                    style={{ width: `${stats.total_documents > 0 ? (stats.pending_documents / stats.total_documents) * 100 : 0}%` }}
                    aria-valuenow={stats.pending_documents} 
                    aria-valuemin="0" 
                    aria-valuemax={stats.total_documents}
                  ></div>
                </div>
              </div>

              {/* Rejected Bar */}
              <div>
                <div className="d-flex justify-content-between mb-1 small fw-semibold">
                  <span className="text-dark small">Rejected Documents</span>
                  <span className="text-muted small">
                    {stats.rejected_documents} files ({stats.total_documents > 0 ? Math.round((stats.rejected_documents / stats.total_documents) * 100) : 0}%)
                  </span>
                </div>
                <div className="progress rounded-pill bg-light" style={{ height: '8px' }}>
                  <div 
                    className="progress-bar rounded-pill bg-danger" 
                    role="progressbar" 
                    style={{ width: `${stats.total_documents > 0 ? (stats.rejected_documents / stats.total_documents) * 100 : 0}%` }}
                    aria-valuenow={stats.rejected_documents} 
                    aria-valuemin="0" 
                    aria-valuemax={stats.total_documents}
                  ></div>
                </div>
              </div>

            </div>
          </div>
        </div>
      </div>

      {/* Recent Verifications Section */}
      <div className="card border-0 shadow-sm rounded-4">
        <div className="card-header bg-transparent border-0 px-4 pt-4 pb-2 d-flex align-items-center justify-content-between">
          <h5 className="fw-bold text-dark font-outfit m-0">Verification Activity</h5>
          <span className="badge bg-light text-dark border px-2.5 py-1.5 rounded-pill">All Saved Documents ({filteredRecords.length})</span>
        </div>
        
        <div className="card-body p-4 pt-0">
          {/* Search and Filter toolbar */}
          <div className="d-flex flex-wrap justify-content-between align-items-center gap-3 mb-4 pt-3 border-top border-light">
            <div className="d-flex flex-wrap align-items-center gap-2">
              <select 
                className="form-select form-select-sm rounded-3 border-secondary-subtle bg-white shadow-sm font-outfit"
                style={{ width: 'auto', minWidth: '130px', paddingRight: '2.5rem' }}
                value={filterDocType}
                onChange={(e) => { setFilterDocType(e.target.value); setCurrentPage(1); }}
              >
                <option value="All">All Doc Types</option>
                <option value="Aadhaar">Aadhaar</option>
                <option value="PAN">PAN</option>
                <option value="Driving License">Driving License</option>
                <option value="Voter ID">Voter ID</option>
              </select>
              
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
                placeholder="Search holder, type, status..."
                value={searchTerm}
                onChange={(e) => { setSearchTerm(e.target.value); setCurrentPage(1); }}
              />
            </div>
          </div>

          <div className="table-responsive rounded-3">
            <table className="table table-hover align-middle mb-0">
              <thead className="table-light border-0 d-table-header-group">
                <tr className="d-table-row">
                  <th className="px-4 py-3 border-0 text-muted fw-bold extra-small text-uppercase d-table-cell" scope="col">ID</th>
                  <th className="py-3 border-0 text-muted fw-bold extra-small text-uppercase d-table-cell" scope="col">Name</th>
                  <th className="py-3 border-0 text-muted fw-bold extra-small text-uppercase d-table-cell" scope="col">Type</th>
                  <th className="py-3 border-0 text-muted fw-bold extra-small text-uppercase d-table-cell" scope="col">Document Number</th>
                  <th className="py-3 border-0 text-muted fw-bold extra-small text-uppercase d-table-cell" scope="col">Uploaded On</th>
                  <th className="py-3 border-0 text-muted fw-bold extra-small text-uppercase d-table-cell" scope="col">Status</th>
                  <th className="py-3 border-0 text-muted fw-bold extra-small text-uppercase d-table-cell" scope="col">Remarks</th>
                  <th className="px-4 py-3 border-0 text-muted fw-bold extra-small text-uppercase text-end d-table-cell" scope="col">Action</th>
                </tr>
              </thead>
              <tbody>
                {currentRecords.length === 0 ? (
                  <tr>
                    <td colSpan="8" className="text-center py-5 text-muted">
                      {searchTerm || filterStatus !== 'All' ? 'No records matching filters.' : 'No records found in database. Start by uploading a document in the "Upload Document" tab.'}
                    </td>
                  </tr>
                ) : (
                  currentRecords.map((record) => (
                    <tr key={record.id} className="border-bottom border-light">
                      <td className="px-4 py-3 text-dark fw-semibold small">DV-{record.id}</td>
                      <td className="py-3">
                        <div className="fw-bold text-dark text-truncate" style={{ maxWidth: '200px' }}>{record.name || 'N/A'}</div>
                      </td>
                      <td className="py-3">
                        <span className="badge bg-light text-dark border px-2 py-1 rounded">
                          {record.document_type}
                        </span>
                      </td>
                      <td className="py-3 fw-mono text-dark small">{record.document_number ? `**** ${String(record.document_number).slice(-4)}` : '—'}</td>
                      <td className="py-3 text-muted small">
                        {formatDate(record.created_at)}
                      </td>
                      <td className="py-3">
                        <span className={`badge px-2.5 py-1.5 rounded-pill fw-semibold small ${getStatusBadgeClass(record.status)}`}>
                          {record.status}
                        </span>
                      </td>
                      <td className="py-3 text-muted small text-truncate" style={{ maxWidth: '180px' }}>
                        {record.remarks || '—'}
                      </td>
                      <td className="px-4 py-3 text-end">
                        <div className="d-flex justify-content-end gap-2">
                          <button
                            className="btn btn-outline-primary btn-sm rounded-circle d-flex align-items-center justify-content-center p-2"
                            title="View Details"
                            onClick={() => onViewDetails(record)}
                            style={{ width: '32px', height: '32px' }}
                          >
                            <FiEye size={16} />
                          </button>
                          <button
                            className="btn btn-outline-secondary btn-sm rounded-circle d-flex align-items-center justify-content-center p-2"
                            title="Edit Record"
                            onClick={() => onViewDetails(record, true)}
                            style={{ width: '32px', height: '32px' }}
                          >
                            <FiEdit size={16} />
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
    </div>
  );
}

export default Dashboard;
