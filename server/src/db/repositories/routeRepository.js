import { query, isDbConnected, getPool } from "../connection.js";
import { store } from "../../models/store.js";

// ─── Route Repository (Resilient PostgreSQL + MemoryStore Access) ──────────

export const routeRepository = {
    async getPublished() {
        if (isDbConnected()) {
            try {
                const routeRes = await query(
                    `SELECT r.*, d.latitude as depot_lat, d.longitude as depot_lng
                     FROM routes r
                     LEFT JOIN depots d ON r.depot_id = d.id
                     WHERE r.status IN ('published', 'in_progress', 'assigned', 'completed')
                     ORDER BY r.id DESC LIMIT 1`
                );

                if (routeRes.rows.length > 0) {
                    const r = routeRes.rows[0];

                    // Fetch ordered stops from route_stops join table with completion status
                    const stopsRes = await query(
                        `SELECT s.id, s.name, s.latitude, s.longitude, s.priority, rs.sequence, rs.status as stop_status, rs.completed_at
                         FROM route_stops rs
                         JOIN stops s ON rs.stop_id = s.id
                         WHERE rs.route_id = $1
                         ORDER BY rs.sequence ASC`,
                        [r.id]
                    );

                    const completedStopIds = [];
                    const stops = stopsRes.rows.map(row => {
                        const isCompleted = row.stop_status === "completed";
                        if (isCompleted) {
                            completedStopIds.push(row.id);
                        }
                        return {
                            id: row.id,
                            name: row.name,
                            position: [row.latitude, row.longitude],
                            priority: row.priority,
                            status: row.stop_status,
                            completedAt: row.completed_at ? new Date(row.completed_at).toISOString() : null,
                            sequence: row.sequence
                        };
                    });

                    const isAllCompleted = stops.length > 0 && completedStopIds.length >= stops.length;

                    return {
                        id: r.id,
                        depot: [r.depot_lat, r.depot_lng],
                        stops,
                        completedStopIds,
                        isCompleted: isAllCompleted,
                        osrmRoute: [],
                        osrmDistance: r.total_distance,
                        benchmark: {
                            savingsPercent: r.savings_percent,
                            twoOptDistance: r.total_distance,
                            naiveDistance: r.naive_distance
                        },
                        publishedAt: r.published_at ? new Date(r.published_at).toLocaleString() : null
                    };
                }
            } catch (err) {
                console.warn("DB getPublished error, falling back to MemoryStore:", err?.message);
            }
        }

        return store.getPublishedRoute();
    },

    async getRouteProgress(routeId) {
        const targetRouteId = routeId ? (Number(routeId) || routeId) : (store.getPublishedRoute()?.id || "default");

        if (isDbConnected() && typeof targetRouteId === "number" && targetRouteId > 0 && targetRouteId <= 2147483647) {
            try {
                const stopsRes = await query(
                    `SELECT s.id, s.name, rs.sequence, rs.status as stop_status, rs.completed_at
                     FROM route_stops rs
                     JOIN stops s ON rs.stop_id = s.id
                     WHERE rs.route_id = $1
                     ORDER BY rs.sequence ASC`,
                    [targetRouteId]
                );

                if (stopsRes.rows.length > 0) {
                    const completedStopIds = [];
                    const stops = stopsRes.rows.map(row => {
                        const isCompleted = row.stop_status === "completed";
                        if (isCompleted) {
                            completedStopIds.push(row.id);
                        }
                        return {
                            id: row.id,
                            name: row.name,
                            sequence: row.sequence,
                            status: row.stop_status,
                            completedAt: row.completed_at ? new Date(row.completed_at).toISOString() : null
                        };
                    });

                    return {
                        routeId: targetRouteId,
                        totalStops: stops.length,
                        completedCount: completedStopIds.length,
                        completedStopIds,
                        isCompleted: stops.length > 0 && completedStopIds.length >= stops.length,
                        stops
                    };
                }
            } catch (err) {
                console.warn("DB getRouteProgress error, falling back to MemoryStore:", err?.message);
            }
        }

        return store.getRouteProgress(targetRouteId);
    },

    async completeStop({ routeId, stopId, isDone = true, driverId = null }) {
        const targetRouteId = routeId ? (Number(routeId) || routeId) : (store.getPublishedRoute()?.id || "default");
        const targetStopId = stopId ? (Number(stopId) || stopId) : stopId;

        if (isDbConnected() && typeof targetRouteId === "number" && targetRouteId > 0 && targetRouteId <= 2147483647) {
            try {
                const status = isDone ? "completed" : "pending";
                const completedAt = isDone ? new Date() : null;

                // 1. Update route_stops table idempotently
                const updateRes = await query(
                    `UPDATE route_stops
                     SET status = $1, completed_at = $2
                     WHERE route_id = $3 AND stop_id = $4
                     RETURNING *`,
                    [status, completedAt, targetRouteId, targetStopId]
                );

                // Also update the master stops table status for consistency
                await query(
                    `UPDATE stops SET status = $1 WHERE id = $2`,
                    [status, targetStopId]
                ).catch(() => {});

                if (updateRes.rows.length === 0) {
                    // If stop wasn't attached to route, try to find and attach
                    const checkStop = await query("SELECT id FROM stops WHERE id = $1", [targetStopId]).catch(() => ({ rows: [] }));
                    if (checkStop.rows.length > 0) {
                        await query(
                            `INSERT INTO route_stops (route_id, stop_id, sequence, status, completed_at)
                             VALUES ($1, $2, (SELECT COALESCE(MAX(sequence), 0) + 1 FROM route_stops WHERE route_id = $1), $3, $4)
                             ON CONFLICT (route_id, stop_id) DO UPDATE SET status = EXCLUDED.status, completed_at = EXCLUDED.completed_at`,
                            [targetRouteId, targetStopId, status, completedAt]
                        );
                    }
                }

                // 2. Fetch full updated progress for this route
                const progress = await this.getRouteProgress(targetRouteId);

                // 3. If all stops completed, update overall route status to completed
                if (progress.isCompleted) {
                    await query(
                        `UPDATE routes SET status = 'completed' WHERE id = $1`,
                        [targetRouteId]
                    );
                } else {
                    await query(
                        `UPDATE routes SET status = 'in_progress' WHERE id = $1 AND status = 'published'`,
                        [targetRouteId]
                    );
                }

                // Also keep in-memory store synchronized
                store.updateRouteStopCompletion(targetRouteId, targetStopId, isDone);

                return {
                    routeId: targetRouteId,
                    stopId: targetStopId,
                    status,
                    completedAt: completedAt ? completedAt.toISOString() : null,
                    completedStopIds: progress.completedStopIds,
                    completedCount: progress.completedCount,
                    totalStops: progress.totalStops,
                    isCompleted: progress.isCompleted
                };
            } catch (err) {
                console.warn("DB completeStop error, falling back to MemoryStore:", err?.message);
            }
        }

        // Always update MemoryStore as resilient fallback
        return store.updateRouteStopCompletion(targetRouteId, targetStopId, isDone);
    },

    async publish({ depot, stops, osrmRoute = [], osrmDistance = 0, benchmark = null, createdBy = null }) {
        if (isDbConnected()) {
            const pool = getPool();
            let client = null;
            try {
                client = await pool.connect();
                await client.query("BEGIN");

                // 1. Ensure/Insert depot record
                const depotRes = await client.query(
                    `INSERT INTO depots (name, latitude, longitude, created_by)
                     VALUES ('Active Dispatch Depot', $1, $2, $3)
                     RETURNING id`,
                    [depot[0], depot[1], createdBy]
                );
                const depotId = depotRes.rows[0].id;

                // 2. Insert route record
                const naiveDist = benchmark?.naiveDistance || osrmDistance;
                const savingsPct = benchmark?.savingsPercent || 0;

                const routeRes = await client.query(
                    `INSERT INTO routes (depot_id, status, total_distance, naive_distance, savings_percent, created_by, published_at)
                     VALUES ($1, 'published', $2, $3, $4, $5, NOW())
                     RETURNING *`,
                    [depotId, osrmDistance, naiveDist, savingsPct, createdBy]
                );
                const routeId = routeRes.rows[0].id;

                // 3. Upsert stops and populate route_stops with explicit sequence
                const formattedStops = [];
                for (let i = 0; i < stops.length; i++) {
                    const s = stops[i];
                    let stopId = typeof s.id === "number" && s.id > 0 && s.id <= 2147483647 ? s.id : null;

                    if (stopId) {
                        const existingStop = await client.query("SELECT id FROM stops WHERE id = $1", [stopId]);
                        if (existingStop.rows.length === 0) {
                            stopId = null;
                        }
                    }

                    // If not found by ID, look up by name or coordinates to reuse existing record
                    if (!stopId) {
                        const matchQuery = await client.query(
                            `SELECT id FROM stops 
                             WHERE name = $1 OR (ABS(latitude - $2) < 0.0001 AND ABS(longitude - $3) < 0.0001)
                             ORDER BY id ASC LIMIT 1`,
                            [s.name, s.position[0], s.position[1]]
                        );
                        if (matchQuery.rows.length > 0) {
                            stopId = matchQuery.rows[0].id;
                        }
                    }

                    // If genuinely new, insert into stops
                    if (!stopId) {
                        const insertStop = await client.query(
                            `INSERT INTO stops (name, latitude, longitude, priority, created_by)
                             VALUES ($1, $2, $3, $4, $5)
                             RETURNING id`,
                            [s.name || `Stop ${i + 1}`, s.position[0], s.position[1], s.priority || 'standard', createdBy]
                        );
                        stopId = insertStop.rows[0].id;
                    }

                    // Insert into route_stops (all new stops start as 'pending')
                    await client.query(
                        `INSERT INTO route_stops (route_id, stop_id, sequence, status, completed_at)
                         VALUES ($1, $2, $3, 'pending', NULL)
                         ON CONFLICT (route_id, stop_id) DO UPDATE SET sequence = EXCLUDED.sequence, status = 'pending', completed_at = NULL`,
                        [routeId, stopId, i + 1]
                    );

                    formattedStops.push({
                        ...s,
                        id: stopId,
                        sequence: i + 1,
                        status: "pending"
                    });
                }

                await client.query("COMMIT");

                const routePayload = {
                    id: routeId,
                    depot,
                    stops: formattedStops,
                    completedStopIds: [],
                    isCompleted: false,
                    osrmRoute,
                    osrmDistance,
                    benchmark,
                    publishedAt: new Date().toLocaleString()
                };

                // Also update in-memory store for instantaneous socket emission
                store.setPublishedRoute(routePayload);
                return routePayload;
            } catch (err) {
                if (client) await client.query("ROLLBACK").catch(() => {});
                console.warn("DB route publish failed, falling back to MemoryStore:", err?.message);
            } finally {
                if (client) client.release();
            }
        }

        const routePayload = {
            id: Date.now(),
            depot,
            stops: stops.map((s, i) => ({ ...s, sequence: i + 1, status: "pending" })),
            completedStopIds: [],
            isCompleted: false,
            osrmRoute,
            osrmDistance,
            benchmark,
            publishedAt: new Date().toLocaleString()
        };

        store.setPublishedRoute(routePayload);
        return routePayload;
    }
};

export default routeRepository;
