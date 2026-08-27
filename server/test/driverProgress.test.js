import { test, describe, after } from "node:test";
import assert from "node:assert/strict";
import http from "http";
import { createApp } from "../src/app.js";

const app = createApp();
const server = http.createServer(app);

describe("Driver Delivery Progress Persistence & RBAC API Tests", () => {
    let port;
    let baseUrl;
    let dispatcherToken;
    let driverToken;
    let testRouteId;
    let stop1Id;
    let stop2Id;

    test("setup test server and login users", async () => {
        await new Promise((resolve) => {
            server.listen(0, async () => {
                port = server.address().port;
                baseUrl = `http://127.0.0.1:${port}/api`;

                // Log in as dispatcher
                const dispLogin = await fetch(`${baseUrl}/auth/login`, {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({
                        email: "dispatcher@routeiq.com",
                        password: "password123"
                    })
                });
                const dispData = await dispLogin.json();
                dispatcherToken = dispData.token;

                // Log in as driver
                const drvLogin = await fetch(`${baseUrl}/auth/login`, {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({
                        email: "driver@routeiq.com",
                        password: "password123"
                    })
                });
                const drvData = await drvLogin.json();
                driverToken = drvData.token;

                resolve();
            });
        });
    });

    test("POST /api/routes/publish should publish route with 2 delivery stops", async () => {
        const routePayload = {
            depot: [28.6139, 77.2090],
            stops: [
                { id: 901, name: "Connaught Place Hub Stop 1", position: [28.6315, 77.2167], priority: "urgent" },
                { id: 902, name: "Barakhamba Road Stop 2", position: [28.6290, 77.2280], priority: "standard" }
            ],
            osrmRoute: [[28.6139, 77.2090], [28.6315, 77.2167], [28.6290, 77.2280], [28.6139, 77.2090]],
            osrmDistance: 8.5
        };

        const res = await fetch(`${baseUrl}/routes/publish`, {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                Authorization: `Bearer ${dispatcherToken}`
            },
            body: JSON.stringify(routePayload)
        });

        assert.equal(res.status, 201);
        const data = await res.json();
        testRouteId = data.id;
        stop1Id = data.stops[0].id;
        stop2Id = data.stops[1].id;

        assert.ok(testRouteId);
        assert.equal(data.completedStopIds.length, 0);
        assert.equal(data.isCompleted, false);
    });

    test("GET /api/routes/:routeId/progress should return initial pending state", async () => {
        const res = await fetch(`${baseUrl}/routes/${testRouteId}/progress`, {
            headers: {
                Authorization: `Bearer ${driverToken}`
            }
        });

        assert.equal(res.status, 200);
        const data = await res.json();
        assert.equal(data.totalStops, 2);
        assert.equal(data.completedCount, 0);
        assert.deepEqual(data.completedStopIds, []);
        assert.equal(data.isCompleted, false);
    });

    test("PATCH /api/routes/:routeId/stops/:stopId/complete should reject unauthenticated requests with 401", async () => {
        const res = await fetch(`${baseUrl}/routes/${testRouteId}/stops/${stop1Id}/complete`, {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ isDone: true })
        });

        assert.equal(res.status, 401);
    });

    test("PATCH /api/routes/:routeId/stops/:stopId/complete should persist stop 1 as completed", async () => {
        const res = await fetch(`${baseUrl}/routes/${testRouteId}/stops/${stop1Id}/complete`, {
            method: "PATCH",
            headers: {
                "Content-Type": "application/json",
                Authorization: `Bearer ${driverToken}`
            },
            body: JSON.stringify({ isDone: true })
        });

        assert.equal(res.status, 200);
        const data = await res.json();
        assert.equal(data.success, true);
        assert.equal(data.stopId, stop1Id);
        assert.equal(data.status, "completed");
        assert.ok(data.completedAt);
        assert.deepEqual(data.completedStopIds, [stop1Id]);
        assert.equal(data.completedCount, 1);
        assert.equal(data.isCompleted, false);
    });

    test("GET /api/routes/published should include persisted completed stop 1", async () => {
        const res = await fetch(`${baseUrl}/routes/published`);
        assert.equal(res.status, 200);
        const data = await res.json();

        assert.equal(data.id, testRouteId);
        assert.deepEqual(data.completedStopIds, [stop1Id]);
        const stop1 = data.stops.find(s => s.id === stop1Id);
        assert.equal(stop1.status, "completed");
    });

    test("PATCH /api/routes/:routeId/stops/:stopId/complete should be idempotent when called again", async () => {
        const res = await fetch(`${baseUrl}/routes/${testRouteId}/stops/${stop1Id}/complete`, {
            method: "PATCH",
            headers: {
                "Content-Type": "application/json",
                Authorization: `Bearer ${driverToken}`
            },
            body: JSON.stringify({ isDone: true })
        });

        assert.equal(res.status, 200);
        const data = await res.json();
        assert.equal(data.success, true);
        assert.deepEqual(data.completedStopIds, [stop1Id]);
        assert.equal(data.completedCount, 1);
    });

    test("Completing all stops should mark route as 100% complete", async () => {
        const res = await fetch(`${baseUrl}/routes/${testRouteId}/stops/${stop2Id}/complete`, {
            method: "PATCH",
            headers: {
                "Content-Type": "application/json",
                Authorization: `Bearer ${driverToken}`
            },
            body: JSON.stringify({ isDone: true })
        });

        assert.equal(res.status, 200);
        const data = await res.json();
        assert.equal(data.completedCount, 2);
        assert.equal(data.isCompleted, true);

        // Verify GET /published
        const pubRes = await fetch(`${baseUrl}/routes/published`);
        const pubData = await pubRes.json();
        assert.equal(pubData.isCompleted, true);
        assert.equal(pubData.completedStopIds.length, 2);
    });

    test("Publishing a new route should NOT inherit completion progress from previous route", async () => {
        const newRoutePayload = {
            depot: [28.6139, 77.2090],
            stops: [
                { id: 903, name: "New Tour Stop 1", position: [28.6400, 77.2100], priority: "standard" }
            ],
            osrmRoute: [[28.6139, 77.2090], [28.6400, 77.2100], [28.6139, 77.2090]],
            osrmDistance: 4.2
        };

        const res = await fetch(`${baseUrl}/routes/publish`, {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                Authorization: `Bearer ${dispatcherToken}`
            },
            body: JSON.stringify(newRoutePayload)
        });

        assert.equal(res.status, 201);
        const newRouteData = await res.json();
        assert.notEqual(newRouteData.id, testRouteId);
        assert.deepEqual(newRouteData.completedStopIds, []);
        assert.equal(newRouteData.isCompleted, false);
    });

    after(async () => {
        if (server.closeAllConnections) {
            server.closeAllConnections();
        }
        await new Promise((resolve) => server.close(resolve));
    });
});
