import { useEffect, useState, useCallback } from "react";
import MapView from "../components/MapView";
import StopList from "../components/StopList";
import AddStopForm from "../components/AddStopForm";
import RouteSummary from "../components/RouteSummary";
import AlgorithmBenchmark from "../components/AlgorithmBenchmark";
import AlgorithmVisualizer from "../components/AlgorithmVisualizer";
import ManifestModal from "../components/ManifestModal";
import { optimizeRouteWithRoadNetwork, optimizeRouteWithBenchmark } from "../utils/optimizeRoute";
import { socket } from "../services/socket";
import {
    fetchStops,
    fetchDepot,
    createStop,
    deleteStop,
    saveBatchStops,
    saveDepot,
    publishRoute
} from "../services/api";
import { checkRouteDeviation } from "../utils/deviation";
import { CITY_PRESETS } from "../data/cityPresets";

// ─── Dispatcher Operations Control Tower (3-Column Architecture) ───────────
function Dispatcher() {
    // ── Form inputs ──────────────────────────────────────────────────────
    const [name, setName] = useState("");
    const [latitude, setLatitude] = useState("");
    const [longitude, setLongitude] = useState("");
    const [priority, setPriority] = useState("standard");
    const [isAddFormOpen, setIsAddFormOpen] = useState(false);

    // ── Stops & Depot (Synced with Backend DB) ────────────────────────────
    const [stops, setStops] = useState(CITY_PRESETS[0].stops);
    const [depot, setDepot] = useState(CITY_PRESETS[0].depot);
    const [selectedCityId, setSelectedCityId] = useState("delhi");

    // ── Modes / UI state ─────────────────────────────────────────────────
    const [isDepotMode, setIsDepotMode] = useState(false);
    const [editingId, setEditingId] = useState(null);
    const [selectedPosition, setSelectedPosition] = useState(null);
    const [mobileTab, setMobileTab] = useState("map"); // "planning" | "map" | "inspector"

    // ── Optimization & Algorithm state ───────────────────────────────────
    const [optimizedStops, setOptimizedStops] = useState([]);
    const [hasOptimized, setHasOptimized] = useState(false);
    const [isOptimizing, setIsOptimizing] = useState(false);
    const [benchmarkData, setBenchmarkData] = useState(null);
    
    // ── Visualizer & Modal state ──────────────────────────────────────────
    const [isVisualizerOpen, setIsVisualizerOpen] = useState(false);
    const [visualizerRoutePositions, setVisualizerRoutePositions] = useState(null);
    const [isManifestModalOpen, setIsManifestModalOpen] = useState(false);

    // ── Road polyline state ───────────────────────────────────────────────
    const [osrmRoute, setOsrmRoute] = useState([]);
    const [osrmDistance, setOsrmDistance] = useState(0);

    // ── Real-Time Driver Telemetry & WebSocket State ──────────────────────
    const [driverTelemetry, setDriverTelemetry] = useState(null);
    const [completedStopIds, setCompletedStopIds] = useState(new Set());
    const [deviationState, setDeviationState] = useState({ isDeviated: false, distanceMeters: 0 });

    // ── Publish state ─────────────────────────────────────────────────────
    const [isPublished, setIsPublished] = useState(false);

    // ── Fetch Initial Data from Backend Database ─────────────────────────
    useEffect(() => {
        async function loadInitialData() {
            try {
                const [dbStops, dbDepot] = await Promise.all([fetchStops(), fetchDepot()]);
                if (dbStops && Array.isArray(dbStops) && dbStops.length > 0) {
                    setStops(dbStops);
                } else {
                    setStops(CITY_PRESETS[0].stops);
                }

                if (dbDepot && Array.isArray(dbDepot) && dbDepot.length === 2) {
                    setDepot(dbDepot);
                } else {
                    setDepot(CITY_PRESETS[0].depot);
                }
            } catch (err) {
                console.warn("Could not load stops/depot from backend database:", err);
                setStops(CITY_PRESETS[0].stops);
                setDepot(CITY_PRESETS[0].depot);
            }
        }

        loadInitialData();
    }, []);

    // ── WebSocket Telemetry & Progress Listeners ───────────────────────────
    useEffect(() => {
        function handleDriverMoved(telemetry) {
            setDriverTelemetry(telemetry);

            if (telemetry?.position && osrmRoute.length > 1) {
                const deviation = checkRouteDeviation(telemetry.position, osrmRoute, 500);
                const isOffRoute = deviation.isDeviated || telemetry.isDeviated;
                setDeviationState({
                    isDeviated: isOffRoute,
                    distanceMeters: isOffRoute ? Math.max(deviation.distanceMeters, 750) : deviation.distanceMeters
                });
            }
        }

        function handleStopUpdated({ completedIds }) {
            if (completedIds) {
                setCompletedStopIds(new Set(completedIds));
            }
        }

        function handleDriverStatus({ isLive, isSimulating }) {
            setDriverTelemetry((prev) => prev ? { ...prev, isLive, isSimulating } : { isLive, isSimulating });
        }

        socket.on("dispatcher:driver_moved", handleDriverMoved);
        socket.on("dispatcher:stop_updated", handleStopUpdated);
        socket.on("dispatcher:driver_status", handleDriverStatus);

        return () => {
            socket.off("dispatcher:driver_moved", handleDriverMoved);
            socket.off("dispatcher:stop_updated", handleStopUpdated);
            socket.off("dispatcher:driver_status", handleDriverStatus);
        };
    }, [osrmRoute]);

    // ── resetRoute ───────────────────────────────────────────────────────
    function resetRoute() {
        setOptimizedStops([]);
        setHasOptimized(false);
        setIsPublished(false);
        setBenchmarkData(null);
        setIsVisualizerOpen(false);
        setVisualizerRoutePositions(null);
        setOsrmRoute([]);
        setOsrmDistance(0);
        setDeviationState({ isDeviated: false, distanceMeters: 0 });
    }

    // ── Indian City Preset Switcher (Saves to DB) ──────────────────────────
    async function handleSelectCityPreset(cityId) {
        setSelectedCityId(cityId);
        const preset = CITY_PRESETS.find((c) => c.id === cityId);
        if (preset) {
            setDepot(preset.depot);
            setStops(preset.stops);
            resetRoute();
            await Promise.all([
                saveDepot(preset.depot),
                saveBatchStops(preset.stops)
            ]);
        }
    }

    // ── Detect User Location (GPS) ─────────────────────────────────────────
    async function handleDetectMyLocation() {
        if (!navigator.geolocation) {
            alert("Geolocation is not supported by your browser.");
            return;
        }

        navigator.geolocation.getCurrentPosition(
            async (pos) => {
                const userPos = [pos.coords.latitude, pos.coords.longitude];
                setDepot(userPos);
                setSelectedPosition(userPos);
                setSelectedCityId("custom");
                resetRoute();
                await saveDepot(userPos);
            },
            (err) => {
                alert(`Could not retrieve location: ${err.message}`);
            },
            { enableHighAccuracy: true }
        );
    }

    // ── Clear All Data ─────────────────────────────────────────────────────
    async function handleClearAll() {
        if (window.confirm("Clear all stops and reset depot?")) {
            setDepot(null);
            setStops([]);
            setSelectedCityId("custom");
            resetRoute();
            await saveBatchStops([]);
        }
    }

    // ── handleMapClick ───────────────────────────────────────────────────
    async function handleMapClick(e) {
        const { lat, lng } = e.latlng;
        if (isDepotMode) {
            const newDepot = [lat, lng];
            setDepot(newDepot);
            setIsDepotMode(false);
            resetRoute();
            await saveDepot(newDepot);
        } else {
            setLatitude(lat.toFixed(6));
            setLongitude(lng.toFixed(6));
            setSelectedPosition([lat, lng]);
            setIsAddFormOpen(true);
        }
    }

    // ── handleAddStop (Direct DB Persistence) ─────────────────────────────
    async function handleAddStop() {
        if (editingId === null) {
            const newStopPayload = {
                name,
                position: [Number(latitude), Number(longitude)],
                priority
            };
            const created = await createStop(newStopPayload);
            setStops((prev) => [...prev, created]);
        } else {
            const updatedStops = stops.map((s) =>
                s.id === editingId
                    ? { id: s.id, name, position: [Number(latitude), Number(longitude)], priority }
                    : s
            );
            setStops(updatedStops);
            await saveBatchStops(updatedStops);
            setEditingId(null);
        }
        setName(""); setLatitude(""); setLongitude(""); setPriority("standard");
        setSelectedPosition(null);
        setIsAddFormOpen(false);
        resetRoute();
    }

    async function handleDeleteStop(id) {
        await deleteStop(id);
        setStops((prev) => prev.filter((s) => s.id !== id));
        resetRoute();
    }

    function handleEditStop(stop) {
        setEditingId(stop.id);
        setName(stop.name);
        setLatitude(stop.position[0]);
        setLongitude(stop.position[1]);
        setPriority(stop.priority || "standard");
        setIsAddFormOpen(true);
    }

    function handleCancelEdit() {
        setEditingId(null);
        setName(""); setLatitude(""); setLongitude(""); setPriority("standard");
        setSelectedPosition(null);
        setIsAddFormOpen(false);
    }

    // ── executeOptimization (Matrix-Driven Road Network NN + 2-Opt) ─────────
    const executeOptimization = useCallback(async (stopsToOptimize, startPoint) => {
        if (!startPoint || stopsToOptimize.length === 0) return;

        setIsOptimizing(true);
        setIsVisualizerOpen(false);
        setVisualizerRoutePositions(null);
        
        try {
            const roadResult = await optimizeRouteWithRoadNetwork(stopsToOptimize, startPoint);
            
            setBenchmarkData(roadResult.benchmark);
            setOptimizedStops(roadResult.orderedStops);
            setOsrmRoute(roadResult.routePositions);
            setOsrmDistance(roadResult.distance);
            
            setHasOptimized(true);
            setIsPublished(false);
            setDeviationState({ isDeviated: false, distanceMeters: 0 });
            
        } catch(err) {
            console.warn("Road network optimization fallback to synchronous solver:", err);
            const benchmark = optimizeRouteWithBenchmark(stopsToOptimize, startPoint);
            setBenchmarkData(benchmark);
            setOptimizedStops(benchmark.finalRoute);
            const returnDepot = depot || startPoint;
            const orderedWaypoints = [startPoint, ...benchmark.finalRoute.map(s => s.position), returnDepot];
            setOsrmRoute(orderedWaypoints);
            setOsrmDistance(benchmark.twoOptDistance);
            setHasOptimized(true);
        } finally {
            setIsOptimizing(false);
        }
    }, [depot]);

    async function handleOptimize() {
        if (!depot) {
            alert("Please set a depot hub first.");
            return;
        }
        if (stops.length === 0) {
            alert("Please add at least one delivery stop.");
            return;
        }
        await executeOptimization(stops, depot);
    }

    // ── One-Click Re-Optimization from Live Driver Location ────────────────
    async function handleReoptimizeFromDriver() {
        if (!driverTelemetry?.position) {
            alert("No live driver position available for re-routing.");
            return;
        }

        const remainingStops = stops.filter(s => !completedStopIds.has(s.id));
        if (remainingStops.length === 0) {
            alert("All stops are already completed.");
            return;
        }

        await executeOptimization(remainingStops, driverTelemetry.position);

        const routePayload = {
            depot: depot,
            stops: remainingStops,
            osrmRoute: osrmRoute,
            osrmDistance: osrmDistance,
            benchmark: benchmarkData,
            publishedAt: new Date().toLocaleString()
        };

        await publishRoute(routePayload);
        setIsPublished(true);
        setDeviationState({ isDeviated: false, distanceMeters: 0 });
    }

    function handleVisualizerStepSelect(step) {
        if (!step || !step.route) return;
        const stepPositions = [depot, ...step.route.map(s => s.position), depot];
        setVisualizerRoutePositions(stepPositions);
    }

    function handleCloseVisualizer() {
        setIsVisualizerOpen(false);
        setVisualizerRoutePositions(null);
    }

    async function handlePublish() {
        if (!hasOptimized) {
            alert("Please optimize the route first before publishing.");
            return;
        }

        const routePayload = {
            depot: depot,
            stops: optimizedStops,
            osrmRoute: osrmRoute,
            osrmDistance: osrmDistance,
            benchmark: benchmarkData,
            publishedAt: new Date().toLocaleString()
        };

        await publishRoute(routePayload);
        setIsPublished(true);
    }

    const activeRoutePositions = visualizerRoutePositions || osrmRoute;
    const completedCount = completedStopIds.size;
    const totalCount = optimizedStops.length || stops.length;

    return (
        <div className="flex flex-col h-[calc(100vh-80px)] overflow-hidden bg-slate-950 text-slate-100 font-sans">

            {/* ── MOBILE / TABLET TAB CONTROLS (< lg screen) ───────── */}
            <div className="lg:hidden flex bg-slate-900 border-b border-slate-800 p-1.5 gap-1.5 flex-shrink-0 z-20">
                <button
                    onClick={() => setMobileTab("planning")}
                    className={`flex-1 py-1.5 rounded text-xs font-semibold transition-colors ${
                        mobileTab === "planning" ? "bg-blue-600 text-white" : "bg-slate-800 text-slate-400"
                    }`}
                >
                    Stops & Inputs ({stops.length})
                </button>
                <button
                    onClick={() => setMobileTab("map")}
                    className={`flex-1 py-1.5 rounded text-xs font-semibold transition-colors ${
                        mobileTab === "map" ? "bg-blue-600 text-white" : "bg-slate-800 text-slate-400"
                    }`}
                >
                    GIS Map
                </button>
                <button
                    onClick={() => setMobileTab("inspector")}
                    className={`flex-1 py-1.5 rounded text-xs font-semibold transition-colors ${
                        mobileTab === "inspector" ? "bg-blue-600 text-white" : "bg-slate-800 text-slate-400"
                    }`}
                >
                    Route Metrics {hasOptimized ? `(${osrmDistance.toFixed(1)} km)` : ""}
                </button>
            </div>

            {/* ── 3-COLUMN DESKTOP CONTROL TOWER LAYOUT ────────────── */}
            <div className="flex-1 flex flex-row overflow-hidden min-h-0">

                {/* ══════════════════════════════════════════════════════
                    LEFT COLUMN: ROUTE PLANNING & STOPS QUEUE
                    ══════════════════════════════════════════════════════ */}
                <aside className={`w-full lg:w-[330px] xl:w-[350px] flex flex-col bg-slate-900 border-r border-slate-800 overflow-y-auto flex-shrink-0 ${
                    mobileTab === "planning" ? "flex" : "hidden lg:flex"
                }`}>

                    {/* Left Header */}
                    <div className="px-3.5 py-2.5 bg-slate-950 border-b border-slate-800 flex items-center justify-between">
                        <span className="text-xs font-bold text-slate-200 uppercase tracking-wider font-mono">
                            Route Planning
                        </span>
                        <div className="flex items-center gap-1.5 text-[11px]">
                            <button
                                onClick={handleDetectMyLocation}
                                className="text-blue-400 hover:text-blue-300 font-medium cursor-pointer"
                                title="Set Depot to Current GPS"
                            >
                                GPS
                            </button>
                            <span className="text-slate-600">•</span>
                            <button
                                onClick={handleClearAll}
                                className="text-slate-400 hover:text-red-400 font-medium cursor-pointer"
                                title="Clear All Stops"
                            >
                                Clear
                            </button>
                        </div>
                    </div>

                    <div className="p-3 space-y-3 flex-1">

                        {/* Zone Presets & Depot Hub */}
                        <div className="bg-slate-950 p-2.5 rounded border border-slate-800 space-y-2">
                            <span className="text-[10px] font-mono font-bold text-slate-400 uppercase tracking-wider block">
                                Zone Presets
                            </span>
                            <div className="grid grid-cols-4 gap-1">
                                {CITY_PRESETS.map((city) => {
                                    const cleanName = city.name.replace(/^[^\w\s]+/u, '').trim().split(" ")[0];
                                    return (
                                        <button
                                            key={city.id}
                                            onClick={() => handleSelectCityPreset(city.id)}
                                            className={`py-1 px-1 text-[11px] font-mono rounded border transition-colors truncate cursor-pointer text-center ${
                                                selectedCityId === city.id
                                                    ? "bg-slate-800 border-blue-500 text-blue-400 font-semibold"
                                                    : "bg-slate-900 border-slate-800 text-slate-400 hover:bg-slate-800 hover:text-slate-200"
                                            }`}
                                        >
                                            {cleanName}
                                        </button>
                                    );
                                })}
                            </div>

                            <div className="flex items-center justify-between pt-1 border-t border-slate-900 text-[11px] font-mono">
                                <span className="text-slate-400">
                                    Hub: {depot ? `${depot[0].toFixed(4)}, ${depot[1].toFixed(4)}` : "Unset"}
                                </span>
                                <button
                                    onClick={() => setIsDepotMode(!isDepotMode)}
                                    className={`px-2 py-0.5 rounded border transition-colors cursor-pointer text-[10px] ${
                                        isDepotMode
                                            ? "bg-amber-950 border-amber-500 text-amber-300 animate-pulse"
                                            : "bg-slate-800 border-slate-700 text-slate-300 hover:bg-slate-700"
                                    }`}
                                >
                                    {isDepotMode ? "Click Map..." : "Set Pin"}
                                </button>
                            </div>
                        </div>

                        {/* Primary Optimize CTA Toolbar */}
                        <div className="space-y-1.5">
                            <button
                                onClick={handleOptimize}
                                disabled={isOptimizing || stops.length === 0}
                                className="w-full py-2.5 bg-blue-600 hover:bg-blue-500 disabled:bg-slate-800 disabled:text-slate-600 disabled:cursor-not-allowed text-white font-bold text-xs rounded transition-colors cursor-pointer flex items-center justify-center gap-2"
                            >
                                <span>{isOptimizing ? "Computing Heuristic Route..." : "Optimize Route (Road Matrix + 2-Opt)"}</span>
                            </button>

                            {hasOptimized && (
                                <button
                                    onClick={handlePublish}
                                    className={`w-full py-2 rounded font-bold text-xs transition-colors cursor-pointer flex items-center justify-center gap-1.5 ${
                                        isPublished ? "bg-emerald-800 text-emerald-100" : "bg-emerald-600 hover:bg-emerald-500 text-white"
                                    }`}
                                >
                                    <span>{isPublished ? "✓ Route Published to DB" : "Publish Route to DB & Fleet"}</span>
                                </button>
                            )}

                            <div className="flex gap-1.5 pt-0.5">
                                <button
                                    onClick={() => setIsAddFormOpen(!isAddFormOpen)}
                                    className="flex-1 py-1 text-[11px] font-medium bg-slate-800 hover:bg-slate-700 text-slate-300 rounded border border-slate-700 transition-colors cursor-pointer text-center"
                                >
                                    {isAddFormOpen ? "Close Form" : "+ Add Stop"}
                                </button>

                                <button
                                    onClick={() => setIsManifestModalOpen(true)}
                                    disabled={stops.length === 0}
                                    className="flex-1 py-1 text-[11px] font-medium bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-slate-300 rounded border border-slate-700 transition-colors cursor-pointer text-center"
                                >
                                    Manifest (CSV)
                                </button>

                                <button
                                    onClick={resetRoute}
                                    disabled={!hasOptimized}
                                    className="px-2.5 py-1 text-[11px] font-medium bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-slate-300 rounded border border-slate-700 transition-colors cursor-pointer text-center"
                                    title="Reset Optimization"
                                >
                                    Reset
                                </button>
                            </div>
                        </div>

                        {/* Collapsible Stop Creator Form */}
                        {isAddFormOpen && (
                            <AddStopForm
                                name={name}
                                setName={setName}
                                latitude={latitude}
                                setLatitude={setLatitude}
                                longitude={longitude}
                                setLongitude={setLongitude}
                                priority={priority}
                                setPriority={setPriority}
                                editingId={editingId}
                                onAddStop={handleAddStop}
                                onCancelEdit={handleCancelEdit}
                            />
                        )}

                        {/* Stop Queue List */}
                        <StopList
                            stops={stops}
                            onEdit={handleEditStop}
                            onDelete={handleDeleteStop}
                            onEditStop={handleEditStop}
                            onDeleteStop={handleDeleteStop}
                        />

                    </div>

                </aside>

                {/* ══════════════════════════════════════════════════════
                    CENTER COLUMN: PRIMARY GIS MAP VIEW (~55-60% WIDTH)
                    ══════════════════════════════════════════════════════ */}
                <main className={`flex-1 flex flex-col relative min-w-0 h-full overflow-hidden ${
                    mobileTab === "map" ? "flex" : "hidden lg:flex"
                }`}>

                    {/* Live Deviation Alert Banner */}
                    {deviationState.isDeviated && (
                        <div className="absolute top-3 left-3 right-3 z-[1000] bg-slate-900 border border-red-500 rounded p-2 shadow-xl flex items-center justify-between gap-2 text-xs text-slate-100 font-mono">
                            <div className="flex items-center gap-1.5 truncate">
                                <span className="text-red-400 font-bold">⚠️ VEHICLE DETOUR:</span>
                                <span className="text-slate-300 truncate">Driver is ~{Math.round(deviationState.distanceMeters)}m off scheduled road path.</span>
                            </div>

                            <button
                                onClick={handleReoptimizeFromDriver}
                                className="px-2.5 py-1 bg-red-600 hover:bg-red-500 text-white font-sans font-semibold rounded text-xs transition-colors cursor-pointer flex-shrink-0"
                            >
                                Re-Route from Vehicle
                            </button>
                        </div>
                    )}

                    {/* Leaflet Map Canvas */}
                    <MapView
                        stops={hasOptimized ? optimizedStops : stops}
                        depot={depot}
                        isDepotMode={isDepotMode}
                        selectedPosition={selectedPosition}
                        onMapClick={handleMapClick}
                        roadRoutePositions={activeRoutePositions}
                        routePositions={activeRoutePositions}
                        driverPosition={driverTelemetry?.position || null}
                        driverHeading={driverTelemetry?.heading || 0}
                        completedStopIds={completedStopIds}
                    />

                </main>

                {/* ══════════════════════════════════════════════════════
                    RIGHT COLUMN: ROUTE SUMMARY, BENCHMARK & EXECUTION
                    ══════════════════════════════════════════════════════ */}
                <aside className={`w-full lg:w-[330px] xl:w-[350px] flex flex-col bg-slate-900 border-l border-slate-800 overflow-y-auto flex-shrink-0 ${
                    mobileTab === "inspector" ? "flex" : "hidden lg:flex"
                }`}>

                    {/* Right Header */}
                    <div className="px-3.5 py-2.5 bg-slate-950 border-b border-slate-800 flex items-center justify-between">
                        <span className="text-xs font-bold text-slate-200 uppercase tracking-wider font-mono">
                            Route Analytics & Execution
                        </span>
                        <span className="text-[10px] font-mono text-slate-400">
                            {hasOptimized ? "2-Opt Heuristic" : "Standby"}
                        </span>
                    </div>

                    <div className="p-3 space-y-3 flex-1">

                        {/* Dispatch & Telemetry Status */}
                        <div className="bg-slate-950 p-2.5 rounded border border-slate-800 space-y-2">
                            <div className="flex items-center justify-between">
                                <span className="text-[10px] font-mono font-bold text-slate-400 uppercase tracking-wider">
                                    Fleet Telemetry
                                </span>
                                <span className={`px-1.5 py-0.2 rounded text-[9px] font-mono font-bold ${
                                    isPublished ? "bg-emerald-950 text-emerald-400 border border-emerald-800" : "bg-slate-800 text-slate-400"
                                }`}>
                                    {isPublished ? "ACTIVE ROUTE" : "UNASSIGNED"}
                                </span>
                            </div>

                            <p className="text-xs text-slate-300">
                                {driverTelemetry?.isLive
                                    ? "🟢 Driver transmitting live GPS coordinates."
                                    : driverTelemetry?.isSimulating
                                    ? "⚡ Drive simulation currently running."
                                    : isPublished
                                    ? "🟡 Route published. Awaiting driver check-in."
                                    : "Route ready for optimization & assignment."}
                            </p>

                            <div className="flex items-center justify-between text-[11px] font-mono text-slate-400 pt-1 border-t border-slate-900">
                                <span>Progress: {completedCount} / {totalCount} stops</span>
                                <span>{totalCount > 0 ? Math.round((completedCount / totalCount) * 100) : 0}%</span>
                            </div>

                            <div className="grid grid-cols-2 gap-1.5 pt-1">
                                <button
                                    type="button"
                                    onClick={() => { window.location.href = "/driver"; }}
                                    className="py-1.5 px-2 bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold rounded text-center transition-colors cursor-pointer"
                                >
                                    Open Driver View →
                                </button>
                                <button
                                    type="button"
                                    onClick={() => { window.open("/driver", "_blank"); }}
                                    className="py-1.5 px-2 bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-mono rounded border border-slate-700 text-center transition-colors cursor-pointer"
                                >
                                    ↗ New Tab
                                </button>
                            </div>
                        </div>

                        {/* Route Summary KPI Card */}
                        {hasOptimized ? (
                            <RouteSummary
                                stops={hasOptimized ? optimizedStops : stops}
                                depot={depot}
                                hasOptimized={hasOptimized}
                                osrmDistance={osrmDistance}
                                benchmarkData={benchmarkData}
                            />
                        ) : (
                            <div className="bg-slate-950 p-3 rounded border border-slate-800 text-center text-xs text-slate-400 font-mono space-y-1">
                                <span className="text-slate-500 block text-[10px]">ROUTE SUMMARY</span>
                                <p>Click "Optimize Route" to compute the minimum-distance delivery sequence.</p>
                            </div>
                        )}

                        {/* Algorithm Comparison & Analytics */}
                        {hasOptimized && benchmarkData && (
                            <AlgorithmBenchmark
                                benchmarkData={benchmarkData}
                                onOpenVisualizer={() => setIsVisualizerOpen(true)}
                            />
                        )}

                        {/* Sequenced Itinerary List */}
                        {hasOptimized && optimizedStops.length > 0 && (
                            <div className="bg-slate-950 p-2.5 rounded border border-slate-800 space-y-2">
                                <div className="flex items-center justify-between text-[10px] font-mono text-slate-400 uppercase tracking-wider">
                                    <span>Sequenced Tour ({optimizedStops.length} Stops)</span>
                                </div>

                                <div className="space-y-1 max-h-52 overflow-y-auto pr-1 text-xs font-mono">
                                    {optimizedStops.map((stop, idx) => {
                                        const isDone = completedStopIds.has(stop.id);
                                        return (
                                            <div
                                                key={stop.id || idx}
                                                className="flex items-center justify-between py-1 px-2 rounded bg-slate-900/60 border border-slate-800/60 text-slate-300"
                                            >
                                                <div className="flex items-center gap-1.5 truncate">
                                                    <span className="text-blue-400 font-bold">{String(idx + 1).padStart(2, "0")}</span>
                                                    <span className={`truncate ${isDone ? "line-through text-slate-500" : "text-slate-200 font-medium"}`}>{stop.name}</span>
                                                </div>
                                                <span className={`text-[10px] font-bold ${isDone ? "text-emerald-400" : "text-slate-500"}`}>
                                                    {isDone ? "DONE" : "PENDING"}
                                                </span>
                                            </div>
                                        );
                                    })}
                                </div>
                            </div>
                        )}

                    </div>

                </aside>

            </div>

            {/* ── 2-OPT STEP VISUALIZER MODAL ─────────────────────────────── */}
            <AlgorithmVisualizer
                isOpen={isVisualizerOpen}
                onClose={handleCloseVisualizer}
                steps={benchmarkData?.steps || []}
                depot={depot}
                onSelectStep={handleVisualizerStepSelect}
            />

            {/* ── DELIVERY MANIFEST MODAL ───────────────────────────────── */}
            <ManifestModal
                isOpen={isManifestModalOpen}
                onClose={() => setIsManifestModalOpen(false)}
                stops={hasOptimized ? optimizedStops : stops}
                depot={depot}
                totalDistance={osrmDistance || benchmarkData?.twoOptDistance || 0}
                benchmarkData={benchmarkData}
                completedIds={completedStopIds}
            />

        </div>
    );
}

export default Dispatcher;