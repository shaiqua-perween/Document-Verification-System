import React, { useState } from 'react';
import { NavLink } from 'react-router-dom';
import { 
  FiGrid, 
  FiUpload, 
  FiFileText, 
  FiCheckSquare, 
  FiUser, 
  FiLogOut, 
  FiActivity,
  FiX
} from 'react-icons/fi';
import './Sidebar.css';

function Sidebar({ role, onLogout, collapsed, setCollapsed }) {
  const isAdmin = role === 'admin';
  
  // States for collapsible dropdowns
  const [userMenuOpen, setUserMenuOpen] = useState(true);
  const [adminMenuOpen, setAdminMenuOpen] = useState(true);

  return (
    <aside className={`sidebar shadow-sm ${collapsed ? 'collapsed' : ''}`}>
      {/* Sidebar Header - Brand Logo */}
      <div className="sidebar-brand-container position-relative">
        {/* Mobile Close Button */}
        {!collapsed && setCollapsed && (
          <button 
            className="btn btn-link text-dark position-absolute top-50 end-0 translate-middle-y me-2 p-1 border-0 shadow-none d-lg-none"
            onClick={() => setCollapsed(true)}
            title="Close Sidebar"
            style={{ color: 'inherit' }}
          >
            <FiX size={20} />
          </button>
        )}
        <div className="brand-logo d-flex align-items-center justify-content-center">
          <img 
            src="https://thfvnext.bing.com/th/id/OIP.qLfV9-PrqUwDgnDiP3JWVgHaEK?w=295&h=180&c=7&r=0&o=7&cb=thfvnextfalcon3&dpr=1.3&pid=1.7&rm=3" 
            alt="Brand Logo" 
            style={{ width: '46px', height: 'auto', borderRadius: '4px' }} 
          />
        </div>
        {!collapsed && (
          <div className="d-flex flex-column text-start justify-content-center">
            <span className="brand-name fw-bold tracking-tight animate-fade-in">
              TATA STEEL UISL
            </span>
            <span className="brand-subname animate-fade-in text-secondary">
              Smart Doc Verify
            </span>
          </div>
        )}
      </div>

      {/* Navigation Links */}
      <div className="sidebar-menu flex-grow-1 py-3 px-2 overflow-y-auto">
        
        {/* MAIN Group */}
        <div className="menu-group mb-3">
          {!collapsed && <p className="menu-label text-uppercase px-3 py-1 mb-1 font-outfit">Main</p>}
          <NavLink 
            to="/dashboard" 
            className={({ isActive }) => `menu-item d-flex align-items-center gap-3 px-3 py-2.5 rounded-3 ${isActive ? 'active' : ''}`}
            title="Dashboard"
          >
            <FiGrid size={18} />
            {!collapsed && <span>Dashboard</span>}
          </NavLink>
        </div>

        {/* USER Group */}
        <div className="menu-group mb-3">
          {collapsed ? (
            <div className="collapsed-group-icon text-center my-1 py-1" title="User Menu">
              <span style={{ fontSize: '0.65rem', fontWeight: 'bold' }}>USR</span>
            </div>
          ) : (
            <button 
              onClick={() => setUserMenuOpen(!userMenuOpen)} 
              className="menu-group-header d-flex align-items-center justify-content-between w-100 text-uppercase px-3 py-2 mb-1 border-0 bg-transparent text-start font-outfit"
            >
              <span>USER {userMenuOpen ? '▼' : '▶'}</span>
            </button>
          )}
          
          {(userMenuOpen || collapsed) && (
            <div className="menu-group-items animate-slide-down">
              <NavLink 
                to="/upload" 
                className={({ isActive }) => `menu-item d-flex align-items-center gap-3 px-3 py-2.5 rounded-3 ${isActive ? 'active' : ''}`}
                title="Upload Document"
              >
                <FiUpload size={18} />
                {!collapsed && <span>Upload Document</span>}
              </NavLink>
              <NavLink 
                to="/history" 
                className={({ isActive }) => `menu-item d-flex align-items-center gap-3 px-3 py-2.5 rounded-3 ${isActive ? 'active' : ''}`}
                title="Verification History"
              >
                <FiFileText size={18} />
                {!collapsed && <span>Verification History</span>}
              </NavLink>
            </div>
          )}
        </div>

        {/* ADMIN Group (Only visible if role is admin) */}
        {isAdmin && (
          <div className="menu-group mb-3">
            {collapsed ? (
              <div className="collapsed-group-icon text-center my-1 py-1" title="Admin Menu">
                <span style={{ fontSize: '0.65rem', fontWeight: 'bold' }}>ADM</span>
              </div>
            ) : (
              <button 
                onClick={() => setAdminMenuOpen(!adminMenuOpen)} 
                className="menu-group-header d-flex align-items-center justify-content-between w-100 text-uppercase px-3 py-2 mb-1 border-0 bg-transparent text-start font-outfit"
              >
                <span>ADMIN {adminMenuOpen ? '▼' : '▶'}</span>
              </button>
            )}
            
            {(adminMenuOpen || collapsed) && (
              <div className="menu-group-items animate-slide-down">
                <NavLink 
                  to="/admin-dashboard" 
                  className={({ isActive }) => `menu-item d-flex align-items-center gap-3 px-3 py-2.5 rounded-3 ${isActive ? 'active' : ''}`}
                  title="Admin Dashboard"
                >
                  <FiActivity size={18} />
                  {!collapsed && <span>Admin Dashboard</span>}
                </NavLink>
                <NavLink 
                  to="/user-verification" 
                  className={({ isActive }) => `menu-item d-flex align-items-center gap-3 px-3 py-2.5 rounded-3 ${isActive ? 'active' : ''}`}
                  title="User Verification"
                >
                  <FiCheckSquare size={18} />
                  {!collapsed && <span>User Verification</span>}
                </NavLink>
              </div>
            )}
          </div>
        )}

        {/* ACCOUNT Group */}
        <div className="menu-group">
          {!collapsed && <p className="menu-label text-uppercase px-3 py-1 mb-1 font-outfit">Workspace</p>}
          <NavLink 
            to="/profile" 
            className={({ isActive }) => `menu-item d-flex align-items-center gap-3 px-3 py-2.5 rounded-3 ${isActive ? 'active' : ''}`}
            title="Profile"
          >
            <FiUser size={18} />
            {!collapsed && <span>Profile</span>}
          </NavLink>
          <button 
            onClick={onLogout} 
            className="menu-item d-flex align-items-center gap-3 px-3 py-2.5 rounded-3 w-100 border-0 bg-transparent text-start"
            title="Logout"
          >
            <FiLogOut size={18} className="text-danger" />
            {!collapsed && <span className="text-danger-hover">Logout</span>}
          </button>
        </div>

      </div>
    </aside>
  );
}

export default Sidebar;
