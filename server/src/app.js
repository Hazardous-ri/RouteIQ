import express from "express";
import cors from "cors";
import { CORS_CONFIG } from "./config/constants.js";
import { rateLimiter } from "./middleware/rateLimiter.js";
import apiRouter from "./routes/index.js";

export const createApp = () => {
    const app = express();

    app.set("trust proxy", 1);

    app.use(cors(CORS_CONFIG));
    app.use(express.json({ limit: "1mb" }));
    app.use(rateLimiter({ windowMs: 60000, maxRequests: 200 }));

    app.use("/api", apiRouter);

    app.use((req, res) => {
        res.status(404).json({ error: `Cannot ${req.method} ${req.originalUrl}` });
    });

    app.use((err, req, res, next) => {
        console.error("Unhandled server error:", err);
        res.status(500).json({
            error: "Internal Server Error",
            message: process.env.NODE_ENV === "production" ? "An unexpected error occurred" : err.message
        });
    });

    return app;
};

export default createApp;
