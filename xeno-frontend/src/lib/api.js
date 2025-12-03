import axios from 'axios';

// Change this to your deployed backend URL
const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:4000';

const api = axios.create({
  baseURL: API_URL,
  headers: {
    'Content-Type': 'application/json',
  },
});

// Add token to requests
api.interceptors.request.use((config) => {
  const token = localStorage.getItem('token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

// Handle 401 errors
api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401) {
      localStorage.removeItem('token');
      localStorage.removeItem('user');
      window.location.href = '/login';
    }
    return Promise.reject(error);
  }
);

// Auth APIs
export const authApi = {
  register: (data) => api.post('/api/auth/register', data),
  login: (data) => api.post('/api/auth/login', data),
  getMe: () => api.get('/api/auth/me'),
};

// Store APIs
export const storeApi = {
  getStores: () => api.get('/api/stores'),
  createStore: (data) => api.post('/api/stores', data),
  syncStore: (storeId) => api.post(`/api/sync/${storeId}`),
  seedDemo: () => api.post('/api/seed-demo'),
};

// Stats APIs
export const statsApi = {
  getOverview: (storeId, params) => 
    api.get(`/api/stats/${storeId}/overview`, { params }),
  getRevenueTrend: (storeId, params) => 
    api.get(`/api/stats/${storeId}/revenue-trend`, { params }),
  getTopCustomers: (storeId, params) => 
    api.get(`/api/stats/${storeId}/top-customers`, { params }),
  getTopProducts: (storeId, params) => 
    api.get(`/api/stats/${storeId}/top-products`, { params }),
  getOrders: (storeId, params) => 
    api.get(`/api/stats/${storeId}/orders`, { params }),
  getOrderStatus: (storeId) => 
    api.get(`/api/stats/${storeId}/order-status`),
  getEvents: (storeId, params) => 
    api.get(`/api/stats/${storeId}/events`, { params }),
  getComparison: (storeId) => 
    api.get(`/api/stats/${storeId}/comparison`),
};

export default api;
