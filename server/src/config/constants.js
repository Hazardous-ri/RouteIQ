import dotenv from "dotenv";
import { randomBytes } from "node:crypto";
dotenv.config();

export const PORT = process.env.PORT || 4000;
export const DATABASE_URL = process.env.DATABASE_URL || null;

export function resolveJwtSecret(env = process.env) {
    const secret = env.JWT_SECRET?.trim();
    if (env.NODE_ENV === "production") {
        if (!secret) {
            throw new Error("JWT_SECRET must be set in production.");
        }
        if (Buffer.byteLength(secret, "utf8") < 32) {
            throw new Error("JWT_SECRET must contain at least 32 bytes in production.");
        }
        return secret;
    }

    return secret || randomBytes(32).toString("base64url");
}

export const JWT_SECRET = resolveJwtSecret();
export const JWT_EXPIRES_IN = process.env.JWT_EXPIRES_IN || "7d";
export const OSRM_BASE_URL = process.env.OSRM_BASE_URL || "https://router.project-osrm.org";

export const CORS_CONFIG = {
    origin: process.env.CORS_ORIGIN
        ? process.env.CORS_ORIGIN.split(",")
        : ["http://localhost:5173", "http://127.0.0.1:5173"],
    methods: ["GET", "POST", "PUT", "DELETE"],
    credentials: true
};

export const INITIAL_DEPOT = [28.6139, 77.2090];

export const INITIAL_STOPS = [
    { id: 401, name: "Karol Bagh Commercial Market", position: [28.6517, 77.1906], priority: "urgent" },
    { id: 402, name: "Lajpat Nagar Central Market", position: [28.5677, 77.2433], priority: "standard" },
    { id: 403, name: "Nehru Place IT Hub", position: [28.5494, 77.2527], priority: "urgent" },
    { id: 404, name: "Cyber City DLF Phase 2", position: [28.4950, 77.0890], priority: "flexible" },
    { id: 405, name: "Noida Sector 18 Commercial Hub", position: [28.5708, 77.3260], priority: "standard" }
];
