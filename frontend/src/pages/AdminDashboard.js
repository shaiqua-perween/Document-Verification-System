import React, { useState, useEffect } from 'react';
import { FiUsers, FiClock, FiFileText, FiXCircle, FiTrendingUp, FiShield } from 'react-icons/fi';
import apiService from '../services/api';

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

  // Compute document distribution stats
  const docTypeDistribution = records.reduce((acc, rec) => {
    const type = rec.document_type || 'Unknown';
    acc[type] = (acc[type] || 0) + 1;
    return acc;
  }, {});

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
    </div>
  );
}

export default AdminDashboard;
