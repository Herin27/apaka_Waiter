import axios from 'axios';

const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000/api/v1';

const api = axios.create({
  baseURL: API_BASE_URL,
  withCredentials: true,
});

api.interceptors.request.use(
  (config) => {
    const staffToken = localStorage.getItem('aw_token');
    if (staffToken && !config.headers.Authorization) {
      config.headers.Authorization = `Bearer ${staffToken}`;
    }

    const sessionToken = localStorage.getItem('aw_session_token');
    if (sessionToken && !config.headers['x-session-token']) {
      config.headers['x-session-token'] = sessionToken;
    }

    const impToken = localStorage.getItem('aw_impersonation_token');
    if (impToken && !config.headers['x-impersonation-token']) {
      config.headers['x-impersonation-token'] = impToken;
    }

    return config;
  },
  (error) => Promise.reject(error)
);

api.interceptors.response.use(
  (response) => response,
  (error) => {
    const data = error.response?.data;
    if (data?.code === 'TENANT_SUSPENDED') {
      const isCustomerRoute = window.location.pathname.startsWith('/t/');
      if (!isCustomerRoute && window.location.pathname !== '/suspended') {
        window.location.replace('/suspended');
      }
    }
    return Promise.reject(error);
  }
);

export default api;
