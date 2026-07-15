import React, { useEffect, useState, useRef } from 'react';
import { FiUser, FiMail, FiPhone, FiCalendar, FiAward, FiEdit2, FiCheckCircle, FiTrash2 } from 'react-icons/fi';
import apiService from '../services/api';

function Profile({ currentUser, onUserUpdated }) {
  const [formData, setFormData] = useState({
    first_name: '',
    last_name: '',
    email: '',
    phone_number: '',
    address: ''
  });
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const fileInputRef = useRef(null);

  useEffect(() => {
    setFormData({
      first_name: currentUser?.first_name || '',
      last_name: currentUser?.last_name || '',
      email: currentUser?.email || '',
      phone_number: currentUser?.phone_number || '',
      address: currentUser?.address || ''
    });
  }, [currentUser]);

  const fullName = [formData.first_name, formData.last_name].filter(Boolean).join(' ').trim();
  const displayEmail = formData.email || currentUser?.email || '';
  const displayPhone = formData.phone_number || currentUser?.phone_number || '';
  const formattedDate = currentUser?.created_at
    ? new Date(currentUser.created_at).toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' })
    : '—';

  let initials = 'U';
  if (fullName) {
    initials = fullName
      .split(/\s+/)
      .slice(0, 2)
      .map((segment) => segment[0])
      .join('')
      .toUpperCase();
  } else if (displayEmail) {
    initials = displayEmail[0].toUpperCase();
  }

  const verificationStatus = currentUser?.verification_status || 'Pending';
  const roleLabel = currentUser?.role || 'user';

  if (!currentUser) {
    return (
      <div className="d-flex justify-content-center align-items-center py-5">
        <div className="spinner-border text-primary" role="status">
          <span className="visually-hidden">Loading...</span>
        </div>
      </div>
    );
  }

  const handleChange = (field) => (event) => {
    setFormData((prev) => ({ ...prev, [field]: event.target.value }));
  };

  const handleCancel = () => {
    setFormData({
      first_name: currentUser?.first_name || '',
      last_name: currentUser?.last_name || '',
      email: currentUser?.email || '',
      phone_number: currentUser?.phone_number || '',
      address: currentUser?.address || ''
    });
    setError('');
    setMessage('');
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setSaving(true);
    setError('');
    setMessage('');

    try {
      await apiService.updateCurrentUser({
        first_name: formData.first_name || null,
        last_name: formData.last_name || null,
        email: formData.email || null,
        phone_number: formData.phone_number || null,
        address: formData.address || null
      });

      if (onUserUpdated) {
        await onUserUpdated();
      }
      setMessage('Profile updated successfully.');
    } catch (err) {
      setError(err.response?.data?.detail || 'Unable to save changes right now.');
    } finally {
      setSaving(false);
    }
  };

  const handleTriggerUpload = () => {
    fileInputRef.current?.click();
  };

  const handlePhotoChange = async (event) => {
    const file = event.target.files?.[0];
    if (!file) return;

    setError('');
    setMessage('');
    try {
      await apiService.uploadProfileImage(file);
      if (onUserUpdated) {
        await onUserUpdated();
      }
      setMessage('Profile picture updated successfully.');
    } catch (err) {
      setError(err.response?.data?.detail || 'Failed to upload profile picture.');
    }
  };

  const handlePhotoRemove = async () => {
    if (!window.confirm('Are you sure you want to remove your profile picture?')) return;

    setError('');
    setMessage('');
    try {
      await apiService.deleteProfileImage();
      if (onUserUpdated) {
        await onUserUpdated();
      }
      setMessage('Profile picture removed successfully.');
    } catch (err) {
      setError(err.response?.data?.detail || 'Failed to remove profile picture.');
    }
  };

  return (
    <div className="container-fluid py-4">
      <div className="mb-4">
        <h2 className="fw-bold text-dark font-outfit m-0">Profile</h2>
        <p className="text-muted m-0 small">Manage your personal information and preferences.</p>
      </div>

      <div className="row g-4">
        <div className="col-12 col-xl-4">
          <div className="card border-0 shadow-sm rounded-4 h-100">
            <div className="card-body p-4 d-flex flex-column align-items-center">
              <input 
                type="file" 
                ref={fileInputRef} 
                onChange={handlePhotoChange} 
                style={{ display: 'none' }} 
                accept="image/*" 
              />
              
              <div 
                className="position-relative mb-3 cursor-pointer" 
                onClick={handleTriggerUpload}
                style={{ cursor: 'pointer' }}
                title="Click to change photo"
              >
                {currentUser.profile_image ? (
                  <img
                    src={apiService.getImageUrl(currentUser.profile_image)}
                    alt="Profile"
                    className="rounded-circle shadow-sm hover-opacity"
                    style={{ width: '90px', height: '90px', objectFit: 'cover' }}
                  />
                ) : (
                  <div className="bg-primary text-white rounded-circle d-flex align-items-center justify-content-center fw-bold fs-3 shadow-sm hover-opacity" style={{ width: '90px', height: '90px' }}>
                    {initials}
                  </div>
                )}
              </div>

              <h5 className="fw-bold text-dark mb-1">{fullName || 'User'}</h5>
              <p className="text-muted extra-small mb-4 text-break">{displayEmail || displayPhone || 'No contact details provided'}</p>

              <div className="w-100 border-top border-light pt-3 d-flex flex-column gap-2 mb-4">
                <div className="d-flex align-items-center gap-3 p-2 border border-light rounded-3">
                  <div className="bg-light p-2 rounded text-muted">
                    <FiMail size={16} />
                  </div>
                  <div>
                    <div className="extra-small text-muted text-uppercase fw-bold" style={{ fontSize: '0.6rem' }}>Email</div>
                    <div className="small fw-semibold text-dark text-break">{displayEmail || '—'}</div>
                  </div>
                </div>

                <div className="d-flex align-items-center gap-3 p-2 border border-light rounded-3">
                  <div className="bg-light p-2 rounded text-muted">
                    <FiPhone size={16} />
                  </div>
                  <div>
                    <div className="extra-small text-muted text-uppercase fw-bold" style={{ fontSize: '0.6rem' }}>Phone</div>
                    <div className="small fw-semibold text-dark">{displayPhone || '—'}</div>
                  </div>
                </div>

                <div className="d-flex align-items-center gap-3 p-2 border border-light rounded-3">
                  <div className="bg-light p-2 rounded text-muted">
                    <FiCalendar size={16} />
                  </div>
                  <div>
                    <div className="extra-small text-muted text-uppercase fw-bold" style={{ fontSize: '0.6rem' }}>Joined</div>
                    <div className="small fw-semibold text-dark">{formattedDate}</div>
                  </div>
                </div>

                <div className="d-flex align-items-center gap-3 p-2 border border-light rounded-3">
                  <div className="bg-light p-2 rounded text-muted">
                    <FiUser size={16} />
                  </div>
                  <div>
                    <div className="extra-small text-muted text-uppercase fw-bold" style={{ fontSize: '0.6rem' }}>Role</div>
                    <div className="small fw-semibold text-dark">{roleLabel}</div>
                  </div>
                </div>
              </div>

              <div className="d-flex flex-column gap-2 w-100">
                <button 
                  className="btn btn-outline-secondary fw-bold rounded-3 d-flex align-items-center justify-content-center gap-2" 
                  type="button"
                  onClick={handleTriggerUpload}
                >
                  <FiEdit2 size={16} /> Change photo
                </button>
                
                {currentUser.profile_image && (
                  <button 
                    className="btn btn-outline-danger fw-bold rounded-3 d-flex align-items-center justify-content-center gap-2" 
                    type="button"
                    onClick={handlePhotoRemove}
                  >
                    <FiTrash2 size={16} /> Remove photo
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>

        <div className="col-12 col-xl-8">
          <form onSubmit={handleSubmit} className="d-flex flex-column gap-4 h-100">
            <div className="card border-0 shadow-sm rounded-4 flex-grow-1">
              <div className="card-body p-4">
                <h5 className="fw-bold text-dark mb-1">Personal information</h5>
                <p className="text-muted small mb-4">Keep your details up to date for faster verifications.</p>

                {message && <div className="alert alert-success py-2">{message}</div>}
                {error && <div className="alert alert-danger py-2">{error}</div>}

                <div className="row g-3 mb-3">
                  <div className="col-md-6">
                    <label className="form-label text-dark fw-semibold small">First name</label>
                    <input type="text" className="form-control rounded-3 py-2" value={formData.first_name} onChange={handleChange('first_name')} />
                  </div>
                  <div className="col-md-6">
                    <label className="form-label text-dark fw-semibold small">Last name</label>
                    <input type="text" className="form-control rounded-3 py-2" value={formData.last_name} onChange={handleChange('last_name')} />
                  </div>
                </div>

                <div className="row g-3 mb-3">
                  <div className="col-md-6">
                    <label className="form-label text-dark fw-semibold small">Email</label>
                    <input type="email" className="form-control rounded-3 py-2" value={formData.email} onChange={handleChange('email')} />
                  </div>
                  <div className="col-md-6">
                    <label className="form-label text-dark fw-semibold small">Phone</label>
                    <input type="tel" className="form-control rounded-3 py-2" value={formData.phone_number} onChange={handleChange('phone_number')} />
                  </div>
                </div>

                <div className="mb-3">
                  <label className="form-label text-dark fw-semibold small">Address</label>
                  <input type="text" className="form-control rounded-3 py-2" value={formData.address} onChange={handleChange('address')} />
                </div>
              </div>
            </div>

            <div className="d-flex justify-content-end gap-3">
              <button className="btn btn-light fw-bold rounded-3 px-4 border" type="button" onClick={handleCancel}>Cancel</button>
              <button className="btn btn-primary fw-bold rounded-3 px-4 shadow-sm" type="submit" disabled={saving}>
                {saving ? 'Saving…' : 'Save changes'}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}

export default Profile;
