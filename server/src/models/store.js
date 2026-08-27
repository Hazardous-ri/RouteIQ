import { INITIAL_STOPS, INITIAL_DEPOT } from "../config/constants.js";

// ─── In-Memory Data Store ──────────────────────────────────────────────────
//
// Centralized state container for delivery stops, depot, published route,
// and real-time driver telemetry with route-scoped progress tracking.
// ───────────────────────────────────────────────────────────────────────────

class MemoryStore {
    constructor() {
        this.stops = [...INITIAL_STOPS];
        this.depot = [...INITIAL_DEPOT];
        this.publishedRoute = null;
        this.routeProgressMap = new Map(); // routeId -> Set<stopId>
        this.driverTelemetry = {
            currentPosition: null,
            heading: 0,
            speed: 0,
            isLive: false,
            isSimulating: false,
            completedIds: [],
            lastUpdated: null
        };
    }

    // Stops
    getStops() {
        return this.stops;
    }

    addStop(stop) {
        this.stops.push(stop);
        return stop;
    }

    deleteStop(id) {
        this.stops = this.stops.filter((s) => s.id !== id);
        return id;
    }

    // Depot
    getDepot() {
        return this.depot;
    }

    setDepot(depot) {
        this.depot = depot;
        return this.depot;
    }

    // Published Route
    getPublishedRoute() {
        if (!this.publishedRoute) return null;
        const routeId = this.publishedRoute.id || "default";
        const completedSet = this.routeProgressMap.get(routeId) || new Set();
        const completedStopIds = Array.from(completedSet);

        const stops = (this.publishedRoute.stops || []).map((s, idx) => ({
            ...s,
            status: completedSet.has(s.id) ? "completed" : "pending",
            sequence: s.sequence || idx + 1
        }));

        return {
            ...this.publishedRoute,
            stops,
            completedStopIds,
            isCompleted: stops.length > 0 && completedStopIds.length >= stops.length
        };
    }

    setPublishedRoute(route) {
        const routeId = route.id || Date.now();
        this.publishedRoute = {
            ...route,
            id: routeId
        };

        // Initialize empty completed set for this new route
        if (!this.routeProgressMap.has(routeId)) {
            this.routeProgressMap.set(routeId, new Set());
        }

        // Reset driver telemetry progress for the new route
        this.driverTelemetry.completedIds = [];
        this.driverTelemetry.currentPosition = null;
        return this.getPublishedRoute();
    }

    // Route Progress
    getRouteProgress(routeId) {
        const route = this.publishedRoute;
        const targetRouteId = routeId ? (Number(routeId) || routeId) : route?.id;
        const completedSet = this.routeProgressMap.get(targetRouteId) || new Set();
        const completedStopIds = Array.from(completedSet);
        const stops = route?.stops || [];

        return {
            routeId: targetRouteId,
            totalStops: stops.length,
            completedCount: completedStopIds.length,
            completedStopIds,
            isCompleted: stops.length > 0 && completedStopIds.length >= stops.length,
            stops: stops.map((s, idx) => ({
                id: s.id,
                name: s.name,
                sequence: s.sequence || idx + 1,
                status: completedSet.has(s.id) ? "completed" : "pending"
            }))
        };
    }

    updateRouteStopCompletion(routeId, stopId, isDone = true) {
        const targetRouteId = routeId ? (Number(routeId) || routeId) : (this.publishedRoute?.id || "default");
        const numericStopId = Number(stopId) || stopId;

        if (!this.routeProgressMap.has(targetRouteId)) {
            this.routeProgressMap.set(targetRouteId, new Set());
        }

        const idSet = this.routeProgressMap.get(targetRouteId);
        if (isDone) {
            idSet.add(numericStopId);
        } else {
            idSet.delete(numericStopId);
        }

        const completedStopIds = Array.from(idSet);
        this.driverTelemetry.completedIds = completedStopIds;

        const totalStops = this.publishedRoute?.stops?.length || 0;
        const isCompleted = totalStops > 0 && completedStopIds.length >= totalStops;

        return {
            routeId: targetRouteId,
            stopId: numericStopId,
            status: isDone ? "completed" : "pending",
            completedAt: isDone ? new Date().toISOString() : null,
            completedStopIds,
            completedCount: completedStopIds.length,
            totalStops,
            isCompleted
        };
    }

    // Driver Telemetry
    getDriverTelemetry() {
        return this.driverTelemetry;
    }

    updateDriverLocation(telemetry) {
        this.driverTelemetry = {
            ...this.driverTelemetry,
            ...telemetry,
            lastUpdated: new Date().toISOString()
        };
        return this.driverTelemetry;
    }

    updateStopCompletion(stopId, isDone = true) {
        const activeRouteId = this.publishedRoute?.id || "default";
        const res = this.updateRouteStopCompletion(activeRouteId, stopId, isDone);
        return res.completedStopIds;
    }

    updateDriverStatus(isLive, isSimulating) {
        this.driverTelemetry.isLive = isLive;
        this.driverTelemetry.isSimulating = isSimulating;
        return this.driverTelemetry;
    }
}

export const store = new MemoryStore();
export default store;
