import { useState, useEffect } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { socket } from "../services/socket";
import { useAuth } from "../context/AuthContext";

function Navbar() {
    const location = useLocation();
    const navigate = useNavigate();
    const { user, isAuthenticated, logout } = useAuth();
    const [isConnected, setIsConnected] = useState(socket.connected);
    const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);

    useEffect(() => {
        function onConnect() {
            setIsConnected(true);
        }
        function onDisconnect() {
            setIsConnected(false);
        }

        socket.on("connect", onConnect);
        socket.on("disconnect", onDisconnect);

        return () => {
            socket.off("connect", onConnect);
            socket.off("disconnect", onDisconnect);
        };
    }, []);

    const navLinks = [
        { path: "/", label: "Overview" },
        { path: "/dispatcher", label: "Dispatcher" },
        { path: "/driver", label: "Driver Console" },
    ];

    const handleLogout = () => {
        logout();
        navigate("/login", { replace: true });
    };

    return (
        <header className="sticky top-0 z-[1500] bg-slate-900 border-b border-slate-800 px-4 lg:px-6 py-2.5">
            <div className="max-w-[1920px] mx-auto flex items-center justify-between">
                
                {/* Brand & Nav */}
                <div className="flex items-center gap-6">
                    <Link to="/" className="flex items-center gap-2">
                        <div className="w-7 h-7 rounded bg-blue-600 flex items-center justify-center text-white font-bold text-xs tracking-wider">
                            R
                        </div>
                        <span className="text-white font-bold text-sm tracking-tight">
                            RouteIQ
                        </span>
                    </Link>

                    {/* Desktop Navigation Tabs */}
                    <nav className="hidden md:flex items-center gap-1 border-l border-slate-800 pl-5">
                        {navLinks.map((link) => {
                            const isActive = location.pathname === link.path;
                            return (
                                <Link
                                    key={link.path}
                                    to={link.path}
                                    className={`px-3 py-1.5 rounded text-xs font-medium transition-colors ${
                                        isActive
                                            ? "bg-slate-800 text-blue-400 border border-slate-700 font-semibold"
                                            : "text-slate-400 hover:text-slate-200 hover:bg-slate-800/50"
                                    }`}
                                >
                                    {link.label}
                                </Link>
                            );
                        })}
                    </nav>
                </div>

                {/* Right Side Status & Auth */}
                <div className="flex items-center gap-3">
                    
                    {/* WebSocket Telemetry Status */}
                    <div className={`hidden sm:flex items-center gap-1.5 px-2.5 py-1 rounded text-[11px] font-mono border ${
                        isConnected
                            ? "bg-emerald-950/40 text-emerald-400 border-emerald-800/50"
                            : "bg-amber-950/40 text-amber-400 border-amber-800/50"
                    }`}>
                        <span className={`w-1.5 h-1.5 rounded-full ${isConnected ? "bg-emerald-400" : "bg-amber-400 animate-ping"}`}></span>
                        <span>{isConnected ? "WS Connected" : "WS Disconnected"}</span>
                    </div>

                    {/* Authenticated User Status */}
                    {isAuthenticated && user ? (
                        <div className="flex items-center gap-2">
                            <div className="flex items-center gap-1.5 px-2.5 py-1 bg-slate-800 border border-slate-700 rounded text-xs text-slate-300">
                                <span className="text-[10px] uppercase font-mono font-bold px-1 py-0.5 rounded bg-slate-900 text-blue-400 border border-slate-700">
                                    {user.role}
                                </span>
                                <span className="font-medium text-slate-200 max-w-[120px] truncate">{user.name}</span>
                            </div>

                            <button
                                onClick={handleLogout}
                                className="px-2.5 py-1 text-xs font-medium text-slate-400 hover:text-rose-300 hover:bg-slate-800 border border-slate-700 rounded transition-colors cursor-pointer"
                                title="Sign out"
                            >
                                Sign Out
                            </button>
                        </div>
                    ) : (
                        <div className="flex items-center gap-2">
                            <Link
                                to="/login"
                                className="px-3 py-1 text-xs font-medium text-slate-300 hover:text-white hover:bg-slate-800 border border-slate-700 rounded transition-colors"
                            >
                                Sign In
                            </Link>
                            <Link
                                to="/register"
                                className="px-3 py-1 text-xs font-medium text-white bg-blue-600 hover:bg-blue-500 rounded transition-colors"
                            >
                                Register
                            </Link>
                        </div>
                    )}

                    {/* Mobile Hamburger Toggle */}
                    <button
                        onClick={() => setIsMobileMenuOpen((prev) => !prev)}
                        className="md:hidden p-1.5 rounded bg-slate-800 border border-slate-700 text-slate-300 hover:text-white cursor-pointer"
                        aria-label="Toggle navigation menu"
                    >
                        <span className="text-xs font-mono">{isMobileMenuOpen ? "✕" : "☰"}</span>
                    </button>
                </div>

            </div>

            {/* Mobile Dropdown Menu */}
            {isMobileMenuOpen && (
                <div className="md:hidden mt-2.5 pt-2.5 border-t border-slate-800 flex flex-col gap-1">
                    {navLinks.map((link) => {
                        const isActive = location.pathname === link.path;
                        return (
                            <Link
                                key={link.path}
                                to={link.path}
                                onClick={() => setIsMobileMenuOpen(false)}
                                className={`px-3 py-2 rounded text-xs font-medium transition-colors ${
                                    isActive
                                        ? "bg-slate-800 text-blue-400 font-semibold"
                                        : "text-slate-400 hover:bg-slate-800"
                                }`}
                            >
                                {link.label}
                            </Link>
                        );
                    })}
                </div>
            )}
        </header>
    );
}

export default Navbar;