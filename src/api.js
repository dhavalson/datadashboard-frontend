import axios from 'axios';
import { store } from './redux/store';
import { setToken, logoutUser } from './redux/authSlice';

const API_URL =
  process.env.NODE_ENV === 'production'
    ? 'https://datadashboard-backend.onrender.com/api'
    : 'http://localhost:5000/api';

const api = axios.create({
  baseURL: API_URL,
  withCredentials: true,
});

// 1. Request Interceptor: Attach Access Token to every outgoing request
api.interceptors.request.use(
  (config) => {
    const token = store.getState().auth?.token;
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => Promise.reject(error)
);

// 2. Response Interceptor: Catch expired tokens and refresh automatically
api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const originalRequest = error.config;

    if (!originalRequest) {
      return Promise.reject(error);
    }

    const url = originalRequest.url || '';
    const isAuthEndpoint = url.includes('/auth/login') || url.includes('/auth/refresh');

    // Do not intercept or trigger refresh/reload on login or refresh requests
    if (isAuthEndpoint) {
      return Promise.reject(error);
    }

    if (
      (error.response?.status === 401 || error.response?.status === 403) &&
      !originalRequest._retry
    ) {
      originalRequest._retry = true;

      try {
        const fallbackRefreshToken =
          store.getState().auth?.refreshToken || localStorage.getItem('refreshToken');

        const res = await api.post(
          '/auth/refresh',
          fallbackRefreshToken ? { refreshToken: fallbackRefreshToken } : {},
          { withCredentials: true }
        );

        if (res.data?.success && res.data?.token) {
          const newAccessToken = res.data.token;
          store.dispatch(setToken(newAccessToken));

          originalRequest.headers.Authorization = `Bearer ${newAccessToken}`;
          return api(originalRequest);
        }
      } catch (refreshError) {
        console.error('Refresh token expired or invalid. Clearing session.', refreshError);
        store.dispatch(logoutUser());
        localStorage.removeItem('refreshToken');

        // Only redirect if not already on /login, without forcing a reload loop
        if (window.location.pathname !== '/login') {
          window.location.replace('/login');
        }

        return Promise.reject(refreshError);
      }
    }

    return Promise.reject(error);
  }
);

export default api;