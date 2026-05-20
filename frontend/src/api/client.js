const BASE_URL = import.meta.env.VITE_API_URL ?? "";
const API = `${BASE_URL}/api/v1`;

// ── In-memory token store ─────────────────────────────────────────────
// Never written to localStorage/sessionStorage. Wiped on tab close.
let _accessToken = null;

export function setAccessToken(t) { _accessToken = t; }
export function getAccessToken()  { return _accessToken; }
export function clearAccessToken(){ _accessToken = null; }

// ── Core fetch wrapper ────────────────────────────────────────────────
async function request(path, options = {}, retry = true) {
  const headers = {
    "Content-Type": "application/json",
    ...(_accessToken ? { Authorization: `Bearer ${_accessToken}` } : {}),
    ...options.headers,
  };

  const res = await fetch(`${API}${path}`, {
    ...options,
    headers,
    credentials: "include",   // ← sends the HttpOnly refresh cookie
  });

  // Token expired → attempt silent refresh, then replay
  if (res.status === 401 && retry) {
    const refreshed = await tryRefresh();
    if (refreshed) return request(path, options, false); // replay once
    // Refresh also failed — force logout
    clearAccessToken();
    window.dispatchEvent(new Event("auth:logout"));
    return;
  }

  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw { status: res.status, message: data.message || data.detail || "Request failed", data };
  return data;
}

// ── Silent refresh ────────────────────────────────────────────────────
export async function tryRefresh() {
  try {
    const res = await fetch(`${API}/auth/refresh`, {
      method: "POST",
      credentials: "include",  // ← sends the HttpOnly cookie
    });
    if (!res.ok) return false;
    const data = await res.json();
    setAccessToken(data.access_token || data.token);
    return true;
  } catch {
    return false;
  }
}

// ── Auth ──────────────────────────────────────────────────────────────
export const auth = {
  login:   (c) => request("/auth/login",    { method: "POST", body: JSON.stringify(c) }),
  signup:  (p) => request("/auth/register", { method: "POST", body: JSON.stringify(p) }), // ← /register not /signup
  me:      ()  => request("/auth/me"),
  logout:  ()  => request("/auth/logout",   { method: "POST" }),
};

// ── Transactions (user) ───────────────────────────────────────────────
export const transactions = {
  list:   (params = {}) => request(`/transactions?${new URLSearchParams(params)}`),
  get:    (id)          => request(`/transactions/${id}`),
  create: (payload)     => request("/transactions",    { method: "POST",   body: JSON.stringify(payload) }),
  delete: (id)          => request(`/transactions/${id}`, { method: "DELETE" }),
};

// ── Admin ─────────────────────────────────────────────────────────────
export const admin = {
  listUsers:          (p = {}) => request(`/admin/users?${new URLSearchParams(p)}`),
  getUser:            (id)     => request(`/admin/users/${id}`),
  updateUser:         (id, b)  => request(`/admin/users/${id}`,        { method: "PATCH",  body: JSON.stringify(b) }),
  deleteUser:         (id)     => request(`/admin/users/${id}`,        { method: "DELETE" }),
  banUser:            (id)     => request(`/admin/users/${id}/ban`,    { method: "POST" }),
  unbanUser:          (id)     => request(`/admin/users/${id}/unban`,  { method: "POST" }),

  listTransactions:   (p = {}) => request(`/admin/transactions?${new URLSearchParams(p)}`),
  getTransaction:     (id)     => request(`/admin/transactions/${id}`),
  updateTransaction:  (id, b)  => request(`/admin/transactions/${id}`, { method: "PATCH",  body: JSON.stringify(b) }),
  deleteTransaction:  (id)     => request(`/admin/transactions/${id}`, { method: "DELETE" }),
  flagTransaction:    (id)     => request(`/admin/transactions/${id}/flag`,    { method: "POST" }),
  approveTransaction: (id)     => request(`/admin/transactions/${id}/approve`, { method: "POST" }),
};