import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { apiFetch, setDevTokens, clearDevTokens } from "../utils/api";

const DeveloperAuthContext = createContext(null);

export function DeveloperAuthProvider({ children }) {
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [developer, setDeveloper]             = useState(null);
  const [loading, setLoading]                 = useState(true);

  // On mount: apiFetch auto-reads the dev token from sessionStorage (if
  // present) and sends it as Bearer. /auth/me succeeds → still authenticated.
  useEffect(() => {
    let alive = true;
    apiFetch("/api/auth/me")
      .then((d) => {
        if (!alive) return;
        if (d?.user?.role === "developer") {
          setDeveloper({ email: d.user.email, name: d.user.name });
          setIsAuthenticated(true);
        }
      })
      .catch(() => {})
      .finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, []);

  const login = useCallback(async (email, password) => {
    const data = await apiFetch("/api/auth/login", {
      method: "POST",
      body: JSON.stringify({ email, password }),
    });

    if (data.user?.role !== "developer") {
      throw new Error("Not a developer account");
    }
    if (!data.access_token) {
      throw new Error(
        "Server did not return a developer token. Make sure the backend " +
        "returns access_token for developers."
      );
    }

    setDevTokens(data.access_token, data.refresh_token);
    setDeveloper({ email: data.user.email, name: data.user.name });
    setIsAuthenticated(true);
    return data.user;
  }, []);

  const logout = useCallback(async () => {
    try {
      // Sends Bearer header → backend blocklists the jti.
      // Response won't unset cookies (dev doesn't own any).
      await apiFetch("/api/auth/logout", { method: "POST" });
    } catch { /* ignore — token might already be expired */ }
    clearDevTokens();
    setIsAuthenticated(false);
    setDeveloper(null);
  }, []);

  return (
    <DeveloperAuthContext.Provider
      value={{ isAuthenticated, developer, loading, login, logout }}
    >
      {children}
    </DeveloperAuthContext.Provider>
  );
}

export function useDeveloperAuth() {
  const ctx = useContext(DeveloperAuthContext);
  if (!ctx) throw new Error("useDeveloperAuth must be used within DeveloperAuthProvider");
  return ctx;
}