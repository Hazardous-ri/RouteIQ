import { useState } from "react";
import { Link, useNavigate, useLocation } from "react-router-dom";
import { useAuth } from "../context/AuthContext";

function Login() {
    const [email, setEmail] = useState("");
    const [password, setPassword] = useState("");
    const [error, setError] = useState("");
    const [isSubmitting, setIsSubmitting] = useState(false);

    const { login } = useAuth();
    const navigate = useNavigate();
    const location = useLocation();
    const from = location.state?.from?.pathname || null;

    const handleSubmit = async (e) => {
        if (e) e.preventDefault();
        setError("");

        if (!email.trim() || !password.trim()) {
            setError("Please enter both email and password.");
            return;
        }

        setIsSubmitting(true);
        try {
            const user = await login(email, password);
            const target = from || (user.role === "dispatcher" ? "/dispatcher" : "/driver");
            navigate(target, { replace: true });
        } catch (err) {
            setError(err.message || "Invalid email or password.");
        } finally {
            setIsSubmitting(false);
        }
    };

    const fillDemoAccount = (demoEmail, demoPassword) => {
        setEmail(demoEmail);
        setPassword(demoPassword);
        setError("");
    };

    return (
        <div className="min-h-[calc(100vh-140px)] flex items-center justify-center p-4">
            <div className="w-full max-w-md bg-slate-900 border border-slate-800 rounded p-6 shadow-2xl space-y-5">
                
                {/* Header */}
                <div className="space-y-1">
                    <div className="flex items-center gap-2">
                        <div className="w-6 h-6 rounded bg-blue-600 flex items-center justify-center text-white font-bold text-xs">
                            R
                        </div>
                        <span className="text-sm font-bold text-white tracking-tight">
                            RouteIQ
                        </span>
                    </div>
                    <h1 className="text-lg font-bold text-white pt-2">
                        Sign in to your account
                    </h1>
                    <p className="text-xs text-slate-400">
                        Enter your credentials to access dispatch and driver tools.
                    </p>
                </div>

                {/* Error Banner */}
                {error && (
                    <div className="bg-red-950/60 border border-red-800 text-red-300 text-xs px-3 py-2 rounded font-mono">
                        {error}
                    </div>
                )}

                {/* Form */}
                <form onSubmit={handleSubmit} className="space-y-3.5">
                    
                    {/* Email */}
                    <div>
                        <label className="block text-xs font-medium text-slate-300 mb-1">
                            Email Address
                        </label>
                        <input
                            type="email"
                            placeholder="dispatcher@routeiq.com"
                            value={email}
                            onChange={(e) => setEmail(e.target.value)}
                            required
                            className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded text-xs text-white placeholder-slate-500 focus:outline-none focus:border-blue-500 font-mono"
                        />
                    </div>

                    {/* Password */}
                    <div>
                        <label className="block text-xs font-medium text-slate-300 mb-1">
                            Password
                        </label>
                        <input
                            type="password"
                            placeholder="••••••••"
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
                            required
                            className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded text-xs text-white placeholder-slate-500 focus:outline-none focus:border-blue-500 font-mono"
                        />
                    </div>

                    {/* Submit */}
                    <button
                        type="submit"
                        disabled={isSubmitting}
                        className="w-full py-2.5 bg-blue-600 hover:bg-blue-500 disabled:bg-slate-800 text-white text-xs font-bold rounded transition-colors cursor-pointer flex items-center justify-center gap-2 mt-1"
                    >
                        <span>{isSubmitting ? "Authenticating..." : "Sign In →"}</span>
                    </button>

                </form>

                {/* Demo Accounts Quick Sign-In */}
                <div className="pt-3 border-t border-slate-800 space-y-2">
                    <p className="text-[10px] font-mono font-bold text-slate-400 uppercase tracking-wider text-center">
                        Quick Demo Sign-In
                    </p>
                    <div className="grid grid-cols-2 gap-2">
                        <button
                            type="button"
                            onClick={() => fillDemoAccount("dispatcher@routeiq.com", "password123")}
                            className="py-1.5 px-2 bg-slate-950 border border-slate-700 hover:border-blue-500 text-slate-300 hover:text-white text-[11px] font-mono rounded transition-colors cursor-pointer text-center"
                        >
                            Dispatcher Demo
                        </button>
                        <button
                            type="button"
                            onClick={() => fillDemoAccount("driver@routeiq.com", "password123")}
                            className="py-1.5 px-2 bg-slate-950 border border-slate-700 hover:border-emerald-500 text-slate-300 hover:text-white text-[11px] font-mono rounded transition-colors cursor-pointer text-center"
                        >
                            Driver Demo
                        </button>
                    </div>
                </div>

                {/* Footer Link */}
                <div className="text-center pt-2 border-t border-slate-800 text-xs text-slate-400">
                    Need an account?{" "}
                    <Link to="/register" className="text-blue-400 hover:text-blue-300 font-medium">
                        Register
                    </Link>
                </div>

            </div>
        </div>
    );
}

export default Login;