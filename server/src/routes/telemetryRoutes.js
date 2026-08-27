import { Router } from "express";
import { getTelemetry } from "../controllers/telemetryController.js";
import { getRouteProgress, completeRouteStop } from "../controllers/routesController.js";
import { requireAuth } from "../middleware/authMiddleware.js";

const router = Router();

router.get("/telemetry", getTelemetry);

// Driver-specific route progress aliases
router.get("/routes/:routeId/progress", requireAuth, getRouteProgress);
router.patch("/routes/:routeId/stops/:stopId/complete", requireAuth, completeRouteStop);
router.post("/routes/:routeId/stops/:stopId/complete", requireAuth, completeRouteStop);

export default router;
