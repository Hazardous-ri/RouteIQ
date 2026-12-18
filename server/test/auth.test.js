import { test, describe, after } from "node:test";
import assert from "node:assert/strict";
import http from "http";
import { createApp } from "../src/app.js";
import { resolveJwtSecret } from "../src/config/constants.js";
import { assertProductionDatabase } from "../src/db/connection.js";

const app = createApp();
const server = http.createServer(app);

describe("Authentication & RBAC Middleware API Tests", () => {
    let port;
    let baseUrl;
    let dispatcherToken;
    let driverToken;

    test("production JWT configuration requires a strong secret", () => {
        assert.throws(
            () => resolveJwtSecret({ NODE_ENV: "production" }),
            /JWT_SECRET must be set/
        );
        assert.throws(
            () => resolveJwtSecret({ NODE_ENV: "production", JWT_SECRET: "short" }),
            /at least 32 bytes/
        );
        const secret = "a".repeat(32);
        assert.equal(resolveJwtSecret({ NODE_ENV: "production", JWT_SECRET: secret }), secret);
    });

    test("production startup refuses the in-memory data store", () => {
        assert.throws(
            () => assertProductionDatabase(false, "production"),
            /PostgreSQL is required in production/
        );
        assert.doesNotThrow(() => assertProductionDatabase(true, "production"));
        assert.doesNotThrow(() => assertProductionDatabase(false, "development"));
    });

    test("setup test server", async () => {
        await new Promise((resolve) => {
            server.listen(0, () => {
                port = server.address().port;
                baseUrl = `http://127.0.0.1:${port}/api`;
                resolve();
            });
        });
    });

    test("POST /api/auth/register should create a new user with token", async () => {
        const uniqueEmail = `test.dispatcher.${Date.now()}@routeiq.com`;
        const res = await fetch(`${baseUrl}/auth/register`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
                name: "Test Dispatcher",
                email: uniqueEmail,
                password: "securePassword123",
                role: "dispatcher"
            })
        });

        assert.equal(res.status, 201);
        const data = await res.json();
        assert.ok(data.token);
        assert.equal(data.user.role, "dispatcher");
        assert.equal(data.user.email, uniqueEmail);
        dispatcherToken = data.token;
    });

    test("production registration cannot self-assign the dispatcher role", async () => {
        const originalNodeEnv = process.env.NODE_ENV;
        process.env.NODE_ENV = "production";
        try {
            const res = await fetch(`${baseUrl}/auth/register`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    name: "Unprovisioned Dispatcher",
                    email: `production.dispatcher.${Date.now()}@routeiq.com`,
                    password: "securePassword123",
                    role: "dispatcher"
                })
            });
            assert.equal(res.status, 403);
            assert.match((await res.json()).error, /provisioned by an administrator/);
        } finally {
            if (originalNodeEnv === undefined) {
                delete process.env.NODE_ENV;
            } else {
                process.env.NODE_ENV = originalNodeEnv;
            }
        }
    });

    test("POST /api/auth/register should reject duplicate email with 409", async () => {
        const email = "duplicate@routeiq.com";
        await fetch(`${baseUrl}/auth/register`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
                name: "User 1",
                email,
                password: "password123",
                role: "dispatcher"
            })
        });

        const res2 = await fetch(`${baseUrl}/auth/register`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
                name: "User 2",
                email,
                password: "password123",
                role: "dispatcher"
            })
        });

        assert.equal(res2.status, 409);
        const data2 = await res2.json();
        assert.ok(data2.error.includes("already exists"));
    });

    test("POST /api/auth/login should authenticate valid credentials and issue JWT", async () => {
        const email = `login.test.${Date.now()}@routeiq.com`;
        await fetch(`${baseUrl}/auth/register`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
                name: "Login Driver",
                email,
                password: "driverPassword123",
                role: "driver"
            })
        });

        const loginRes = await fetch(`${baseUrl}/auth/login`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
                email,
                password: "driverPassword123"
            })
        });

        assert.equal(loginRes.status, 200);
        const loginData = await loginRes.json();
        assert.ok(loginData.token);
        assert.equal(loginData.user.role, "driver");
        driverToken = loginData.token;
    });

    test("POST /api/auth/login should reject incorrect password with 401", async () => {
        const res = await fetch(`${baseUrl}/auth/login`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
                email: "dispatcher@routeiq.com",
                password: "wrongpassword"
            })
        });

        assert.equal(res.status, 401);
    });

    test("POST /api/stops should reject unauthenticated request with 401", async () => {
        const res = await fetch(`${baseUrl}/stops`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
                name: "Unauthorized Stop",
                position: [40.75, -73.98]
            })
        });

        assert.equal(res.status, 401);
    });

    test("POST /api/stops should reject driver role with 403 Forbidden", async () => {
        const res = await fetch(`${baseUrl}/stops`, {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                Authorization: `Bearer ${driverToken}`
            },
            body: JSON.stringify({
                name: "Forbidden Driver Stop",
                position: [40.75, -73.98]
            })
        });

        assert.equal(res.status, 403);
    });

    test("POST /api/stops should allow dispatcher role with 201 Created", async () => {
        const res = await fetch(`${baseUrl}/stops`, {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                Authorization: `Bearer ${dispatcherToken}`
            },
            body: JSON.stringify({
                name: "Times Square Delivery",
                position: [40.7580, -73.9855],
                priority: "urgent"
            })
        });

        assert.equal(res.status, 201);
        const data = await res.json();
        assert.equal(data.name, "Times Square Delivery");
    });

    after(async () => {
        if (server.closeAllConnections) {
            server.closeAllConnections();
        }
        await new Promise((resolve) => server.close(resolve));
    });
});
