import React, { useState } from 'react';
import { FiEye, FiTrash2, FiSearch, FiLayers } from 'react-icons/fi';

const RecordTable = ({ records, onViewDetails, onDeleteRecord }) => {
  const [searchTerm, setSearchTerm] = useState('');

  // 1. Filter records dynamically based on search term
  const filteredRecords = records.filter(record => {
    const term = searchTerm.toLowerCase();
    return (
      (record.name && record.name.toLowerCase().includes(term)) ||
      record.document_type.toLowerCase().includes(term) ||
      record.document_number.toLowerCase().includes(term)
    );
  });

  // 2. Helper to get document badges colors
  const getBadgeClass = (docType) => {
    switch (docType) {
      case 'Aadhaar':
        return 'bg-primary-subtle text-primary border border-primary-subtle';
      case 'PAN':
        return 'bg-success-subtle text-success border border-success-subtle';
      case 'Driving License':
        return 'bg-info-subtle text-info border border-info-subtle';
      default:
        return 'bg-secondary-subtle text-secondary border border-secondary-subtle';
    }
  };

  // 3. Helper to format SQL dates
  const formatDate = (dateStr) => {
    try {
      const date = new Date(dateStr);
      return date.toLocaleDateString('en-IN', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit'
      });
    } catch (e) {
      return dateStr;
    }
  };

  // 4. Mask document number for dashboard display
  const maskDocumentNumber = (docNumber) => {
    if (!docNumber || typeof docNumber !== 'string') return 'Not Available';
    const cleaned = docNumber.trim();
    if (cleaned.length <= 4) return cleaned;
    const visible = cleaned.slice(-4);
    const maskedLength = cleaned.length - 4;
    return `${'*'.repeat(maskedLength)}${visible}`;
  };

  return (
    <div className="card border-0 shadow-sm rounded-4 p-4 mt-4">
      <div className="d-flex flex-column flex-sm-row justify-content-between align-items-stretch align-items-sm-center gap-3 mb-4">
        <div>
          <h5 className="font-outfit fw-bold text-dark mb-1">Database Records Dashboard</h5>
          <p className="text-muted small mb-0">List of all verified documents saved in SQLite.</p>
        </div>
        
        {/* Real-time search bar */}
        <div className="position-relative" style={{ maxWidth: '320px' }}>
          <FiSearch className="position-absolute top-50 start-0 translate-middle-y text-secondary ms-3" />
          <input
            type="text"
            className="form-control rounded-pill border-secondary-subtle ps-5 py-2 text-dark font-outfit"
            placeholder="Search name, type, number..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
          />
        </div>
      </div>

      {filteredRecords.length === 0 ? (
        /* Empty State */
        <div className="text-center py-5 border rounded-4 bg-light text-muted">
          <FiLayers size={48} className="text-secondary-subtle mb-3" />
          <h6 className="fw-semibold">No Records Found</h6>
          <p className="small mb-0">
            {searchTerm ? 'No results match your search query.' : 'Database is empty. Process and save a document to see records here.'}
          </p>
        </div>
      ) : (
        /* Records Table */
        <div className="table-responsive rounded-3">
          <table className="table table-hover table-borderless align-middle mb-0">
            <thead className="table-light font-outfit fw-bold border-bottom">
              <tr>
                <th className="py-3 ps-3 text-secondary" style={{ width: '80px' }}>ID</th>
                <th className="py-3 text-secondary">Card Holder Name</th>
                <th className="py-3 text-secondary" style={{ width: '160px' }}>Type</th>
                <th className="py-3 text-secondary">Document Number</th>
                <th className="py-3 text-secondary" style={{ width: '180px' }}>Upload Date</th>
                <th className="py-3 text-center text-secondary" style={{ width: '120px' }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filteredRecords.map((record, index) => (
                <tr key={record.id} className="border-bottom-subtle">
                  <td className="ps-3 fw-bold text-dark">#{record.id}</td>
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
                      {maskDocumentNumber(record.document_number)}
                    </code>
                  </td>
                  <td className="text-muted small">{formatDate(record.created_at)}</td>
                  <td>
                    <div className="d-flex justify-content-center gap-2">
                      {/* View Details Eye Icon */}
                      <button
                        className="btn btn-outline-primary btn-sm rounded-circle d-flex align-items-center justify-content-center p-2"
                        title="View Full Details"
                        onClick={() => onViewDetails(record)}
                        style={{ width: '32px', height: '32px' }}
                      >
                        <FiEye size={16} />
                      </button>
                      {/* Delete Record */}
                      <button
                        className="btn btn-outline-danger btn-sm rounded-circle d-flex align-items-center justify-content-center p-2"
                        title="Delete Record"
                        onClick={() => {
                          if (window.confirm("Are you sure you want to delete this record?")) {
                            onDeleteRecord(record.id);
                          }
                        }}
                        style={{ width: '32px', height: '32px' }}
                      >
                        <FiTrash2 size={16} />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};

export default RecordTable;
