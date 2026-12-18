import http from "http";
import { Server } from "socket.io";
import { PORT, CORS_CONFIG } from "./src/config/constants.js";
import { createApp } from "./src/app.js";
import { registerSocketHandlers } from "./src/sockets/socketHandler.js";
import { initDb, getPool, assertProductionDatabase } from "./src/db/connection.js";

const app = createApp();
const server = http.createServer(app);
const io = new Server(server, { cors: CORS_CONFIG });

app.set("io", io);

registerSocketHandlers(io);

async function startServer() {
    const dbConnected = await initDb();
    assertProductionDatabase(dbConnected);

    server.listen(PORT, "0.0.0.0", () => {
        console.log(`🚀 RouteIQ Server listening on port ${PORT}`);
    });
}

startServer().catch((err) => {
    console.error(`❌ RouteIQ startup failed: ${err.message}`);
    process.exit(1);
});

function gracefulShutdown(signal) {
    console.log(`\n🛑 Received ${signal}. Shutting down RouteIQ server gracefully...`);
    io.close(() => {
        console.log("🔌 Closed all WebSocket connections.");
    });

    server.close(async () => {
        console.log("HTTP server closed.");
        const pool = getPool();
        if (pool) {
            await pool.end();
            console.log("🐘 Closed PostgreSQL connection pool.");
        }
        process.exit(0);
    });

    setTimeout(() => {
        console.error("⚠️ Forcefully terminating after timeout.");
        process.exit(1);
    }, 5000);
}

process.on("SIGTERM", () => gracefulShutdown("SIGTERM"));
process.on("SIGINT", () => gracefulShutdown("SIGINT"));

export { server, io };
