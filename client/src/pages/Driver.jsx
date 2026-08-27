import { useState, useEffect, useRef, useCallback, useMemo } from "react";
import MapView from "../components/MapView";
import { socket } from "../services/socket";
import { fetchPublishedRoute, fetchRouteProgress, completeDriverStop } from "../services/api";
import { getDrivingRoute } from "../services/osrm";
import calculateDistance from "../utils/distance";

// ─── Driver Console Page (Mobile-First Operational Telematics) ─────────────
const EMPTY_ARRAY = [];

function Driver() {
    // ── Published Route State ──────────────────────────────────────────────
    const [publishedRoute, setPublishedRoute] = useState(null);
    const [isLoadingRoute, setIsLoadingRoute] = useState(true);
    const [apiError, setApiError] = useState(null);

    // ── Driver Progress (Persisted from Backend PostgreSQL) ─────────────────
    const [completedIds, setCompletedIds] = useState(() => new Set());
    const inFlightCompletionsRef = useRef(new Set());

    const completedIdsRef = useRef(completedIds);
    useEffect(() => {
        completedIdsRef.current = completedIds;
    }, [completedIds]);

    // ── Real-Time Telemetry & Simulation State ─────────────────────────────
    const [isSimulating, setIsSimulating] = useState(false);
    const [isLiveGps, setIsLiveGps] = useState(false);
    const [driverPosition, setDriverPosition] = useState(null);
    const [driverHeading, setDriverHeading] = useState(0);
    const [driverSpeed, setDriverSpeed] = useState(0);
    const [isDeviated, setIsDeviated] = useState(false);
    const [mobileTab, setMobileTab] = useState("checklist"); // "checklist" | "map"

    const simulationIndexRef = useRef(0);
    const simulationTimerRef = useRef(null);
    const geoWatchIdRef = useRef(null);

    // Refs to break circular callback dependencies
    const isLiveGpsRef = useRef(isLiveGps);
    useEffect(() => { isLiveGpsRef.current = isLiveGps; }, [isLiveGps]);

    const isSimulatingRef = useRef(isSimulating);
    useEffect(() => { isSimulatingRef.current = isSimulating; }, [isSimulating]);

    const publishedRouteRef = useRef(publishedRoute);
    useEffect(() => { publishedRouteRef.current = publishedRoute; }, [publishedRoute]);

    // ── 1. Fetch Active Route & Persistent Progress from DB on Mount ───────
    useEffect(() => {
        let isMounted = true;

        async function loadActiveRouteAndProgress() {
            try {
                const dbRoute = await fetchPublishedRoute();
                if (!isMounted) return;

                if (dbRoute && dbRoute.stops && dbRoute.stops.length > 0) {
                    // Fetch road geometry polyline if needed
                    if (!dbRoute.osrmRoute || dbRoute.osrmRoute.length <= dbRoute.stops.length + 2) {
                        try {
                            const waypoints = [dbRoute.depot, ...dbRoute.stops.map(s => s.position), dbRoute.depot];
                            const road = await getDrivingRoute(waypoints);
                            if (!isMounted) return;
                            if (road?.routePositions?.length > 2) {
                                dbRoute.osrmRoute = road.routePositions;
                            }
                        } catch (e) {
                            console.warn("OSRM road geometry fetch fallback:", e?.message);
                        }
                    }

                    // Restore persisted stop completion from PostgreSQL
                    let completedSet = new Set();
                    if (dbRoute.id) {
                        const progress = await fetchRouteProgress(dbRoute.id);
                        if (progress?.completedStopIds) {
                            completedSet = new Set(progress.completedStopIds);
                        } else if (dbRoute.completedStopIds) {
                            completedSet = new Set(dbRoute.completedStopIds);
                        } else {
                            const completedFromStops = dbRoute.stops
                                .filter((s) => s.status === "completed")
                                .map((s) => s.id);
                            completedSet = new Set(completedFromStops);
                        }
                    }

                    if (isMounted) {
                        setPublishedRoute(dbRoute);
                        setCompletedIds(completedSet);
                        if (dbRoute.depot) {
                            setDriverPosition(dbRoute.depot);
                        }
                    }
                }
            } catch (err) {
                console.warn("Could not fetch published route and progress:", err);
            } finally {
                if (isMounted) {
                    setIsLoadingRoute(false);
                }
            }
        }

        loadActiveRouteAndProgress();
        return () => { isMounted = false; };
    }, []);

    // ── 2. Listen for Real-Time Dispatch Broadcasts via WebSockets ────────
    useEffect(() => {
        async function handleNewRoute(newRoute) {
            if (newRoute && newRoute.stops && newRoute.stops.length > 0) {
                if (!newRoute.osrmRoute || newRoute.osrmRoute.length <= newRoute.stops.length + 2) {
                    try {
                        const waypoints = [newRoute.depot, ...newRoute.stops.map(s => s.position), newRoute.depot];
                        const road = await getDrivingRoute(waypoints);
                        if (road?.routePositions?.length > 2) {
                            newRoute.osrmRoute = road.routePositions;
                        }
                    } catch (e) {
                        console.warn("OSRM road geometry fetch fallback for new route:", e?.message);
                    }
                }
                setPublishedRoute(newRoute);
                setCompletedIds(new Set()); // Brand new route starts clean
                if (newRoute.depot) {
                    setDriverPosition(newRoute.depot);
                }
            }
        }

        socket.on("dispatcher:route_published", handleNewRoute);
        return () => socket.off("dispatcher:route_published", handleNewRoute);
    }, []);

    // ── Check if a stop is completed (string and number resilient) ────────
    const isStopCompleted = useCallback((stopId) => {
        return completedIds.has(stopId) ||
               completedIds.has(Number(stopId)) ||
               completedIds.has(String(stopId));
    }, [completedIds]);

    // ── Unified Persistent Stop Completion Handler ────────────────────────
    const completeStop = useCallback(async (stopId, isDone = true) => {
        const route = publishedRouteRef.current;
        const routeId = route?.id || "default";

        // Idempotency lock: avoid duplicate in-flight requests
        const lockKey = String(stopId);
        if (inFlightCompletionsRef.current.has(lockKey)) return;
        inFlightCompletionsRef.current.add(lockKey);

        try {
            // 1. Persist to backend via REST API
            const res = await completeDriverStop(routeId, stopId, isDone);
            
            // 2. Update React state with normalized ID representations
            const serverCompletedIds = res?.completedStopIds || [stopId];
            const normalizedSet = new Set();
            serverCompletedIds.forEach(id => {
                normalizedSet.add(id);
                normalizedSet.add(Number(id));
                normalizedSet.add(String(id));
            });

            setCompletedIds(normalizedSet);
            setApiError(null);

            // 3. Emit Socket.IO event for Dispatcher Control Tower synchronization
            socket.emit("driver:stop_completed", {
                routeId,
                stopId,
                isDone,
                completedIds: serverCompletedIds
            });
        } catch (err) {
            console.error("Delivery stop completion failed:", err);
            
            // Local optimistic fallback if network blip occurs
            setCompletedIds((prev) => {
                const nextSet = new Set(prev);
                if (isDone) {
                    nextSet.add(stopId);
                    nextSet.add(Number(stopId));
                    nextSet.add(String(stopId));
                } else {
                    nextSet.delete(stopId);
                    nextSet.delete(Number(stopId));
                    nextSet.delete(String(stopId));
                }
                return nextSet;
            });

            socket.emit("driver:stop_completed", {
                routeId,
                stopId,
                isDone,
                completedIds: Array.from(completedIdsRef.current)
            });

            setApiError(err.message || "Unable to save delivery status. Please retry.");
        } finally {
            inFlightCompletionsRef.current.delete(lockKey);
        }
    }, []);

    // ── Broadcast Telemetry Helper ────────────────────────────────────────
    const broadcastTelemetry = useCallback((pos, heading = 0, speed = 0, deviated = false) => {
        setDriverPosition(pos);
        setDriverHeading(heading);
        setDriverSpeed(speed);
        setIsDeviated(deviated);

        socket.emit("driver:location_update", {
            position: pos,
            heading,
            speed,
            isDeviated: deviated
        });
    }, []);

    // ── Auto-Arrival Proximity Detection (Precise 40m Active Stop Radius) ──
    const checkAutoArrival = useCallback((currentPos) => {
        const route = publishedRouteRef.current;
        if (!route?.stops || !currentPos) return;

        // Auto-arrival should ONLY trigger for the CURRENT active target stop
        const currentTarget = route.stops.find((s) => {
            const isDone = completedIdsRef.current.has(s.id) ||
                           completedIdsRef.current.has(Number(s.id)) ||
                           completedIdsRef.current.has(String(s.id));
            return !isDone;
        });

        if (!currentTarget) return;

        // If the driver is still at index 0 (the starting depot), avoid instant zero-tick completion
        if (simulationIndexRef.current === 0) return;

        const distKm = calculateDistance(currentPos, currentTarget.position);
        const ARRIVAL_RADIUS_KM = 0.05; // 50m precise auto-arrival threshold

        if (distKm <= ARRIVAL_RADIUS_KM) {
            completeStop(currentTarget.id, true);
        }
    }, [completeStop]);

    function computeHeading(prev, curr) {
        if (!prev || !curr) return 0;
        const dLon = curr[1] - prev[1];
        const dLat = curr[0] - prev[0];
        let deg = (Math.atan2(dLon, dLat) * 180) / Math.PI;
        return deg >= 0 ? deg : deg + 360;
    }

    // ── Simulation Engine ─────────────────────────────────────────────────
    const stopSimulation = useCallback(() => {
        if (simulationTimerRef.current) {
            clearInterval(simulationTimerRef.current);
            simulationTimerRef.current = null;
        }
        setIsSimulating(false);
        socket.emit("driver:status_toggle", { isLive: isLiveGpsRef.current, isSimulating: false });
    }, []);

    const startSimulation = useCallback(() => {
        const route = publishedRouteRef.current;
        if (!route || !route.osrmRoute || route.osrmRoute.length < 2) {
            alert("No road route polyline available to simulate. Dispatch a route first.");
            return;
        }

        if (isLiveGpsRef.current) {
            alert("Please stop Browser GPS before starting the drive simulation.");
            return;
        }

        setIsSimulating(true);
        socket.emit("driver:status_toggle", { isLive: false, isSimulating: true });

        const polyline = route.osrmRoute;
        simulationIndexRef.current = 0;

        simulationTimerRef.current = setInterval(() => {
            let idx = simulationIndexRef.current;
            if (idx >= polyline.length) {
                stopSimulation();
                return;
            }

            const currentPos = polyline[idx];
            const nextPos = polyline[Math.min(idx + 1, polyline.length - 1)];
            const hdg = computeHeading(currentPos, nextPos);
            const spd = Math.floor(Math.random() * 15) + 30; // 30-45 km/h

            broadcastTelemetry(currentPos, hdg, spd, false);
            checkAutoArrival(currentPos);

            simulationIndexRef.current = idx + 1;
        }, 1200);
    }, [broadcastTelemetry, checkAutoArrival, stopSimulation]);

    // ── Simulate Route Detour (>500m off road path) ───────────────────────
    const simulateDetour = useCallback(() => {
        const route = publishedRouteRef.current;
        if (!route || !route.depot) {
            alert("No route available to simulate detour.");
            return;
        }

        stopSimulation();

        // Place driver ~800m off-route near depot
        const detourPos = [route.depot[0] + 0.0075, route.depot[1] + 0.0075];
        broadcastTelemetry(detourPos, 45, 25, true);
    }, [broadcastTelemetry, stopSimulation]);

    // ── Live Geolocation (Browser GPS) ────────────────────────────────────
    const stopLiveGps = useCallback(() => {
        if (geoWatchIdRef.current !== null) {
            navigator.geolocation.clearWatch(geoWatchIdRef.current);
            geoWatchIdRef.current = null;
        }
        setIsLiveGps(false);
        socket.emit("driver:status_toggle", { isLive: false, isSimulating: isSimulatingRef.current });
    }, []);

    const startLiveGps = useCallback(() => {
        if (!navigator.geolocation) {
            alert("Geolocation is not supported by your browser.");
            return;
        }

        if (isSimulatingRef.current) {
            stopSimulation();
        }

        setIsLiveGps(true);
        socket.emit("driver:status_toggle", { isLive: true, isSimulating: false });

        let prevPos = null;
        geoWatchIdRef.current = navigator.geolocation.watchPosition(
            (pos) => {
                const currentPos = [pos.coords.latitude, pos.coords.longitude];
                const spd = pos.coords.speed ? Math.round(pos.coords.speed * 3.6) : 0;
                const hdg = pos.coords.heading || (prevPos ? computeHeading(prevPos, currentPos) : 0);

                broadcastTelemetry(currentPos, hdg, spd, false);
                checkAutoArrival(currentPos);
                prevPos = currentPos;
            },
            (err) => {
                console.warn("GPS watch error:", err.message);
                stopLiveGps();
                alert(`GPS error: ${err.message}`);
            },
            { enableHighAccuracy: true, maximumAge: 2000, timeout: 10000 }
        );
    }, [broadcastTelemetry, checkAutoArrival, stopLiveGps, stopSimulation]);

    // Cleanup timers on unmount
    useEffect(() => {
        return () => {
            if (simulationTimerRef.current) clearInterval(simulationTimerRef.current);
            if (geoWatchIdRef.current !== null) navigator.geolocation.clearWatch(geoWatchIdRef.current);
        };
    }, []);

    // ── Memoized Derived Values ───────────────────────────────────────────
    const stops = useMemo(() => publishedRoute?.stops || EMPTY_ARRAY, [publishedRoute?.stops]);
    const depot = useMemo(() => publishedRoute?.depot || null, [publishedRoute?.depot]);
    const osrmRoute = useMemo(() => publishedRoute?.osrmRoute || EMPTY_ARRAY, [publishedRoute?.osrmRoute]);

    // Find the current target stop (first non-completed stop in sequence)
    const nextPendingStop = useMemo(() => {
        return stops.find((s) => !isStopCompleted(s.id)) || null;
    }, [stops, isStopCompleted]);

    const completedCount = useMemo(() => {
        return stops.filter((s) => isStopCompleted(s.id)).length;
    }, [stops, isStopCompleted]);

    const totalCount = stops.length;
    const isTourComplete = totalCount > 0 && completedCount >= totalCount;
    const progressPercent = totalCount > 0 ? Math.round((completedCount / totalCount) * 100) : 0;

    // Next stop distance & ETA calculation
    let nextStopDistanceKm = null;
    let nextStopEtaMin = null;
    if (nextPendingStop && driverPosition) {
        nextStopDistanceKm = calculateDistance(driverPosition, nextPendingStop.position);
        nextStopEtaMin = Math.max(1, Math.round(nextStopDistanceKm * 2));
    }

    if (isLoadingRoute) {
        return (
            <div className="flex-1 flex items-center justify-center bg-slate-950 text-slate-400 font-mono text-xs">
                <div className="text-center space-y-2">
                    <div className="w-5 h-5 border-2 border-blue-500 border-t-transparent rounded-full animate-spin mx-auto"></div>
                    <p>Loading route progress & telematics...</p>
                </div>
            </div>
        );
    }

    return (
        <div className="flex flex-col md:flex-row h-[calc(100vh-80px)] overflow-hidden bg-slate-950 text-slate-100 font-sans">

            {/* ── MOBILE VIEW TAB SWITCHER ─────────────────────────── */}
            <div className="md:hidden flex bg-slate-900 border-b border-slate-800 p-1.5 gap-1.5 flex-shrink-0 z-20">
                <button
                    onClick={() => setMobileTab("checklist")}
                    className={`flex-1 py-1.5 rounded text-xs font-semibold transition-colors ${
                        mobileTab === "checklist"
                            ? "bg-blue-600 text-white"
                            : "bg-slate-800 text-slate-400"
                    }`}
                >
                    Manifest & Targets ({completedCount}/{totalCount})
                </button>
                <button
                    onClick={() => setMobileTab("map")}
                    className={`flex-1 py-1.5 rounded text-xs font-semibold transition-colors ${
                        mobileTab === "map"
                            ? "bg-blue-600 text-white"
                            : "bg-slate-800 text-slate-400"
                    }`}
                >
                    Turn-by-Turn Map
                </button>
            </div>

            {/* ── DRIVER WORKFLOW SIDEBAR (Mobile-First Operations) ─── */}
            <aside className={`w-full md:w-[400px] lg:w-[420px] flex flex-col bg-slate-900 border-r border-slate-800 overflow-y-auto flex-shrink-0 ${
                mobileTab === "map" ? "hidden md:flex" : "flex"
            }`}>

                {/* Header */}
                <div className="px-4 py-3 bg-slate-950 border-b border-slate-800 flex items-center justify-between">
                    <div>
                        <h1 className="text-slate-100 font-bold text-sm tracking-tight flex items-center gap-1.5">
                            <span>Driver Console</span>
                        </h1>
                        <p className="text-slate-400 text-xs mt-0.5 font-mono">
                            {publishedRoute?.id ? `Route #${publishedRoute.id} · Dispatched` : "Turn-by-Turn Telematics"}
                        </p>
                    </div>

                    <div className="flex items-center gap-1.5 px-2 py-0.5 rounded text-[10px] font-mono font-semibold bg-slate-900 text-slate-300 border border-slate-700">
                        <span className={`w-1.5 h-1.5 rounded-full ${isTourComplete ? "bg-emerald-400" : "bg-blue-400"}`}></span>
                        <span>{isTourComplete ? "Tour Completed" : "Route Active"}</span>
                    </div>
                </div>

                <div className="p-3 space-y-3 flex-1">

                    {/* Error Banner if API fails */}
                    {apiError && (
                        <div className="bg-red-950/80 border border-red-800 p-2.5 rounded text-xs text-red-200 font-mono flex items-center justify-between">
                            <span>⚠️ {apiError}</span>
                            <button
                                onClick={() => setApiError(null)}
                                className="text-red-400 hover:text-white font-bold ml-2 cursor-pointer"
                            >
                                ✕
                            </button>
                        </div>
                    )}

                    {/* ── CURRENT TARGET STOP HERO CARD ── */}
                    {nextPendingStop ? (
                        <div className="bg-slate-950 p-3.5 rounded border border-blue-600/60 space-y-2.5 shadow-lg">
                            <div className="flex items-center justify-between">
                                <span className="text-[10px] font-mono font-bold text-blue-400 uppercase tracking-widest">
                                    Current Target Stop
                                </span>
                                {nextPendingStop.priority === "urgent" && (
                                    <span className="px-1.5 py-0.2 rounded text-[9px] font-mono font-bold bg-red-950 text-red-300 border border-red-800">
                                        URGENT
                                    </span>
                                )}
                            </div>

                            <div>
                                <h2 className="text-base font-bold text-slate-100 leading-tight">
                                    {nextPendingStop.name}
                                </h2>
                                <p className="text-xs font-mono text-slate-400 mt-0.5">
                                    {nextPendingStop.position[0].toFixed(5)}, {nextPendingStop.position[1].toFixed(5)}
                                </p>
                            </div>

                            <div className="flex items-center justify-between pt-1 border-t border-slate-800 text-xs font-mono">
                                <span className="text-slate-300">
                                    Distance: <strong className="text-white">{nextStopDistanceKm !== null ? (nextStopDistanceKm < 1 ? `${Math.round(nextStopDistanceKm * 1000)} m` : `${nextStopDistanceKm.toFixed(2)} km`) : "En Route"}</strong>
                                </span>
                                {nextStopEtaMin !== null && (
                                    <span className="text-slate-400">
                                        ETA: <strong className="text-slate-200">~{nextStopEtaMin} min</strong>
                                    </span>
                                )}
                            </div>

                            <div className="grid grid-cols-2 gap-2 pt-1">
                                <a
                                    href={`https://www.google.com/maps/dir/?api=1&destination=${nextPendingStop.position[0]},${nextPendingStop.position[1]}`}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 hover:text-white text-xs font-semibold rounded border border-slate-700 text-center transition-colors"
                                >
                                    Google Maps ↗
                                </a>

                                <button
                                    type="button"
                                    onClick={() => completeStop(nextPendingStop.id, true)}
                                    className="py-2 bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold rounded transition-colors cursor-pointer text-center"
                                >
                                    Mark Delivered ✓
                                </button>
                            </div>
                        </div>
                    ) : isTourComplete ? (
                        <div className="bg-slate-950 p-4 rounded border border-emerald-800 text-center space-y-1.5 shadow-lg">
                            <span className="text-xs font-mono font-bold text-emerald-400 uppercase tracking-wider block">
                                ✓ Tour Complete
                            </span>
                            <p className="text-xs text-slate-200 font-semibold">
                                {totalCount} / {totalCount} delivery stops completed.
                            </p>
                            <p className="text-[11px] text-slate-400 font-mono">
                                All deliveries saved to database.
                            </p>
                        </div>
                    ) : stops.length === 0 ? (
                        <div className="bg-slate-950 p-4 rounded border border-slate-800 text-center text-xs text-slate-400">
                            No active route published. Dispatch a route from the Dispatcher.
                        </div>
                    ) : null}

                    {/* ── ROUTE PROGRESS BAR ── */}
                    <div className="bg-slate-950 p-3 rounded border border-slate-800 space-y-1.5">
                        <div className="flex items-center justify-between text-xs font-mono">
                            <span className="text-slate-400">Route Progress</span>
                            <span className="font-bold text-slate-200">
                                {completedCount} / {totalCount} Stops ({progressPercent}%)
                            </span>
                        </div>
                        <div className="w-full bg-slate-800 rounded-full h-1.5 overflow-hidden">
                            <div
                                className="bg-emerald-500 h-1.5 rounded-full transition-all duration-300"
                                style={{ width: `${progressPercent}%` }}
                            />
                        </div>
                    </div>

                    {/* ── TELEMETRY & SIMULATION TOOLBAR ── */}
                    <div className="bg-slate-950 p-3 rounded border border-slate-800 space-y-2">
                        <span className="text-[10px] font-mono font-bold text-slate-400 uppercase tracking-wider block">
                            Telemetry & Simulation
                        </span>

                        <div className="grid grid-cols-2 gap-1.5">
                            <button
                                type="button"
                                onClick={isSimulating ? stopSimulation : startSimulation}
                                className={`py-1.5 px-2 rounded text-xs font-semibold font-mono border transition-colors cursor-pointer text-center ${
                                    isSimulating
                                        ? "bg-amber-950 text-amber-300 border-amber-600"
                                        : "bg-slate-900 hover:bg-slate-800 text-slate-200 border-slate-700"
                                }`}
                            >
                                {isSimulating ? "Stop Simulation" : "Simulate Drive"}
                            </button>

                            <button
                                type="button"
                                onClick={isLiveGps ? stopLiveGps : startLiveGps}
                                className={`py-1.5 px-2 rounded text-xs font-semibold font-mono border transition-colors cursor-pointer text-center ${
                                    isLiveGps
                                        ? "bg-emerald-950 text-emerald-300 border-emerald-600 animate-pulse"
                                        : "bg-slate-900 hover:bg-slate-800 text-slate-200 border-slate-700"
                                }`}
                            >
                                {isLiveGps ? "Stop GPS" : "Browser GPS"}
                            </button>
                        </div>

                        <button
                            type="button"
                            onClick={simulateDetour}
                            className="w-full py-1.5 px-2 bg-slate-900 hover:bg-slate-800 text-red-400 hover:text-red-300 text-xs font-mono rounded border border-red-950/80 transition-colors cursor-pointer text-center"
                        >
                            Simulate Route Detour (&gt;500m Off-Route)
                        </button>
                    </div>

                    {/* ── DELIVERY SEQUENCE CHECKLIST ── */}
                    <div className="space-y-1.5">
                        <div className="flex items-center justify-between px-1">
                            <span className="text-[10px] font-mono font-bold text-slate-400 uppercase tracking-wider">
                                Delivery Sequence Checklist
                            </span>
                            <span className="text-[10px] font-mono text-slate-500">
                                {totalCount} Stops
                            </span>
                        </div>

                        <div className="space-y-1">
                            {stops.map((stop, idx) => {
                                const isDone = isStopCompleted(stop.id);
                                const isCurrent = nextPendingStop?.id === stop.id;

                                return (
                                    <div
                                        key={stop.id || idx}
                                        className={`p-2.5 rounded border transition-colors flex items-center justify-between gap-2 ${
                                            isDone
                                                ? "bg-slate-950/60 border-slate-800/80 opacity-70"
                                                : isCurrent
                                                ? "bg-slate-950 border-blue-600/80 shadow-md"
                                                : "bg-slate-950/80 border-slate-800"
                                        }`}
                                    >
                                        <div className="flex items-center gap-2.5 truncate">
                                            {/* Checkbox Icon */}
                                            <button
                                                type="button"
                                                onClick={() => completeStop(stop.id, !isDone)}
                                                className={`w-4 h-4 rounded flex items-center justify-center text-[10px] border transition-colors cursor-pointer flex-shrink-0 ${
                                                    isDone
                                                        ? "bg-emerald-600 border-emerald-500 text-white font-bold"
                                                        : "bg-slate-900 border-slate-700 hover:border-slate-500"
                                                }`}
                                            >
                                                {isDone && "✓"}
                                            </button>

                                            <div className="truncate">
                                                <div className="flex items-center gap-1.5">
                                                    <span className="text-[11px] font-mono text-slate-500">
                                                        {String(idx + 1).padStart(2, "0")}
                                                    </span>
                                                    <span className={`text-xs font-semibold truncate ${
                                                        isDone ? "line-through text-slate-500" : "text-slate-200"
                                                    }`}>
                                                        {stop.name}
                                                    </span>
                                                    {stop.priority === "urgent" && (
                                                        <span className="px-1 py-0.2 rounded text-[8px] font-mono font-bold bg-red-950 text-red-300 border border-red-800 flex-shrink-0">
                                                            URGENT
                                                        </span>
                                                    )}
                                                </div>

                                                <p className="text-[10px] font-mono text-slate-500">
                                                    {stop.position[0].toFixed(4)}, {stop.position[1].toFixed(4)}
                                                </p>
                                            </div>
                                        </div>

                                        <span className={`text-[10px] font-mono font-bold px-1.5 py-0.5 rounded flex-shrink-0 ${
                                            isDone
                                                ? "bg-emerald-950/60 text-emerald-400 border border-emerald-900/80"
                                                : isCurrent
                                                ? "bg-blue-950 text-blue-400 border border-blue-800"
                                                : "text-slate-500"
                                        }`}>
                                            {isDone ? "DELIVERED" : isCurrent ? "CURRENT" : "PENDING"}
                                        </span>
                                    </div>
                                );
                            })}
                        </div>
                    </div>

                </div>

            </aside>

            {/* ── RIGHT MAIN MAP AREA ──────────────────────────────── */}
            <main className={`flex-1 flex flex-col relative h-full overflow-hidden min-w-0 ${
                mobileTab === "checklist" ? "hidden md:flex" : "flex"
            }`}>

                {/* Telemetry HUD Badge (Crisp Data Chip) */}
                <div className="absolute top-3 right-3 z-[999] bg-slate-900/95 border border-slate-700 rounded px-3 py-1.5 shadow-xl text-xs font-mono flex items-center gap-3">
                    <div>
                        <span className="text-slate-400">SPEED: </span>
                        <strong className="text-slate-100">{driverSpeed} km/h</strong>
                    </div>
                    <span className="text-slate-600">|</span>
                    <div>
                        <span className="text-slate-400">HDG: </span>
                        <strong className="text-slate-100">{Math.round(driverHeading)}°</strong>
                    </div>
                    <span className="text-slate-600">|</span>
                    <span className={`font-semibold ${isDeviated ? "text-red-400" : "text-emerald-400"}`}>
                        {isDeviated ? "OFF-ROUTE (>500m DETOUR)" : "ON SCHEDULE"}
                    </span>
                </div>

                {/* Leaflet Map */}
                <MapView
                    stops={stops}
                    depot={depot}
                    isDepotMode={false}
                    selectedPosition={null}
                    onMapClick={() => {}}
                    roadRoutePositions={osrmRoute}
                    routePositions={osrmRoute}
                    driverPosition={driverPosition}
                    driverHeading={driverHeading}
                    completedStopIds={completedIds}
                />

            </main>

        </div>
    );
}

export default Driver;