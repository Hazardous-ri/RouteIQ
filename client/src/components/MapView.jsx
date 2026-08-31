import { useEffect, useRef } from "react";
import {
    MapContainer,
    TileLayer,
    Marker,
    Popup,
    useMapEvents,
    useMap,
    Polyline,
} from "react-leaflet";
import L from "leaflet";

// ─── Custom Depot Icon (Clean Industrial Pin) ──────────────────────────────
const depotIcon = L.divIcon({
    html: `
        <div style="
            background-color: #dc2626;
            width: 32px;
            height: 32px;
            border-radius: 6px;
            border: 2px solid #ffffff;
            display: flex;
            align-items: center;
            justify-content: center;
            font-size: 16px;
            box-shadow: 0 4px 8px rgba(0,0,0,0.4);
            color: #ffffff;
        ">🏭</div>
    `,
    className: "",
    iconSize: [32, 32],
    iconAnchor: [16, 32],
});



// ─── Selected Coordinate Icon (Pending Location Drop) ──────────────────────
const selectedIcon = L.divIcon({
    html: `
        <div style="
            width: 18px;
            height: 18px;
            background: #f59e0b;
            border: 3px solid #ffffff;
            border-radius: 50%;
            box-shadow: 0 0 0 5px rgba(245,158,11,0.25), 0 3px 8px rgba(0,0,0,0.4);
        "></div>
    `,
    className: "",
    iconSize: [18, 18],
    iconAnchor: [9, 9]
});

// ─── Priority-Aware Stop Icon (Clean Numbered Operational Badge) ───────────
const createStopIcon = (index, priority = "standard", isCompleted = false) => {
    if (isCompleted) {
        return L.divIcon({
            html: `
                <div style="
                    background-color: #065f46;
                    color: #ecfdf5;
                    width: 26px;
                    height: 26px;
                    border-radius: 50%;
                    border: 2px solid #10b981;
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    font-size: 12px;
                    font-weight: 800;
                    box-shadow: 0 2px 5px rgba(0,0,0,0.4);
                ">✓</div>
            `,
            className: "",
            iconSize: [26, 26],
            iconAnchor: [13, 13]
        });
    }

    const isUrgent = priority === "urgent";
    const bg = isUrgent ? "#991b1b" : "#1e293b";
    const border = isUrgent ? "#ef4444" : "#3b82f6";
    const textColor = isUrgent ? "#fecaca" : "#ffffff";

    return L.divIcon({
        html: `
            <div style="
                background-color: ${bg};
                color: ${textColor};
                width: 26px;
                height: 26px;
                border-radius: 50%;
                border: 2px solid ${border};
                display: flex;
                align-items: center;
                justify-content: center;
                font-size: 11px;
                font-family: monospace;
                font-weight: 700;
                box-shadow: 0 2px 5px rgba(0,0,0,0.4);
                position: relative;
            ">
                ${index + 1}
                ${isUrgent ? '<span style="position:absolute;top:-4px;right:-4px;width:7px;height:7px;border-radius:50%;background:#ef4444;border:1px solid #ffffff;"></span>' : ''}
            </div>
        `,
        className: "",
        iconSize: [26, 26],
        iconAnchor: [13, 13]
    });
};

// ─── Live Driver Vehicle Icon (Clean Fleet Directional Indicator) ───────────
const createDriverIcon = (heading = 0, isDeviated = false) => L.divIcon({
    html: `
        <div style="
            position: relative;
            width: 38px;
            height: 38px;
            display: flex;
            align-items: center;
            justify-content: center;
        ">
            <div style="
                background-color: ${isDeviated ? "#dc2626" : "#2563eb"};
                color: white;
                width: 32px;
                height: 32px;
                border-radius: 6px;
                border: 2px solid #ffffff;
                display: flex;
                align-items: center;
                justify-content: center;
                font-size: 15px;
                box-shadow: 0 4px 10px rgba(0,0,0,0.45);
                transform: rotate(${heading}deg);
                transition: transform 0.3s ease;
            ">🚚</div>
        </div>
    `,
    className: "",
    iconSize: [38, 38],
    iconAnchor: [19, 19]
});

// ─── AutoBoundsFitter ───────────────────────────────────────────────────────
function AutoBoundsFitter({ stops, depot }) {
    const map = useMap();
    const prevCountRef = useRef(0);

    useEffect(() => {
        const points = [];
        if (depot && Array.isArray(depot)) points.push(depot);
        if (stops && stops.length > 0) {
            stops.forEach((s) => {
                if (s.position && Array.isArray(s.position)) points.push(s.position);
            });
        }

        if (points.length > 0 && points.length !== prevCountRef.current) {
            prevCountRef.current = points.length;
            const bounds = L.latLngBounds(points);
            map.fitBounds(bounds, {
                padding: [40, 40],
                maxZoom: 15,
                animate: true,
                duration: 0.8
            });
        }
    }, [stops, depot, map]);

    return null;
}

// ─── MapCenterer ────────────────────────────────────────────────────────────
function MapCenterer({ position }) {
    const map = useMap();

    useEffect(() => {
        if (position && Array.isArray(position) && position.length === 2) {
            map.flyTo(position, 14, {
                duration: 1.2
            });
        }
    }, [position, map]);

    return null;
}

