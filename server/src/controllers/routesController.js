import routeRepository from "../db/repositories/routeRepository.js";

// ─── Routes Controller (Persistent Dispatch & Driver Progress API) ────────

export const getPublishedRoute = async (req, res) => {
    try {
        const route = await routeRepository.getPublished();
        res.json(route || { message: "No active route published" });
    } catch (err) {
        res.status(500).json({ error: "Failed to retrieve published route", details: err.message });
    }
};

export const getRouteProgress = async (req, res) => {
    try {
        const { routeId } = req.params;
        if (!routeId) {
            return res.status(400).json({ error: "Route ID is required" });
        }

        const progress = await routeRepository.getRouteProgress(routeId);
        res.json(progress);
    } catch (err) {
        res.status(500).json({ error: "Failed to retrieve route progress", details: err.message });
    }
};

export const completeRouteStop = async (req, res) => {
    try {
        const { routeId, stopId } = req.params;
        const { isDone = true } = req.body;

        if (!routeId || !stopId) {
            return res.status(400).json({ error: "Route ID and Stop ID are required" });
        }

        const result = await routeRepository.completeStop({
            routeId,
            stopId,
            isDone: isDone !== false,
            driverId: req.user?.id || null
        });

        // Broadcast real-time stop completion event via Socket.IO
        const io = req.app.get("io");
        if (io) {
            io.emit("dispatcher:stop_updated", {
                routeId: result.routeId,
                stopId: result.stopId,
                status: result.status,
                completedAt: result.completedAt,
                completedIds: result.completedStopIds,
                completedCount: result.completedCount,
                totalStops: result.totalStops,
                isCompleted: result.isCompleted
            });
        }

        res.json({
            success: true,
            ...result
        });
    } catch (err) {
        res.status(500).json({ error: "Failed to update stop completion status", details: err.message });
    }
};

export const publishRoute = async (req, res) => {
    try {
        const { depot, stops, osrmRoute, osrmDistance, benchmark } = req.body;
        if (!depot || !stops || !Array.isArray(stops)) {
            return res.status(400).json({ error: "Invalid route publish payload." });
        }

        const routePayload = await routeRepository.publish({
            depot,
            stops,
            osrmRoute: osrmRoute || [],
            osrmDistance: osrmDistance || 0,
            benchmark: benchmark || null,
            createdBy: req.user?.id || null
        });

        // Broadcast to all connected clients via Socket.IO
        const io = req.app.get("io");
        if (io) {
            io.emit("dispatcher:route_published", routePayload);
        }

        res.status(201).json(routePayload);
    } catch (err) {
        res.status(500).json({ error: "Failed to publish route", details: err.message });
    }
};

export default {
    getPublishedRoute,
    getRouteProgress,
    completeRouteStop,
    publishRoute
};
