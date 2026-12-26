import axios from "axios";
import { BASE_URL } from "./baseURL";

// Tracks token-expired modal callback & silent refresh state
let isTokenExpiredModalVisible = false;
let tokenExpiredModalCallback = null;
let isRefreshing = false;
let pendingRequests = [];

const processPendingQueue = (error, newToken = null) => {
  pendingRequests.forEach(({ resolve, reject }) => {
    if (error) {
      reject(error);
    } else {
      resolve(newToken);
    }
  });
  pendingRequests = [];
};

export const setTokenExpiredModalCallback = (callback) => {
  tokenExpiredModalCallback = callback;
};

export const showTokenExpiredModal = () => {
  if (!isTokenExpiredModalVisible && tokenExpiredModalCallback) {
    isTokenExpiredModalVisible = true;
    tokenExpiredModalCallback(true);
  }
};

export const hideTokenExpiredModal = () => {
  isTokenExpiredModalVisible = false;
  if (tokenExpiredModalCallback) {
    tokenExpiredModalCallback(false);
  }
};

export const refreshAccessToken = async () => {
  const userStr = localStorage.getItem("user");
  const user = userStr ? JSON.parse(userStr) : null;
  const refreshToken = user?.refreshToken;

  if (!refreshToken) {
    throw new Error("No refresh token found");
  }

  const response = await axios.post(`${BASE_URL}/api/v1/users/refresh-token`, {
    refreshToken,
  });

  if (response.data?.status === "success" && response.data?.accessToken) {
    const updatedUser = {
      ...user,
      token: response.data.accessToken,
      refreshToken: response.data.refreshToken || refreshToken,
    };
    localStorage.setItem("user", JSON.stringify(updatedUser));
    hideTokenExpiredModal();
    return response.data.accessToken;
  }

  throw new Error(response.data?.message || "Failed to refresh token");
};

let axiosInterceptorSetup = false;

export const setupAxiosInterceptor = () => {
  if (axiosInterceptorSetup) return;
  axiosInterceptorSetup = true;

  axios.interceptors.response.use(
    (response) => {
      if (response.status >= 200 && response.status < 300) {
        isTokenExpiredModalVisible = false;
      }
      return response;
    },
    async (error) => {
      const originalRequest = error.config;

      if (
        !originalRequest ||
        error.response?.status !== 401 ||
        originalRequest._retry
      ) {
        return Promise.reject(error);
      }

      const url = originalRequest.url || "";
      const isAuthOrAdminEndpoint =
        url.includes("/refresh-token") ||
        url.includes("/login") ||
        url.includes("/register") ||
        url.includes("/verify-email") ||
        url.includes("/api/v1/admin/");

      if (isAuthOrAdminEndpoint) {
        return Promise.reject(error);
      }

      const userStr = localStorage.getItem("user");
      const user = userStr ? JSON.parse(userStr) : null;

      if (!user?.refreshToken) {
        return Promise.reject(error);
      }

      // Queue concurrent 401 requests while a single refresh is in flight
      if (isRefreshing) {
        return new Promise((resolve, reject) => {
          pendingRequests.push({ resolve, reject });
        })
          .then((newToken) => {
            originalRequest.headers = originalRequest.headers || {};
            originalRequest.headers.Authorization = `Bearer ${newToken}`;
            return axios(originalRequest);
          })
          .catch((queueErr) => Promise.reject(queueErr));
      }

      originalRequest._retry = true;
      isRefreshing = true;

      try {
        const newToken = await refreshAccessToken();
        processPendingQueue(null, newToken);

        originalRequest.headers = originalRequest.headers || {};
        originalRequest.headers.Authorization = `Bearer ${newToken}`;
        return axios(originalRequest);
      } catch (refreshError) {
        processPendingQueue(refreshError, null);
        showTokenExpiredModal();

        const customError = new Error("Token expired or invalid");
        customError.suppressError = true;
        return Promise.reject(customError);
      } finally {
        isRefreshing = false;
      }
    }
  );
};