// ─── MapClickHandler ────────────────────────────────────────────────────────
function MapClickHandler({ onMapClick }) {
    useMapEvents({
        click: onMapClick
    });

    return null;
}

// ─── MapView Component ──────────────────────────────────────────────────────
function MapView({
    stops = [],
    depot = null,
    // eslint-disable-next-line no-unused-vars
    isDepotMode = false,
    onMapClick = () => {},
    selectedPosition = null,
    routePositions = [],
    roadRoutePositions = null,
    driverPosition = null,
    driverHeading = 0,
    isDeviated = false,
    completedStopIds = new Set()
}) {
    // Dynamic initial center computed from depot, first stop, or New Delhi India default
    const initialCenter = depot || (stops.length > 0 ? stops[0].position : [28.6139, 77.2090]);

    // Choose roadRoutePositions if provided, otherwise fallback to routePositions
    const activePolyline = (roadRoutePositions && roadRoutePositions.length > 1)
        ? roadRoutePositions
        : routePositions;

    return (
        <MapContainer
            center={initialCenter}
            zoom={13}
            scrollWheelZoom={true}
            style={{
                height: "100%",
                width: "100%",
                background: "#0f172a"
            }}
        >
            <TileLayer
                url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
                attribution="&copy; OpenStreetMap contributors"
            />

            {/* ── Auto-fit bounds around all markers ── */}
            <AutoBoundsFitter stops={stops} depot={depot} />

            {/* ── Depot marker ── */}
            {depot && (
                <Marker position={depot} icon={depotIcon}>
                    <Popup>
                        <div className="text-xs space-y-1">
                            <div className="flex items-center gap-1 font-bold text-slate-100 uppercase tracking-wide">
                                <span>Depot Hub</span>
                            </div>
                            <p className="font-mono text-slate-400 text-[11px]">
                                {depot[0].toFixed(5)}, {depot[1].toFixed(5)}
                            </p>
                        </div>
                    </Popup>
                </Marker>
            )}

            {/* ── Delivery stop markers ── */}
            {stops.map((stop, idx) => {
                const isStopDone = completedStopIds && (
                    completedStopIds.has(stop.id) ||
                    completedStopIds.has(Number(stop.id)) ||
                    completedStopIds.has(String(stop.id))
                );
                return (
                    <Marker
                        key={stop.id || idx}
                        position={stop.position}
                        icon={createStopIcon(idx, stop.priority, isStopDone)}
                    >
                    <Popup>
                        <div className="text-xs space-y-1">
                            <div className="flex items-center justify-between gap-2">
                                <span className="font-bold text-slate-100">#{idx + 1} {stop.name}</span>
                                {stop.priority === "urgent" && (
                                    <span className="px-1.5 py-0.5 rounded text-[9px] font-bold bg-red-950 text-red-300 border border-red-800">
                                        URGENT
                                    </span>
                                )}
                            </div>
                            <p className="font-mono text-slate-400 text-[11px]">
                                {stop.position[0].toFixed(5)}, {stop.position[1].toFixed(5)}
                            </p>
                        </div>
                    </Popup>
                </Marker>
                );
            })}

            {/* ── "Pending" selected location marker ── */}
            {selectedPosition && (
                <Marker position={selectedPosition} icon={selectedIcon}>
                    <Popup>
                        <div className="text-xs font-semibold text-slate-200">Selected Coordinate</div>
                    </Popup>
                </Marker>
            )}

            {/* ── Road-Network Driving Route Polyline (Following Actual Roads) ── */}
            {activePolyline && activePolyline.length > 1 && (
                <Polyline
                    positions={activePolyline}
                    pathOptions={{ 
                        color: "#2563eb",
                        weight: 4.5, 
                        opacity: 0.9,
                        lineCap: "round",
                        lineJoin: "round"
                    }}
                />
            )}

            {/* ── Live Moving Driver Vehicle Marker ── */}
            {driverPosition && Array.isArray(driverPosition) && driverPosition.length === 2 && (
                <Marker
                    position={driverPosition}
                    icon={createDriverIcon(driverHeading, isDeviated)}
                    zIndexOffset={1000}
                >
                    <Popup>
                        <div className="text-xs space-y-1">
                            <strong className="block text-slate-100 font-bold">Active Fleet Vehicle</strong>
                            <p className={`text-[11px] font-mono font-semibold ${isDeviated ? "text-red-400" : "text-emerald-400"}`}>
                                {isDeviated ? "OFF-ROUTE (>500m DETOUR)" : "ON SCHEDULED ROUTE"}
                            </p>
                            <p className="text-[10px] font-mono text-slate-400">
                                {driverPosition[0].toFixed(5)}, {driverPosition[1].toFixed(5)}
                            </p>
                        </div>
                    </Popup>
                </Marker>
            )}

            {/* ── Map click handler ── */}
            <MapClickHandler onMapClick={onMapClick} />

            {/* ── Smooth center animation ── */}
            <MapCenterer position={selectedPosition} />

        </MapContainer>
    );
}

export default MapView;