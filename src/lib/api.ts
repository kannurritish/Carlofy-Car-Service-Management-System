import axios from 'axios';

const API_BASE_URL = import.meta.env.VITE_API_URL || 
  (window.location.hostname === 'localhost' || window.location.hostname.startsWith('192.168')
    ? `http://${window.location.hostname}:8080/api`
    : 'https://carlofy-car-service-management-system-1.onrender.com/api');

export const api = axios.create({
  baseURL: API_BASE_URL,
  timeout: 30000,
  headers: {
    'Content-Type': 'application/json',
  },
});

// Add a request interceptor to add the JWT token to headers
api.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem('token');
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => {
    return Promise.reject(error);
  }
);

// Add a response interceptor to handle token expiration
api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401 && !error.config?.url?.includes('/auth/login')) {
      localStorage.removeItem('token');
      localStorage.removeItem('user');
      const base = import.meta.env.BASE_URL || '/';
      if (!window.location.pathname.endsWith('/login') && !window.location.pathname.endsWith('/staff/login')) {
        window.location.href = `${base}login`;
      }
    }
    return Promise.reject(error);
  }
);
