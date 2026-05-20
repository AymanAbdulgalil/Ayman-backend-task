// src/context/AuthContext.jsx
import { createContext, useContext, useState, useEffect } from "react";
import { auth, setAccessToken, clearAccessToken, tryRefresh } from "../api/client";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser]       = useState(null);
  const [ready, setReady]     = useState(false); // true once initial refresh attempt done

  // ── On mount: try to restore session from the HttpOnly cookie ────────
  useEffect(() => {
    tryRefresh()
      .then(async (ok) => {
        if (ok) {
          try {
            const me = await auth.me();
            setUser(me);
          } catch { clearAccessToken(); }
        }
      })
      .finally(() => setReady(true));
  }, []);

  // ── Listen for forced logout events (from client.js 401 handler) ─────
  useEffect(() => {
    const handler = () => { setUser(null); clearAccessToken(); };
    window.addEventListener("auth:logout", handler);
    return () => window.removeEventListener("auth:logout", handler);
  }, []);

  async function login(credentials) {
    const data = await auth.login(credentials);
    setAccessToken(data.access_token || data.token);
    const me = data.user || (await auth.me());
    setUser(me);
    return me;
  }

  async function signup(payload) {
    const data = await auth.signup(payload);
    setAccessToken(data.access_token || data.token);
    const me = data.user || (await auth.me());
    setUser(me);
    return me;
  }

  async function logout() {
    try { await auth.logout(); } catch { /* best effort */ }
    clearAccessToken();
    setUser(null);
  }

  // Block render until we know if there's a valid session
  if (!ready) return null; // or a fullscreen spinner

  return (
    <AuthContext.Provider value={{ user, login, signup, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);