import { createContext, useContext, useState, useEffect, useCallback } from "react";

const AuthContext = createContext(null);

const API_BASE =
    (import.meta.env.VITE_API_URL || "http://127.0.0.1:4000")
    + (import.meta.env.VITE_API_URL?.endsWith("/api") ? "" : "/api");

export function AuthProvider({ children }) {
    const [token, setToken] = useState(() => localStorage.getItem("routeiq_token"));
    const [user, setUser] = useState(() => {
        const saved = localStorage.getItem("routeiq_user");
        return saved ? JSON.parse(saved) : null;
    });
    const [isLoading, setIsLoading] = useState(true);

    const logout = useCallback(() => {
        setToken(null);
        setUser(null);
        localStorage.removeItem("routeiq_token");
        localStorage.removeItem("routeiq_user");
    }, []);

    // ── Verify session on initial app mount ──────────────────────────────────
    useEffect(() => {
        let isMounted = true;

        async function initAuth() {
            const storedToken = localStorage.getItem("routeiq_token");
            if (!storedToken) {
                if (isMounted) {
                    setToken(null);
                    setUser(null);
                    setIsLoading(false);
                }
                return;
            }

            try {
                const res = await fetch(`${API_BASE}/auth/me`, {
                    headers: { Authorization: `Bearer ${storedToken}` }
                });

                if (res.ok) {
                    const data = await res.json();
                    if (isMounted) {
                        setUser(data.user);
                        setToken(storedToken);
                        localStorage.setItem("routeiq_user", JSON.stringify(data.user));
                        setIsLoading(false);
                    }
                    return;
                } else if (res.status === 401 || res.status === 403) {
                    // Token expired or invalid
                    if (isMounted) {
                        logout();
                        setIsLoading(false);
                    }
                    return;
                }
            } catch (err) {
                console.warn("Auth check network error, falling back to cached user if valid:", err);
            }

            if (isMounted) {
                setIsLoading(false);
            }
        }

        initAuth();

        return () => {
            isMounted = false;
        };
    }, [logout]);

    const login = async (email, password) => {
        const res = await fetch(`${API_BASE}/auth/login`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ email, password })
        });

        const data = await res.json();
        if (!res.ok) {
            throw new Error(data.error || "Login failed.");
        }

        setToken(data.token);
        setUser(data.user);
        localStorage.setItem("routeiq_token", data.token);
        localStorage.setItem("routeiq_user", JSON.stringify(data.user));
        return data.user;
    };

    const register = async (name, email, password, role = "dispatcher") => {
        const res = await fetch(`${API_BASE}/auth/register`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ name, email, password, role })
        });

        const data = await res.json();
        if (!res.ok) {
            throw new Error(data.error || "Registration failed.");
        }

        setToken(data.token);
        setUser(data.user);
        localStorage.setItem("routeiq_token", data.token);
        localStorage.setItem("routeiq_user", JSON.stringify(data.user));
        return data.user;
    };

    const getAuthHeaders = () => {
        const activeToken = token || localStorage.getItem("routeiq_token");
        return activeToken ? { Authorization: `Bearer ${activeToken}` } : {};
    };

    return (
        <AuthContext.Provider
            value={{
                user,
                token,
                isLoading,
                isAuthenticated: !!user && !!token,
                login,
                register,
                logout,
                getAuthHeaders
            }}
        >
            {children}
        </AuthContext.Provider>
    );
}

// eslint-disable-next-line react-refresh/only-export-components
export function useAuth() {
    const context = useContext(AuthContext);
    if (!context) {
        throw new Error("useAuth must be used within an AuthProvider");
    }
    return context;
}

export default AuthContext;
