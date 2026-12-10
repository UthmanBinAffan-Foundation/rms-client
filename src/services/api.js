import axios from "axios";
import { sessionState } from "../utils/sessionState.js";
import { markNetwork } from "../offline/index.js";

export const API_URL = import.meta.env.VITE_API_URL || "http://localhost:5000/api";

const api = axios.create({ baseURL: API_URL });

// --- Request: JWT + aktibong branch (ADMIN). Ang CASHIER ay laging sariling branch
// (ini-ignore ng server ang header para sa kanya).
api.interceptors.request.use((config) => {
  const token = localStorage.getItem("token");
  if (token) config.headers.Authorization = `Bearer ${token}`;
  const branch = localStorage.getItem("activeBranch");
  if (branch && !config.headers["X-Branch"]) config.headers["X-Branch"] = branch;
  return config;
});

// --- Response: 401 → re-login banner; 402 → Billing; 403 TENANT_SUSPENDED → lock
api.interceptors.response.use(
  (res) => { markNetwork(true); return res; },
  (err) => {
    // Walang sagot (hindi cancel) → offline
    if (!err.response && err.code !== "ERR_CANCELED") markNetwork(false);
    else if (err.response) markNetwork(true);
    const status = err.response?.status;
    const code = err.response?.data?.code;
    if (status === 401 && localStorage.getItem("token")) sessionState.expired = true;
    if (status === 402 && code === "BILLING_LOCKED" && localStorage.getItem("token")) sessionState.billingLocked = true;
    if (status === 403 && code === "TENANT_SUSPENDED" && localStorage.getItem("token")) {
      sessionState.suspended = true;
      sessionState.message = err.response.data.message;
    }
    return Promise.reject(err);
  }
);

export const errMsg = (e, fallback = "May error. Subukan ulit.") =>
  e?.response?.data?.message || (e?.response ? fallback : "Hindi maabot ang server. I-check ang internet.");

export default api;
