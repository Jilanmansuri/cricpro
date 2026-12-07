import axios from 'axios';
import * as SecureStore from 'expo-secure-store';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';

import Constants from 'expo-constants';

// Live Cloud Production URL (Jab koi bhi user APK download karega to app is live URL se connect hogi):
export const LIVE_PRODUCTION_BACKEND_URL = 'https://cricpro-t7la.onrender.com/api';

/**
 * Dynamic Backend URL Resolution:
 * 1. EXPO_PUBLIC_API_URL: If defined in frontend/.env, use it directly.
 * 2. Production Mode (!__DEV__): When anyone downloads the release APK / app from store,
 *    it automatically connects to LIVE_PRODUCTION_BACKEND_URL.
 * 3. Development Mode (__DEV__):
 *    Extracts PC Wi-Fi IP dynamically from Constants.expoConfig?.hostUri
 *    (e.g., "192.168.1.78:8081" -> "http://192.168.1.78:5000/api")
 * 4. Fallback to current local development IP: "http://192.168.1.78:5000/api"
 */
const resolveApiBaseUrl = (): string => {
  // 1. Explicit EXPO_PUBLIC_API_URL (from frontend/.env) takes absolute highest priority:
  if (process.env.EXPO_PUBLIC_API_URL && process.env.EXPO_PUBLIC_API_URL.trim() !== '') {
    return process.env.EXPO_PUBLIC_API_URL.trim();
  }

  // 2. Production release build (for APK release / deployed web)
  if (!__DEV__) {
    return LIVE_PRODUCTION_BACKEND_URL;
  }

  // 3. Web browser dev mode:
  if (Platform.OS === 'web') {
    return LIVE_PRODUCTION_BACKEND_URL;
  }

  // 4. Mobile development (Expo Go / Android / iOS):
  const hostUri = Constants.expoConfig?.hostUri || 
    (Constants as any).manifest?.debuggerHost || 
    (Constants as any).manifest2?.extra?.expoGo?.debuggerHost;
  
  if (hostUri) {
    const ip = hostUri.split(':')[0];
    if (ip && ip !== 'localhost' && ip !== '127.0.0.1') {
      return `http://${ip}:5000/api`;
    }
  }

  // 5. Default fallback to Live Render Backend
  return LIVE_PRODUCTION_BACKEND_URL;
};

export const API_BASE_URL = resolveApiBaseUrl();
console.log(`[CricPro API] Connecting to backend at: ${API_BASE_URL}`);

/**
 * Proactive pre-warming ping for Render Cloud Backend.
 * Wakes up sleeping Render free tier container immediately in the background.
 */
export const prewarmBackend = async (): Promise<void> => {
  try {
    const rootUrl = API_BASE_URL.replace(/\/api\/?$/, '');
    const pingUrl = `${rootUrl}/health`;

    if (Platform.OS === 'web') {
      fetch(pingUrl, { method: 'GET', mode: 'no-cors' }).catch(() => {});
    } else {
      fetch(pingUrl, { method: 'GET' }).catch(() => {});
    }
  } catch (err) {
    // Non-blocking background keep-alive ping
  }
};
let inMemoryAccessToken: string | null = null;
let onUnauthorizedHandler: (() => Promise<void> | void) | null = null;

export const setUnauthorizedHandler = (handler: (() => Promise<void> | void) | null): void => {
  onUnauthorizedHandler = handler;
};

export const getToken = async (): Promise<string | null> => {
  if (inMemoryAccessToken) return inMemoryAccessToken;
  try {
    if (Platform.OS === 'web') {
      inMemoryAccessToken = localStorage.getItem('accessToken');
      return inMemoryAccessToken;
    }
    inMemoryAccessToken = await SecureStore.getItemAsync('accessToken');
    return inMemoryAccessToken;
  } catch (err) {
    console.error('Failed to get access token:', err);
    return null;
  }
};

export const setToken = async (token: string): Promise<void> => {
  inMemoryAccessToken = token;
  try {
    if (Platform.OS === 'web') {
      localStorage.setItem('accessToken', token);
    } else {
      await SecureStore.setItemAsync('accessToken', token);
    }
  } catch (err) {
    console.error('Failed to save access token:', err);
  }
};

export const removeToken = async (): Promise<void> => {
  inMemoryAccessToken = null;
  try {
    if (Platform.OS === 'web') {
      localStorage.removeItem('accessToken');
    } else {
      await SecureStore.deleteItemAsync('accessToken');
    }
  } catch (err) {
    console.error('Failed to clear access token:', err);
  }
};

export const getRefreshToken = async (): Promise<string | null> => {
  try {
    if (Platform.OS === 'web') {
      return localStorage.getItem('refreshToken');
    }
    return await SecureStore.getItemAsync('refreshToken');
  } catch (err) {
    console.error('Failed to get refresh token:', err);
    return null;
  }
};

export const setRefreshToken = async (token: string): Promise<void> => {
  try {
    if (Platform.OS === 'web') {
      localStorage.setItem('refreshToken', token);
    } else {
      await SecureStore.setItemAsync('refreshToken', token);
    }
  } catch (err) {
    console.error('Failed to save refresh token:', err);
  }
};

export const removeRefreshToken = async (): Promise<void> => {
  try {
    if (Platform.OS === 'web') {
      localStorage.removeItem('refreshToken');
    } else {
      await SecureStore.deleteItemAsync('refreshToken');
    }
  } catch (err) {
    console.error('Failed to clear refresh token:', err);
  }
};

