import { Router } from "express";
import {
    getPublishedRoute,
    getRouteProgress,
    completeRouteStop,
    publishRoute
} from "../controllers/routesController.js";
import { requireAuth, requireRole } from "../middleware/authMiddleware.js";

const router = Router();

router.get("/published", getPublishedRoute);

router.get("/:routeId/progress", requireAuth, getRouteProgress);

router.patch("/:routeId/stops/:stopId/complete", requireAuth, completeRouteStop);
router.post("/:routeId/stops/:stopId/complete", requireAuth, completeRouteStop);

router.post("/publish", requireAuth, requireRole("dispatcher"), publishRoute);

export default router;
