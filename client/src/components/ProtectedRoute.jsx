import { Navigate, useLocation, Link } from "react-router-dom";
import { useAuth } from "../context/AuthContext";

function ProtectedRoute({ children, allowedRoles }) {
    const { user, isAuthenticated, isLoading, login } = useAuth();
    const location = useLocation();

    // ── Prevent content flash while verifying session ──────────────────────
    if (isLoading) {
        return (
            <div className="flex items-center justify-center h-[calc(100vh-53px)] bg-slate-950 text-slate-100 font-mono text-xs">
                <div className="flex flex-col items-center gap-2">
                    <div className="w-6 h-6 border-2 border-blue-500 border-t-transparent rounded-full animate-spin" />
                    <p className="text-slate-400">Verifying session token...</p>
                </div>
            </div>
        );
    }

    // ── Redirect unauthenticated users to /login with replace ──────────────
    if (!isAuthenticated || !user) {
        return <Navigate to="/login" replace state={{ from: location }} />;
    }

    // ── Role-based access check (RBAC) ─────────────────────────────────────
    if (allowedRoles && !allowedRoles.includes(user.role)) {
        return (
            <div className="flex items-center justify-center h-[calc(100vh-53px)] bg-slate-950 text-slate-100 p-4">
                <div className="max-w-md w-full bg-slate-900 border border-slate-700 rounded p-6 shadow-2xl text-center space-y-4">
                    <h2 className="text-base font-bold text-white uppercase tracking-wider font-mono">
                        Access Restricted ({user.role.toUpperCase()})
                    </h2>
                    <p className="text-xs text-slate-300 leading-relaxed">
                        Your account has the <strong className="text-red-400 font-mono">{user.role}</strong> role. 
                        This portal requires: <span className="text-blue-400 font-mono font-semibold">{allowedRoles.join(", ")}</span>.
                    </p>
                    <div className="pt-2 flex flex-col sm:flex-row justify-center gap-2">
                        <button
                            onClick={() => login("dispatcher@routeiq.com", "password123")}
                            className="px-3.5 py-2 bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold rounded transition-colors cursor-pointer"
                        >
                            Switch to Dispatcher Mode
                        </button>
                        <Link
                            to="/driver"
                            className="px-3.5 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold rounded border border-slate-700 transition-colors"
                        >
                            Go to Driver Console →
                        </Link>
                    </div>
                </div>
            </div>
        );
    }

    return children;
}

export default ProtectedRoute;