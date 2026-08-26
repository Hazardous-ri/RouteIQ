import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import { runBenchmarkSuite } from "../utils/benchmarkSuite";
import { fetchPublishedRoute, fetchStops, fetchDepot } from "../services/api";
import { socket } from "../services/socket";

function Home() {
    const [publishedRoute, setPublishedRoute] = useState(null);
    const [stops, setStops] = useState([]);
    const [depot, setDepot] = useState(null);
    const [isLoading, setIsLoading] = useState(true);
    const [isWsConnected, setIsWsConnected] = useState(socket.connected);

    // Benchmark Suite state
    const [benchmarkResults, setBenchmarkResults] = useState(null);
    const [isRunningBenchmarks, setIsRunningBenchmarks] = useState(false);

    useEffect(() => {
        let isMounted = true;

        async function loadData() {
            try {
                const [routeData, stopsData, depotData] = await Promise.allSettled([
                    fetchPublishedRoute(),
                    fetchStops(),
                    fetchDepot()
                ]);

                if (!isMounted) return;

                if (routeData.status === "fulfilled" && routeData.value) {
                    setPublishedRoute(routeData.value);
                }
                if (stopsData.status === "fulfilled" && Array.isArray(stopsData.value)) {
                    setStops(stopsData.value);
                }
                if (depotData.status === "fulfilled" && Array.isArray(depotData.value)) {
                    setDepot(depotData.value);
                }
            } catch (err) {
                console.warn("Could not load initial operations data:", err);
            } finally {
                if (isMounted) setIsLoading(false);
            }
        }

        loadData();

        function onConnect() { setIsWsConnected(true); }
        function onDisconnect() { setIsWsConnected(false); }

        socket.on("connect", onConnect);
        socket.on("disconnect", onDisconnect);

        return () => {
            isMounted = false;
            socket.off("connect", onConnect);
            socket.off("disconnect", onDisconnect);
        };
    }, []);

    function handleRunBenchmarks() {
        setIsRunningBenchmarks(true);
        setTimeout(() => {
            const results = runBenchmarkSuite();
            setBenchmarkResults(results);
            setIsRunningBenchmarks(false);
        }, 150);
    }

    const activeStopsCount = publishedRoute?.stops?.length || stops.length;
    const routeDistanceKm = publishedRoute?.osrmDistance || publishedRoute?.benchmark?.twoOptDistance || 0;
    const distanceSavedPct = publishedRoute?.benchmark?.savingsPercent || 0;

    return (
        <div className="min-h-screen bg-slate-950 text-slate-100 font-sans">
            
            {/* ── OPERATIONS HEADER & ACTION BAR ───────────────────────── */}
            <div className="border-b border-slate-800 bg-slate-900/60 px-4 lg:px-8 py-5">
                <div className="max-w-6xl mx-auto flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                    <div>
                        <h1 className="text-xl font-bold text-white tracking-tight">
                            Operations Overview
                        </h1>
                        <p className="text-xs text-slate-400 mt-0.5 font-mono">
                            System status: {isWsConnected ? "● Telemetry Live" : "○ Offline"} · Region: India Logistics Hubs
                        </p>
                    </div>

                    <div className="flex items-center gap-2.5">
                        <Link
                            to="/dispatcher"
                            className="px-3.5 py-1.5 bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold rounded transition-colors"
                        >
                            Open Dispatcher →
                        </Link>
                        <Link
                            to="/driver"
                            className="px-3.5 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-medium rounded border border-slate-700 transition-colors"
                        >
                            Driver Console →
                        </Link>
                    </div>
                </div>
            </div>

            <div className="max-w-6xl mx-auto px-4 lg:px-8 py-6 space-y-6">

                {/* ── REAL KPI METRICS GRID ────────────────────────────── */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    
                    {/* Active Route Distance */}
                    <div className="bg-slate-900 border border-slate-800 p-3.5 rounded">
                        <span className="text-[11px] font-mono text-slate-400 uppercase tracking-wider block">
                            Active Route Distance
                        </span>
                        <div className="mt-1 flex items-baseline gap-1">
                            <span className="text-xl font-mono font-bold text-white">
                                {routeDistanceKm ? routeDistanceKm.toFixed(1) : "—"}
                            </span>
                            {routeDistanceKm > 0 && <span className="text-xs text-slate-400">km</span>}
                        </div>
                        <p className="text-[10px] text-slate-500 font-mono mt-0.5">
                            {publishedRoute ? "Road network optimized" : "No active dispatch"}
                        </p>
                    </div>

                    {/* Queued / Scheduled Stops */}
                    <div className="bg-slate-900 border border-slate-800 p-3.5 rounded">
                        <span className="text-[11px] font-mono text-slate-400 uppercase tracking-wider block">
                            Delivery Stops
                        </span>
                        <div className="mt-1 flex items-baseline gap-1">
                            <span className="text-xl font-mono font-bold text-white">
                                {activeStopsCount}
                            </span>
                            <span className="text-xs text-slate-400">locations</span>
                        </div>
                        <p className="text-[10px] text-slate-500 font-mono mt-0.5">
                            {publishedRoute?.stops ? "Sequenced for driver" : `${stops.length} in database queue`}
                        </p>
                    </div>

                    {/* Optimization Distance Reduction */}
                    <div className="bg-slate-900 border border-slate-800 p-3.5 rounded">
                        <span className="text-[11px] font-mono text-slate-400 uppercase tracking-wider block">
                            Distance Reduction
                        </span>
                        <div className="mt-1 flex items-baseline gap-1">
                            <span className={`text-xl font-mono font-bold ${distanceSavedPct > 0 ? "text-emerald-400" : "text-slate-300"}`}>
                                {distanceSavedPct > 0 ? `+${distanceSavedPct}%` : "—"}
                            </span>
                        </div>
                        <p className="text-[10px] text-slate-500 font-mono mt-0.5">
                            2-Opt vs naive input order
                        </p>
                    </div>

                    {/* Depot Location */}
                    <div className="bg-slate-900 border border-slate-800 p-3.5 rounded">
                        <span className="text-[11px] font-mono text-slate-400 uppercase tracking-wider block">
                            Depot Hub
                        </span>
                        <div className="mt-1 text-xs font-mono font-semibold text-slate-200 truncate">
                            {depot ? `${depot[0].toFixed(4)}, ${depot[1].toFixed(4)}` : "Not Configured"}
                        </div>
                        <p className="text-[10px] text-slate-500 font-mono mt-0.5 truncate">
                            {publishedRoute?.depot ? "Assigned starting point" : "Set in Dispatcher"}
                        </p>
                    </div>

                </div>

                {/* ── ACTIVE DISPATCH STATUS CARD ──────────────────────── */}
                <div className="bg-slate-900 border border-slate-800 rounded p-4 space-y-3">
                    <div className="flex items-center justify-between border-b border-slate-800 pb-2">
                        <div className="flex items-center gap-2">
                            <span className="text-xs font-mono font-bold text-slate-200 uppercase tracking-wider">
                                Current Dispatch Status
                            </span>
                            <span className={`px-2 py-0.2 rounded text-[10px] font-mono font-bold ${
                                publishedRoute
                                    ? "bg-emerald-950 text-emerald-400 border border-emerald-800"
                                    : "bg-slate-800 text-slate-400 border border-slate-700"
                            }`}>
                                {publishedRoute ? "PUBLISHED TO FLEET" : "STANDBY"}
                            </span>
                        </div>

                        {publishedRoute?.publishedAt && (
                            <span className="text-[11px] text-slate-500 font-mono">
                                Dispatched: {publishedRoute.publishedAt}
                            </span>
                        )}
                    </div>

                    {isLoading ? (
                        <div className="py-6 text-center text-xs font-mono text-slate-400">
                            Loading current fleet state...
                        </div>
                    ) : publishedRoute ? (
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs font-mono">
                            <div className="bg-slate-950 p-2.5 rounded border border-slate-800">
                                <span className="text-slate-500 block text-[10px]">ROUTE DETAILS</span>
                                <span className="text-slate-200 font-semibold mt-0.5 block">
                                    {publishedRoute.stops?.length || 0} stops · {routeDistanceKm.toFixed(1)} km
                                </span>
                            </div>

                            <div className="bg-slate-950 p-2.5 rounded border border-slate-800">
                                <span className="text-slate-500 block text-[10px]">HEURISTIC EFFICIENCY</span>
                                <span className="text-emerald-400 font-semibold mt-0.5 block">
                                    +{distanceSavedPct}% saved (~{publishedRoute.benchmark?.co2SavedKg || 0}kg CO₂)
                                </span>
                            </div>

                            <div className="bg-slate-950 p-2.5 rounded border border-slate-800 flex items-center justify-between">
                                <div>
                                    <span className="text-slate-500 block text-[10px]">DRIVER ACCESS</span>
                                    <span className="text-slate-300 font-semibold mt-0.5 block">Active Tour</span>
                                </div>
                                <Link
                                    to="/driver"
                                    className="px-2.5 py-1 bg-blue-600 hover:bg-blue-500 text-white text-[11px] font-sans font-semibold rounded"
                                >
                                    Open Driver View →
                                </Link>
                            </div>
                        </div>
                    ) : (
                        <div className="py-6 text-center space-y-2">
                            <p className="text-xs text-slate-400">No active delivery route published.</p>
                            <Link
                                to="/dispatcher"
                                className="inline-block px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-medium rounded border border-slate-700 transition-colors"
                            >
                                Create & Optimize Route in Dispatcher →
                            </Link>
                        </div>
                    )}
                </div>

                {/* ── ALGORITHM BENCHMARK SECTION ─────────────────────── */}
                <div className="bg-slate-900 border border-slate-800 rounded p-4 space-y-3.5">
                    <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 border-b border-slate-800 pb-3">
                        <div>
                            <h2 className="text-sm font-bold text-white tracking-tight">
                                Algorithm Benchmark Suite
                            </h2>
                            <p className="text-xs text-slate-400 mt-0.5">
                                Tests Nearest-Neighbor ($O(N^2)$) and 2-Opt local search ($O(N^3)$) across deterministic stop batches (100 iterations per size).
                            </p>
                        </div>

                        <button
                            onClick={handleRunBenchmarks}
                            disabled={isRunningBenchmarks}
                            className="px-3.5 py-1.5 bg-blue-600 hover:bg-blue-500 disabled:bg-slate-800 text-white text-xs font-semibold rounded transition-colors cursor-pointer"
                        >
                            {isRunningBenchmarks ? "Running 100 Iterations..." : "Run Benchmark Suite"}
                        </button>
                    </div>

                    {benchmarkResults ? (
                        <div className="border border-slate-800 rounded overflow-hidden">
                            <div className="overflow-x-auto">
                                <table className="w-full text-left text-xs font-mono">
                                    <thead className="bg-slate-950 text-slate-400 uppercase text-[10px] tracking-wider border-b border-slate-800">
                                        <tr>
                                            <th className="p-2.5">Stop Count</th>
                                            <th className="p-2.5">Naive Distance</th>
                                            <th className="p-2.5">Nearest-Neighbor</th>
                                            <th className="p-2.5">2-Opt Final</th>
                                            <th className="p-2.5">Distance Saved</th>
                                            <th className="p-2.5">NN Time</th>
                                            <th className="p-2.5">2-Opt Time</th>
                                            <th className="p-2.5">Total Solve Time</th>
                                            <th className="p-2.5">2-Opt Swaps</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-slate-800 text-slate-200">
                                        {benchmarkResults.map((row) => (
                                            <tr key={row.stopCount} className="hover:bg-slate-800/40 transition-colors">
                                                <td className="p-2.5 font-bold text-white">{row.stopCount} Stops</td>
                                                <td className="p-2.5 text-slate-400">{row.naiveDistanceKm} km</td>
                                                <td className="p-2.5 text-slate-300">{row.nnDistanceKm} km</td>
                                                <td className="p-2.5 text-emerald-400 font-bold">{row.twoOptDistanceKm} km</td>
                                                <td className="p-2.5 font-bold text-emerald-400">+{row.savingsPercent}%</td>
                                                <td className="p-2.5 text-slate-400">{row.nnExecutionTimeMs} ms</td>
                                                <td className="p-2.5 text-slate-400">{row.twoOptExecutionTimeMs} ms</td>
                                                <td className="p-2.5 font-bold text-blue-400">{row.executionTimeMs} ms</td>
                                                <td className="p-2.5 text-slate-300">{row.swapCount}</td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        </div>
                    ) : (
                        <div className="py-6 text-center text-xs font-mono text-slate-500 bg-slate-950 rounded border border-slate-800">
                            Click "Run Benchmark Suite" above to benchmark heuristics across 5, 10, 20, 30, and 50 stop configurations.
                        </div>
                    )}
                </div>

            </div>
        </div>
    );
}

export default Home;