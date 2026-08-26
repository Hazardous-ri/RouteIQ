import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";

function Register() {
    const [name, setName] = useState("");
    const [email, setEmail] = useState("");
    const [password, setPassword] = useState("");
    const [role, setRole] = useState("dispatcher");
    const [error, setError] = useState("");
    const [isSubmitting, setIsSubmitting] = useState(false);

    const { register } = useAuth();
    const navigate = useNavigate();

    const handleSubmit = async (e) => {
        e.preventDefault();
        setError("");

        if (!name.trim()) {
            setError("Please enter your name.");
            return;
        }
        if (!email.trim()) {
            setError("Please enter your email.");
            return;
        }
        if (password.length < 6) {
            setError("Password must be at least 6 characters.");
            return;
        }

        setIsSubmitting(true);
        try {
            const user = await register(name, email, password, role);
            if (user.role === "dispatcher") {
                navigate("/dispatcher");
            } else {
                navigate("/driver");
            }
        } catch (err) {
            setError(err.message || "Registration failed.");
        } finally {
            setIsSubmitting(false);
        }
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
                        Create an account
                    </h1>
                    <p className="text-xs text-slate-400">
                        Select your role and create credentials.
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
                    
                    {/* Role Selector */}
                    <div>
                        <label className="block text-xs font-medium text-slate-300 mb-1">
                            Operational Role
                        </label>
                        <div className="grid grid-cols-2 gap-2">
                            <button
                                type="button"
                                onClick={() => setRole("dispatcher")}
                                className={`py-1.5 px-3 text-xs font-semibold rounded border transition-colors cursor-pointer text-center ${
                                    role === "dispatcher"
                                        ? "bg-slate-800 border-blue-500 text-blue-400 font-bold"
                                        : "bg-slate-950 border-slate-700 text-slate-400 hover:bg-slate-800"
                                }`}
                            >
                                Dispatcher
                            </button>
                            <button
                                type="button"
                                onClick={() => setRole("driver")}
                                className={`py-1.5 px-3 text-xs font-semibold rounded border transition-colors cursor-pointer text-center ${
                                    role === "driver"
                                        ? "bg-slate-800 border-emerald-500 text-emerald-400 font-bold"
                                        : "bg-slate-950 border-slate-700 text-slate-400 hover:bg-slate-800"
                                }`}
                            >
                                Driver
                            </button>
                        </div>
                    </div>

                    {/* Name */}
                    <div>
                        <label className="block text-xs font-medium text-slate-300 mb-1">
                            Full Name / Operator ID
                        </label>
                        <input
                            type="text"
                            placeholder="e.g. Rahul Yadav"
                            value={name}
                            onChange={(e) => setName(e.target.value)}
                            required
                            className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded text-xs text-white placeholder-slate-500 focus:outline-none focus:border-blue-500"
                        />
                    </div>

                    {/* Email */}
                    <div>
                        <label className="block text-xs font-medium text-slate-300 mb-1">
                            Email Address
                        </label>
                        <input
                            type="email"
                            placeholder="e.g. rahul@routeiq.com"
                            value={email}
                            onChange={(e) => setEmail(e.target.value)}
                            required
                            className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded text-xs text-white placeholder-slate-500 focus:outline-none focus:border-blue-500 font-mono"
                        />
                    </div>

                    {/* Password */}
                    <div>
                        <label className="block text-xs font-medium text-slate-300 mb-1">
                            Password (min. 6 characters)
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
                        <span>{isSubmitting ? "Creating Account..." : "Register Account →"}</span>
                    </button>

                </form>

                {/* Footer Link */}
                <div className="text-center pt-2 border-t border-slate-800 text-xs text-slate-400">
                    Already registered?{" "}
                    <Link to="/login" className="text-blue-400 hover:text-blue-300 font-medium">
                        Sign In
                    </Link>
                </div>

            </div>
        </div>
    );
}

export default Register;
