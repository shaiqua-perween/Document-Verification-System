import React, { useState, useEffect } from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import { 
  FiBell, 
  FiSearch, 
  FiSun, 
  FiMoon, 
  FiUser, 
  FiCheckCircle,
  FiMenu
} from 'react-icons/fi';
import 'bootstrap/dist/css/bootstrap.min.css';
import './App.css';

// Import services and components
import apiService from './services/api';
import Sidebar from './components/Sidebar';
import LoginPage from './components/LoginPage';
import RecordDetailsModal from './components/RecordDetailsModal';
import ChatbotWidget from './components/ChatbotWidget';

// Import Pages
import Dashboard from './pages/Dashboard';
import UploadPage from './pages/UploadPage';
import VerificationHistory from './pages/VerificationHistory';
import AdminDashboard from './pages/AdminDashboard';
import UserVerification from './pages/UserVerification';
import Profile from './pages/Profile';

// Route guarding component
const ProtectedRoute = ({ isAuthenticated, currentUser, roleRequired, children }) => {
  if (!isAuthenticated) {
    return <Navigate to="/login" replace />;
  }
  if (roleRequired && currentUser?.role !== roleRequired) {
    return <Navigate to="/dashboard" replace />;
  }
  return children;
};

function App() {
  // Authentication states
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [currentUser, setCurrentUser] = useState(null);
  const [authLoading, setAuthLoading] = useState(true);

  // App settings & utility states
  const [darkMode, setDarkMode] = useState(false);
  const [systemTime, setSystemTime] = useState('');
  const [selectedRecord, setSelectedRecord] = useState(null);
  const [isDetailsOpen, setIsDetailsOpen] = useState(false);
  const [isEditMode, setIsEditMode] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(window.innerWidth < 992);

  // 1. Check authentication and fetch profile on mount
  useEffect(() => {
    checkAuth();
    // Initialize dark mode from local storage
    const storedDarkMode = localStorage.getItem('dark_mode') === 'true';
    setDarkMode(storedDarkMode);
    if (storedDarkMode) {
      document.body.classList.add('dark-mode');
    }

    // Resize listener
    const handleResize = () => {
      setSidebarCollapsed(window.innerWidth < 992);
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  // 2. Set up dynamic system clock
  useEffect(() => {
    updateClock();
    const interval = setInterval(updateClock, 1000);
    return () => clearInterval(interval);
  }, []);

  const updateClock = () => {
    const now = new Date();
    const formatted = now.toLocaleDateString('en-IN', {
      weekday: 'short',
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: true
    });
    setSystemTime(formatted);
  };

  const refreshCurrentUser = async () => {
    const token = localStorage.getItem('access_token');
    if (!token) {
      setIsAuthenticated(false);
      setCurrentUser(null);
      setAuthLoading(false);
      return null;
    }

    try {
      const user = await apiService.getCurrentUser();
      setCurrentUser(user);
      setIsAuthenticated(true);
      return user;
    } catch (err) {
      console.error('Token verification failed:', err);
      apiService.logout();
      setIsAuthenticated(false);
      setCurrentUser(null);
      return null;
    } finally {
      setAuthLoading(false);
    }
  };

  const checkAuth = async () => {
    await refreshCurrentUser();
  };

  const handleLoginSuccess = () => {
    checkAuth();
  };

  const handleLogout = () => {
    apiService.logout();
    setIsAuthenticated(false);
    setCurrentUser(null);
  };

  // Toggle Dark Mode
  const toggleDarkMode = () => {
    const nextMode = !darkMode;
    setDarkMode(nextMode);
    localStorage.setItem('dark_mode', String(nextMode));
    if (nextMode) {
      document.body.classList.add('dark-mode');
    } else {
      document.body.classList.remove('dark-mode');
    }
  };

  const openDetailsModal = (record, editMode = false) => {
    setSelectedRecord(record);
    setIsEditMode(editMode);
    setIsDetailsOpen(true);
  };

  if (authLoading) {
    return (
      <div className="d-flex justify-content-center align-items-center min-vh-100 bg-light">
        <div className="spinner-border text-primary" role="status">
          <span className="visually-hidden">Loading Session...</span>
        </div>
      </div>
    );
  }

  // If user is not logged in, render Login screen
  if (!isAuthenticated) {
    return <LoginPage onLoginSuccess={handleLoginSuccess} />;
  }

  const fullName = [currentUser?.first_name, currentUser?.last_name].filter(Boolean).join(' ').trim();
  const displayName = fullName || currentUser?.phone_number || currentUser?.email || 'User';
  const modeLabel = currentUser?.role === 'admin' ? 'Admin Mode' : 'User Mode';

  return (
    <Router>
      <div className={`app-container ${sidebarCollapsed ? 'sidebar-collapsed' : ''}`}>
        
        {/* Mobile Sidebar Close Overlay */}
        {!sidebarCollapsed && (
          <div 
            className="mobile-overlay d-lg-none" 
            onClick={() => setSidebarCollapsed(true)}
            style={{
              position: 'fixed',
              top: 0,
              left: 0,
              right: 0,
              bottom: 0,
              backgroundColor: 'rgba(0, 0, 0, 0.4)',
              zIndex: 1025
            }}
          />
        )}

        {/* Collapsible/Fixed Left Sidebar */}
        <Sidebar role={currentUser?.role} onLogout={handleLogout} collapsed={sidebarCollapsed} setCollapsed={setSidebarCollapsed} />

        {/* Main Work Area */}
        <div className="main-wrapper">
          
          {/* Branded Fixed Top Header */}
          <header className="fixed-header shadow-xs">
            {/* Left section: App Title */}
            <div className="d-flex align-items-center gap-3">
              <button 
                onClick={() => setSidebarCollapsed(!sidebarCollapsed)}
                className="btn btn-link text-dark p-1 border-0 shadow-none me-2"
                title="Toggle Sidebar"
              >
                <FiMenu size={24} />
              </button>
              <h5 className="font-outfit fw-bold text-dark mb-0 tracking-tight d-none d-sm-block">
                Smart Document Verification System
              </h5>
              <span className="badge bg-primary text-white text-uppercase font-outfit extra-small">
                v2.0
              </span>
            </div>



            {/* Right section: System telemetry, toggle, profile metadata */}
            <div className="d-flex align-items-center gap-3.5">
              
              {/* Dynamic local date-time display */}
              <div className="text-secondary extra-small d-none d-md-block font-outfit fw-semibold border-end pe-3 border-secondary border-opacity-25">
                {systemTime}
              </div>

              {/* Dark mode switch toggle button */}
              <button 
                onClick={toggleDarkMode} 
                className="btn btn-link text-secondary p-1 border-0 shadow-none"
                title={darkMode ? "Switch to Light Mode" : "Switch to Dark Mode"}
              >
                {darkMode ? <FiSun size={20} className="text-warning animate-fade-in" /> : <FiMoon size={20} className="animate-fade-in" />}
              </button>



              {/* User profile dropdown indicator */}
              <div className="d-flex align-items-center gap-2 border-start ps-3 border-secondary border-opacity-25">
                <div className="bg-primary-subtle text-primary p-2 rounded-circle d-flex align-items-center justify-content-center shadow-xs" style={{ width: '36px', height: '36px' }}>
                  <FiUser size={16} />
                </div>
                <div className="text-start d-none d-xl-block">
                  <div className="fw-bold text-dark text-xs m-0">{displayName}</div>
                  <div className="text-muted extra-small text-capitalize font-outfit m-0" style={{ fontSize: '0.65rem' }}>
                    {modeLabel}
                  </div>
                </div>
              </div>

            </div>
          </header>

          {/* Page Routing Views */}
          <main className="content-container animate-fade-in">
            <Routes>
              <Route path="/dashboard" element={<ProtectedRoute isAuthenticated={isAuthenticated} currentUser={currentUser}><Dashboard onViewDetails={openDetailsModal} /></ProtectedRoute>} />
              <Route path="/upload" element={<ProtectedRoute isAuthenticated={isAuthenticated} currentUser={currentUser}><UploadPage /></ProtectedRoute>} />
              <Route path="/history" element={<ProtectedRoute isAuthenticated={isAuthenticated} currentUser={currentUser}><VerificationHistory /></ProtectedRoute>} />
              <Route path="/admin-dashboard" element={<ProtectedRoute isAuthenticated={isAuthenticated} currentUser={currentUser} roleRequired="admin"><AdminDashboard /></ProtectedRoute>} />
              <Route path="/user-verification" element={<ProtectedRoute isAuthenticated={isAuthenticated} currentUser={currentUser} roleRequired="admin"><UserVerification onViewDetails={openDetailsModal} /></ProtectedRoute>} />
              <Route path="/profile" element={<ProtectedRoute isAuthenticated={isAuthenticated} currentUser={currentUser}><Profile currentUser={currentUser} onUserUpdated={refreshCurrentUser} /></ProtectedRoute>} />
              {/* Default router fallback redirects */}
              <Route path="*" element={<Navigate to="/dashboard" replace />} />
            </Routes>
          
            {/* Sticky Corporate Footer moved inside scrollable content so it appears when scrolled */}
            <footer className="bg-light text-white-50 text-center py-3 border-top border-secondary mt-4">
              <div className="container-fluid d-flex flex-column flex-sm-row justify-content-between align-items-center px-4">
                <span className="extra-small font-outfit text-muted">
                  © {new Date().getFullYear()} Tata Steel Utilities and Infrastructure Services Limited. All rights reserved.
                </span>
                <span className="extra-small font-outfit text-muted d-flex align-items-center gap-1">
                  <FiCheckCircle className="text-success" />
                  ISO 27001 Certified System
                </span>
              </div>
            </footer>
          </main>

        </div>
      </div>

      {/* Global details modal for record previews */}
      <RecordDetailsModal
        record={selectedRecord}
        isOpen={isDetailsOpen}
        isEditMode={isEditMode}
        onClose={() => {
          setIsDetailsOpen(false);
          setSelectedRecord(null);
          setIsEditMode(false);
        }}
      />

      {/* Floating AI Assistant Chatbot */}
      <ChatbotWidget user={currentUser} activeRecordId={selectedRecord?.id} />
    </Router>
  );
}

export default App;
