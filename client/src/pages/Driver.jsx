import { useState, useEffect, useRef, useCallback, useMemo } from "react";
import MapView from "../components/MapView";
import { socket } from "../services/socket";
import { fetchPublishedRoute } from "../services/api";
import { getDrivingRoute } from "../services/osrm";
import calculateDistance from "../utils/distance";

// ─── Driver Console Page (Mobile-First Operational Telematics) ─────────────
const EMPTY_ARRAY = [];

function Driver() {
    // ── Published Route State ──────────────────────────────────────────────
    const [publishedRoute, setPublishedRoute] = useState(null);
    const [isLoadingRoute, setIsLoadingRoute] = useState(true);

    // ── Driver Progress ───────────────────────────────────────────────────
    const [completedIds, setCompletedIds] = useState(() => new Set());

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

    // ── 1. Fetch Active Route from Backend DB on Mount ────────────────────
    useEffect(() => {
        let isMounted = true;

        async function loadActiveRoute() {
            try {
                const dbRoute = await fetchPublishedRoute();
                if (!isMounted) return;

                if (dbRoute && dbRoute.stops && dbRoute.stops.length > 0) {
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
                    if (isMounted) {
                        setPublishedRoute(dbRoute);
                        if (dbRoute.depot) {
                            setDriverPosition(dbRoute.depot);
                        }
                    }
                }
            } catch (err) {
                console.warn("Could not fetch published route:", err);
            } finally {
                if (isMounted) {
                    setIsLoadingRoute(false);
                }
            }
        }

        loadActiveRoute();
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
                setCompletedIds(new Set());
                if (newRoute.depot) {
                    setDriverPosition(newRoute.depot);
                }
            }
        }

        socket.on("dispatcher:route_published", handleNewRoute);
        return () => socket.off("dispatcher:route_published", handleNewRoute);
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

    // ── Toggle Stop Done ──────────────────────────────────────────────────
    const toggleStopDone = useCallback((stopId) => {
        setCompletedIds((prevCompleted) => {
            const newCompleted = new Set(prevCompleted);
            const isDone = !newCompleted.has(stopId);

            if (isDone) {
                newCompleted.add(stopId);
            } else {
                newCompleted.delete(stopId);
            }

            socket.emit("driver:stop_completed", {
                stopId,
                isDone,
                completedIds: Array.from(newCompleted)
            });

            return newCompleted;
        });
    }, []);

    // ── Auto-Arrival Proximity Detection (250m Radius) ────────────────────
    const checkAutoArrival = useCallback((currentPos) => {
        const route = publishedRouteRef.current;
        if (!route?.stops || !currentPos) return;

        const ARRIVAL_RADIUS_KM = 0.25; // 250m

        route.stops.forEach((stop) => {
            if (!completedIdsRef.current.has(stop.id)) {
                const distKm = calculateDistance(currentPos, stop.position);
                if (distKm <= ARRIVAL_RADIUS_KM) {
                    toggleStopDone(stop.id);
                }
            }
        });
    }, [toggleStopDone]);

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
            simulationIndexRef.current += 1;

            if (simulationIndexRef.current >= polyline.length) {
                stopSimulation();
                return;
            }

            const prevPos = polyline[simulationIndexRef.current - 1];
            const currPos = polyline[simulationIndexRef.current];
            const heading = computeHeading(prevPos, currPos);
            const speed = Math.floor(28 + Math.random() * 15); // 28-43 km/h

            broadcastTelemetry(currPos, heading, speed, false);
            checkAutoArrival(currPos);

        }, 600);
    }, [broadcastTelemetry, checkAutoArrival, stopSimulation]);

    // ── HTML5 Geolocation (Real GPS Tracking) ──────────────────────────────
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

        let lastPos = null;

        geoWatchIdRef.current = navigator.geolocation.watchPosition(
            (pos) => {
                const currPos = [pos.coords.latitude, pos.coords.longitude];
                const heading = pos.coords.heading || (lastPos ? computeHeading(lastPos, currPos) : 0);
                const speed = pos.coords.speed ? Math.round(pos.coords.speed * 3.6) : 0;

                lastPos = currPos;
                broadcastTelemetry(currPos, heading, speed, false);
                checkAutoArrival(currPos);
            },
            (err) => {
                alert(`GPS Tracking Error: ${err.message}`);
                stopLiveGps();
            },
            {
                enableHighAccuracy: true,
                maximumAge: 1000,
                timeout: 5000
            }
        );
    }, [stopSimulation, stopLiveGps, broadcastTelemetry, checkAutoArrival]);

    function handleTriggerDeviation() {
        if (!driverPosition) {
            alert("No vehicle location to deviate.");
            return;
        }
        const detourPos = [driverPosition[0] + 0.009, driverPosition[1] + 0.009];
        broadcastTelemetry(detourPos, driverHeading, 35, true);
    }

    useEffect(() => {
        return () => {
            if (simulationTimerRef.current) clearInterval(simulationTimerRef.current);
            if (geoWatchIdRef.current !== null) navigator.geolocation.clearWatch(geoWatchIdRef.current);
        };
    }, []);

    // ── Derived View Metrics ───────────────────────────────────────────────
    const stops = useMemo(() => publishedRoute?.stops || EMPTY_ARRAY, [publishedRoute]);
    const depot = useMemo(() => publishedRoute?.depot || null, [publishedRoute]);
    const osrmRoute = useMemo(() => publishedRoute?.osrmRoute || EMPTY_ARRAY, [publishedRoute]);

    const completedCount = completedIds.size;
    const totalCount = stops.length;
    const progressPercent = totalCount > 0 ? Math.round((completedCount / totalCount) * 100) : 0;

    const nextPendingStop = useMemo(
        () => stops.find((s) => !completedIds.has(s.id)),
        [stops, completedIds]
    );

    const nextStopDistanceKm = (nextPendingStop && driverPosition)
        ? Math.round(calculateDistance(driverPosition, nextPendingStop.position) * 100) / 100
        : null;

    const nextStopEtaMin = nextStopDistanceKm !== null
        ? Math.max(1, Math.round(nextStopDistanceKm * 2))
        : null;

    if (isLoadingRoute) {
        return (
            <div className="flex items-center justify-center h-[calc(100vh-53px)] bg-slate-950 text-slate-100">
                <div className="flex flex-col items-center gap-2 font-mono text-xs text-slate-400">
                    <div className="w-6 h-6 border-2 border-blue-500 border-t-transparent rounded-full animate-spin" />
                    <p>Loading assigned route...</p>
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
                        <p className="text-slate-400 text-xs mt-0.5">
                            Turn-by-Turn Telematics & Verification
                        </p>
                    </div>

                    <div className="flex items-center gap-1.5 px-2 py-0.5 rounded text-[10px] font-mono font-semibold bg-slate-900 text-slate-300 border border-slate-700">
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-400"></span>
                        <span>Route Active</span>
                    </div>
                </div>

                <div className="p-3 space-y-3 flex-1">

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
                                    Distance: <strong className="text-white">{nextStopDistanceKm !== null ? `${nextStopDistanceKm} km` : "En Route"}</strong>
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
                                    onClick={() => toggleStopDone(nextPendingStop.id)}
                                    className="py-2 bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold rounded transition-colors cursor-pointer text-center"
                                >
                                    Mark Delivered ✓
                                </button>
                            </div>
                        </div>
                    ) : stops.length > 0 ? (
                        <div className="bg-slate-950 p-4 rounded border border-emerald-800 text-center space-y-1">
                            <span className="text-xs font-mono font-bold text-emerald-400 uppercase tracking-wider block">
                                ✓ Tour Complete
                            </span>
                            <p className="text-xs text-slate-300">
                                All {stops.length} assigned delivery stops have been completed.
                            </p>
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
                                disabled={!publishedRoute}
                                className={`py-1.5 px-2 text-xs font-semibold rounded border transition-colors cursor-pointer text-center ${
                                    isSimulating
                                        ? "bg-amber-950 border-amber-500 text-amber-300"
                                        : "bg-slate-900 border-slate-700 text-slate-300 hover:bg-slate-800 hover:text-white"
                                }`}
                            >
                                {isSimulating ? "Stop Simulation" : "Simulate Drive"}
                            </button>

                            <button
                                type="button"
                                onClick={isLiveGps ? stopLiveGps : startLiveGps}
                                className={`py-1.5 px-2 text-xs font-semibold rounded border transition-colors cursor-pointer text-center ${
                                    isLiveGps
                                        ? "bg-emerald-950 border-emerald-500 text-emerald-300"
                                        : "bg-slate-900 border-slate-700 text-slate-300 hover:bg-slate-800 hover:text-white"
                                }`}
                            >
                                {isLiveGps ? "Stop Real GPS" : "Browser GPS"}
                            </button>
                        </div>

                        {driverPosition && (
                            <button
                                type="button"
                                onClick={handleTriggerDeviation}
                                className="w-full py-1 text-[11px] font-mono text-red-400 hover:text-red-300 bg-red-950/40 hover:bg-red-950/70 rounded border border-red-900/60 transition-colors cursor-pointer text-center"
                            >
                                Simulate Route Detour (&gt;500m Off-Route)
                            </button>
                        )}
                    </div>

                    {/* ── DELIVERY SEQUENCE CHECKLIST ── */}
                    <div className="space-y-1.5">
                        <div className="flex items-center justify-between px-1 text-[11px] font-mono text-slate-400 uppercase tracking-wider">
                            <span>Delivery Sequence Checklist</span>
                            <span>{stops.length} Stops</span>
                        </div>

                        {stops.length === 0 ? (
                            <div className="p-4 bg-slate-950 rounded border border-slate-800 text-center">
                                <p className="text-xs text-slate-400">No active delivery route assigned.</p>
                            </div>
                        ) : (
                            <div className="space-y-1">
                                {stops.map((stop, index) => {
                                    const isDone = completedIds.has(stop.id);
                                    const isNext = !isDone && nextPendingStop?.id === stop.id;
                                    const seqNum = String(index + 1).padStart(2, "0");

                                    return (
                                        <div
                                            key={stop.id || index}
                                            className={`flex items-center justify-between gap-2 p-2 rounded border transition-colors ${
                                                isDone
                                                    ? "bg-slate-950/60 border-slate-900 opacity-60"
                                                    : isNext
                                                    ? "bg-slate-900 border-blue-500"
                                                    : "bg-slate-950 border-slate-800"
                                            }`}
                                        >
                                            <div className="flex items-center gap-2.5 min-w-0">
                                                <button
                                                    type="button"
                                                    onClick={() => toggleStopDone(stop.id)}
                                                    className={`w-5 h-5 rounded border flex items-center justify-center font-mono text-xs transition-colors cursor-pointer flex-shrink-0 ${
                                                        isDone
                                                            ? "bg-emerald-600 border-emerald-500 text-white"
                                                            : "bg-slate-900 border-slate-700 text-transparent hover:border-slate-500"
                                                    }`}
                                                >
                                                    ✓
                                                </button>

                                                <div className="min-w-0">
                                                    <div className="flex items-center gap-1.5">
                                                        <span className="font-mono text-[10px] text-slate-500">{seqNum}</span>
                                                        <span className={`text-xs font-semibold truncate ${isDone ? "line-through text-slate-500" : "text-slate-200"}`}>
                                                            {stop.name}
                                                        </span>
                                                        {stop.priority === "urgent" && (
                                                            <span className="text-[9px] font-mono font-bold text-red-400 bg-red-950 px-1 py-0.2 rounded border border-red-900">
                                                                URGENT
                                                            </span>
                                                        )}
                                                    </div>
                                                    <p className="text-[10px] font-mono text-slate-500">
                                                        {stop.position[0].toFixed(4)}, {stop.position[1].toFixed(4)}
                                                    </p>
                                                </div>
                                            </div>

                                            <span className={`text-[10px] font-mono font-semibold ${
                                                isDone
                                                    ? "text-emerald-400"
                                                    : isNext
                                                    ? "text-blue-400"
                                                    : "text-slate-500"
                                            }`}>
                                                {isDone ? "DELIVERED" : isNext ? "CURRENT" : "PENDING"}
                                            </span>
                                        </div>
                                    );
                                })}
                            </div>
                        )}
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
                    roadRoutePositions={osrmRoute}
                    routePositions={osrmRoute}
                    driverPosition={driverPosition}
                    driverHeading={driverHeading}
                    isDeviated={isDeviated}
                    completedStopIds={completedIds}
                />

            </main>

        </div>
    );
}

export default Driver;