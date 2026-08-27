import { Router } from "express";
import {
    getPublishedRoute,
    getRouteProgress,
    completeRouteStop,
    publishRoute
} from "../controllers/routesController.js";
import { requireAuth, requireRole } from "../middleware/authMiddleware.js";

const router = Router();

// GET published route is accessible by both Drivers and Dispatchers
router.get("/published", getPublishedRoute);

// GET route progress (authenticated)
router.get("/:routeId/progress", requireAuth, getRouteProgress);

// PATCH / POST mark route stop completed (authenticated - drivers and dispatchers)
router.patch("/:routeId/stops/:stopId/complete", requireAuth, completeRouteStop);
router.post("/:routeId/stops/:stopId/complete", requireAuth, completeRouteStop);

// Publishing a route is restricted to Dispatchers
router.post("/publish", requireAuth, requireRole("dispatcher"), publishRoute);

export default router;
