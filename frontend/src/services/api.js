import axios from 'axios';

// 1. Define the base URL of our FastAPI backend
const API_BASE_URL = 'http://localhost:8000';

// 2. Create an Axios instance
const apiClient = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    'Content-Type': 'application/json',
  },
});

// 3. Add request interceptor to include token in headers
apiClient.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem('access_token');
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => {
    return Promise.reject(error);
  }
);

// 4. Define and export API service methods
const apiService = {
  // ==================== AUTH METHODS ====================
  
  /**
   * Register a new user with phone number and password.
   * @param {Object} userData - { phone_number, password }
   */
  register: async (userData) => {
    const response = await apiClient.post('/api/auth/register', userData);
    return response.data;
  },

  /**
   * Login with phone number and password.
   * @param {Object} userData - { phone_number, password }
   */
  login: async (userData) => {
    const response = await apiClient.post('/api/auth/login', userData);
    return response.data;
  },

  /**
   * Get current user information.
   */
  getCurrentUser: async () => {
    const token = localStorage.getItem('access_token');
    const response = await apiClient.get('/api/auth/me', {
      params: { token }
    });
    return response.data;
  },

  /**
   * Update the current user's profile information.
   */
  updateCurrentUser: async (profileData) => {
    const token = localStorage.getItem('access_token');
    const response = await apiClient.put('/api/auth/me', profileData, {
      params: { token }
    });
    return response.data;
  },

  /**
   * Upload user profile image.
   */
  uploadProfileImage: async (file) => {
    const token = localStorage.getItem('access_token');
    const formData = new FormData();
    formData.append('file', file);
    const response = await apiClient.post('/api/auth/me/profile-image', formData, {
      params: { token },
      headers: {
        'Content-Type': 'multipart/form-data',
      },
    });
    return response.data;
  },

  /**
   * Delete user profile image.
   */
  deleteProfileImage: async () => {
    const token = localStorage.getItem('access_token');
    const response = await apiClient.delete('/api/auth/me/profile-image', {
      params: { token },
    });
    return response.data;
  },

  /**
   * Logout the user (client-side only).
   */
  logout: () => {
    localStorage.removeItem('access_token');
    localStorage.removeItem('user_id');
  },

  // ==================== RECORD METHODS ====================

  /**
   * Uploads a document image to the backend for OCR processing.
   * @param {File} file - The image file to upload
   */
  uploadOnlyDocument: async (file, latitude = null, longitude = null) => {
    const formData = new FormData();
    formData.append('file', file);
    if (latitude !== null) {
      formData.append('latitude', latitude);
    }
    if (longitude !== null) {
      formData.append('longitude', longitude);
    }
    const response = await apiClient.post('/api/records/upload-only', formData, {
      headers: {
        'Content-Type': 'multipart/form-data'
      }
    });
    return response.data;
  },

  uploadDocument: async (file, latitude = null, longitude = null, selfie = null) => {
    const formData = new FormData();
    formData.append('file', file);
    if (latitude !== null) {
      formData.append('latitude', latitude);
    }
    if (longitude !== null) {
      formData.append('longitude', longitude);
    }
    if (selfie !== null) {
      formData.append('selfie', selfie);
    }

    const response = await apiClient.post('/api/records/upload', formData, {
      headers: {
        'Content-Type': 'multipart/form-data', // Required for file uploads
      },
    });
    return response.data;
  },

  /**
   * Saves the verified and edited document record to SQLite.
   * @param {Object} recordData - The validated OCR fields and image path
   */
  saveRecord: async (recordData) => {
    const response = await apiClient.post('/api/records/', recordData);
    return response.data;
  },

  /**
   * Fetches all saved records from the database.
   */
  getAllRecords: async () => {
    const response = await apiClient.get('/api/records/');
    return response.data;
  },

  updateRecordDetails: async (recordId, recordData) => {
    const response = await apiClient.put(`/api/records/${recordId}`, recordData);
    return response.data;
  },

  updateRecordStatus: async (recordId, status, remarks = null) => {
    const response = await apiClient.put(`/api/records/${recordId}/status`, { status, remarks });
    return response.data;
  },

  /**
   * Fetches summary statistics.
   */
  getStatsSummary: async () => {
    const response = await apiClient.get('/api/records/stats/summary');
    return response.data;
  },

  /**
   * Helper to resolve full image URLs from the backend.
   * Since images are served static under /uploads, we join the backend base URL.
   */
  getImageUrl: (imagePath) => {
    if (!imagePath) return '';
    return `${API_BASE_URL}/${imagePath}`;
  }
};

export default apiService;