export const setStoredUser = async (user: any): Promise<void> => {
  try {
    const val = JSON.stringify(user);
    if (Platform.OS === 'web') {
      localStorage.setItem('userProfile', val);
    } else {
      await AsyncStorage.setItem('userProfile', val);
    }
  } catch (err) {
    console.error('Failed to save user profile:', err);
  }
};

export const getStoredUser = async (): Promise<any | null> => {
  try {
    const val = Platform.OS === 'web' ? localStorage.getItem('userProfile') : await AsyncStorage.getItem('userProfile');
    return val ? JSON.parse(val) : null;
  } catch (err) {
    return null;
  }
};

export const removeStoredUser = async (): Promise<void> => {
  try {
    if (Platform.OS === 'web') {
      localStorage.removeItem('userProfile');
    } else {
      await AsyncStorage.removeItem('userProfile');
    }
  } catch (err) {}
};

const api = axios.create({
  baseURL: API_BASE_URL,
  timeout: 120000, // 2 minutes to prevent premature timeouts during heavy stats recalculations
  headers: {
    'Content-Type': 'application/json',
  },
});

// Request interceptor to attach JWT token
api.interceptors.request.use(
  async (config) => {
    const token = await getToken();
    if (token && config.headers) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => {
    return Promise.reject(error);
  }
);

// Response interceptor to handle token refresh automatically
let isRefreshing = false;
let failedQueue: any[] = [];

const processQueue = (error: any, token: string | null = null) => {
  failedQueue.forEach((prom) => {
    if (error) {
      prom.reject(error);
    } else {
      prom.resolve(token);
    }
  });
  failedQueue = [];
};

api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const originalRequest = error.config;
    if (!originalRequest) {
      return Promise.reject(error);
    }

    const reqUrl = String(originalRequest.url || '');
    const isAuthRoute = [
      '/auth/login',
      '/auth/register',
      '/auth/refresh',
      '/auth/logout',
      '/auth/send-otp',
      '/auth/verify-otp',
      '/auth/reset-password',
      '/auth/forgot-password',
    ].some((route) => reqUrl.includes(route));

    // Check if error status is 401, request hasn't been retried, and it's not an auth route
    if (error.response?.status === 401 && !originalRequest._retry && !isAuthRoute) {
      if (isRefreshing) {
        return new Promise((resolve, reject) => {
          failedQueue.push({ resolve, reject });
        })
          .then((token) => {
            originalRequest.headers.Authorization = `Bearer ${token}`;
            return api(originalRequest);
          })
          .catch((err) => {
            return Promise.reject(err);
          });
      }

      originalRequest._retry = true;
      isRefreshing = true;

      try {
        const refreshTkn = await getRefreshToken();
        if (!refreshTkn) {
          const noTokenErr: any = new Error('No refresh token available');
          noTokenErr.isAuthExpired = true;
          throw noTokenErr;
        }

        // Call refresh endpoint directly with a bounded timeout so queues never deadlock
        const refreshResponse = await axios.post(
          `${API_BASE_URL}/auth/refresh`,
          { token: refreshTkn },
          { timeout: 15000 }
        );

        if (refreshResponse.data?.success && refreshResponse.data?.data?.accessToken) {
          const { accessToken: newAccess, refreshToken: newRefresh } = refreshResponse.data.data;

          await setToken(newAccess);
          if (newRefresh) {
            await setRefreshToken(newRefresh);
          }

          processQueue(null, newAccess);
          originalRequest.headers.Authorization = `Bearer ${newAccess}`;
          return api(originalRequest);
        } else {
          const invalidErr: any = new Error('Refresh token invalid');
          invalidErr.isAuthExpired = true;
          throw invalidErr;
        }
      } catch (refreshErr: any) {
        processQueue(refreshErr, null);
        const status = refreshErr?.response?.status;
        // Only wipe credentials & log out when session is actually invalid/rejected (401/403 or missing token),
        // NOT on transient network drops or 502/503/504 cloud cold starts.
        if (refreshErr?.isAuthExpired || status === 401 || status === 403) {
          await removeToken();
          await removeRefreshToken();
          await removeStoredUser();
          if (onUnauthorizedHandler) {
            await Promise.resolve(onUnauthorizedHandler()).catch(() => {});
          }
        }
        return Promise.reject(refreshErr);
      } finally {
        isRefreshing = false;
      }
    }

    // Smart Auto-Retry ONLY on idempotent requests (GET/HEAD/OPTIONS or explicit _retryable)
    // to prevent duplicate POST/PUT/PATCH/DELETE side effects.
    const method = String(originalRequest.method || 'get').toLowerCase();
    const isIdempotent = method === 'get' || method === 'head' || method === 'options' || Boolean(originalRequest._retryable);

    const isColdStartOrTransient =
      !error.response ||
      error.code === 'ERR_NETWORK' ||
      error.code === 'ECONNABORTED' ||
      [429, 502, 503, 504].includes(error.response?.status);

    const retryCount = originalRequest._retryCount || 0;
    const MAX_RETRIES = 3;

    if (isIdempotent && isColdStartOrTransient && retryCount < MAX_RETRIES) {
      originalRequest._retryCount = retryCount + 1;
      const delay = Math.min(1500 * Math.pow(1.5, retryCount), 5000);
      console.warn(`[CricPro API] Retrying ${method.toUpperCase()} ${reqUrl} (${retryCount + 1}/${MAX_RETRIES}) in ${Math.round(delay)}ms...`);

      await new Promise((res) => setTimeout(res, delay));
      return api(originalRequest);
    }

    return Promise.reject(error);
  }
);

export default api;
