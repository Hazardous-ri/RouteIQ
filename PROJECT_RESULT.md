# RouteIQ — Intelligent Delivery & Logistics Route Optimizer

**Built & Engineered by Rahul Yadav**  
**Version:** 1.0 (Production-Hardened Flagship Release)  
**Status:** Complete, Fully Tested & Verified  
**Stack:** React 19, Vite, Leaflet, Tailwind CSS, Node.js 22, Express, Socket.IO, PostgreSQL 16, JWT, OSRM Road Routing, Vitest.

---

## 🌟 Executive Summary

**RouteIQ** is a production-grade, real-time logistics and delivery route optimization platform engineered from first principles for last-mile delivery operations across Indian metropolitan commercial hubs. It solves the NP-hard multi-stop Traveling Salesperson Problem (TSP) using self-implemented heuristics ($O(N^2)$ Nearest Neighbor + $O(N^3)$ 2-Opt local search) combined with real OSRM road-network distance matrices, PostgreSQL database storage, JWT Role-Based Access Control (RBAC), and bidirectional WebSocket telemetry.

---

## 📊 Benchmark & Empirical Performance Results

Across **50 deterministic datasets** (10 seeds × 5 stop counts), RouteIQ's self-implemented Nearest-Neighbor + 2-Opt heuristic achieved:

- **21.1% – 75.2%** average distance reduction depending on stop count
- **4.5%** minimum observed reduction
- **77.9%** maximum observed reduction
- **28.49 ms** average optimization time for 50-stop datasets
- **All tested configurations** remained well below the 2-second PRD latency target

```
========================================================================================================================
📊 AGGREGATE PERFORMANCE SUMMARY (Averaged across 10 Datasets × 100 Timing Iterations per Stop Count)
========================================================================================================================
Stops | Avg Naive | Avg NN    | Avg 2-Opt  | Avg Reduc % | Min Reduc % | Max Reduc % | Avg NN (ms) | Avg 2-Opt (ms) | Total (ms) | PRD Valid
------------------------------------------------------------------------------------------------------------------------
5     | 44.80 km  | 38.32 km  | 35.26 km   | +21.1%      | +4.5%       | +28.3%      | 0.002       | 0.005          | 0.006      | ✅ PASS
10    | 90.52 km  | 58.99 km  | 47.97 km   | +46.1%      | +33.5%      | +58.8%      | 0.003       | 0.055          | 0.057      | ✅ PASS
20    | 178.67 km | 98.79 km  | 70.18 km   | +60.6%      | +55.8%      | +66.1%      | 0.009       | 0.803          | 0.812      | ✅ PASS
30    | 267.92 km | 112.56 km | 81.96 km   | +69.1%      | +63.7%      | +72.5%      | 0.019       | 3.506          | 3.525      | ✅ PASS
50    | 422.38 km | 153.05 km | 103.98 km  | +75.2%      | +70.4%      | +77.9%      | 0.060       | 28.427         | 28.488     | ✅ PASS
========================================================================================================================
• Distance Reduction Formula: ((naiveDistance - twoOptDistance) / naiveDistance) * 100 [Positive = distance reduced]
• Time Measurement         : Node.js perf_hooks.performance.now() averaged across 100 timing runs per dataset
• Reproducibility          : Seeded Mulberry32 PRNG (Seeds 1001-1010) guarantees identical coordinates across runs
```

---

## 🏛️ System Architecture & Codebase Structure

```
RouteIQ/
├── client/                               # Frontend Presentation & Algorithmic Client
│   ├── src/
│   │   ├── components/
│   │   │   ├── MapView.jsx               # Leaflet map with OpenStreetMap tiles & dynamic vehicle marker
│   │   │   ├── AddStopForm.jsx           # Nominatim debounced geocoding search & priority tags
│   │   │   ├── StopList.jsx              # Stop queue with edit/delete actions
│   │   │   ├── RouteSummary.jsx          # Distance, ETA, and stops summary card
│   │   │   ├── AlgorithmBenchmark.jsx    # Comparative audit bar & ESG savings
│   │   │   ├── AlgorithmVisualizer.jsx   # Draggable 2-Opt step-by-step swap animation modal
│   │   │   ├── ManifestModal.jsx         # Delivery manifest modal (CSV, Print, Copy)
│   │   │   ├── Navbar.jsx                # Responsive navbar with WebSocket live status pill
│   │   │   ├── Footer.jsx                # Subtle shared copyright footer
│   │   │   ├── DraggableWidget.jsx       # Floating draggable HUD container
│   │   │   └── ProtectedRoute.jsx        # Auth & role guard
│   │   ├── context/
│   │   │   └── AuthContext.jsx           # Global auth state & JWT token management
│   │   ├── data/
│   │   │   ├── cityPresets.js            # 7 Indian Metropolitan Presets (Delhi, Bengaluru, Mumbai, etc.)
│   │   │   └── stops.js                  # Initial stops export
│   │   ├── pages/
│   │   │   ├── Home.jsx                  # Portfolio landing page & live benchmark suite
│   │   │   ├── Dispatcher.jsx            # Central dispatcher hub (presets, deviation alert)
│   │   │   ├── Driver.jsx                # Driver navigation (turn-by-turn, GPS, Google Maps)
│   │   │   ├── Login.jsx                 # User auth screen
│   │   │   └── Register.jsx              # User registration screen
│   │   ├── routes/
│   │   │   └── AppRoutes.jsx             # React Router v7 route definitions
│   │   ├── services/
│   │   │   ├── api.js                    # REST API client with Bearer token injection
│   │   │   ├── geocoder.js               # OpenStreetMap Nominatim geocoder
│   │   │   ├── osrm.js                   # OSRM road geometry polyline & distance matrix service
│   │   │   └── socket.js                 # Socket.IO client singleton
│   │   └── utils/
│   │       ├── optimizeRoute.js          # Nearest-Neighbor + 2-Opt TSP engine
│   │       ├── distance.js               # Haversine geodesic distance
│   │       ├── routeDistance.js          # Total round-trip tour distance
│   │       ├── deviation.js              # Perpendicular cross-track deviation detection
│   │       └── benchmarkSuite.js         # Client-side reproducible benchmark runner
│   ├── test/                             # Vitest Automated Test Suite (19 Passing Tests)
│   └── package.json
│
├── server/                               # Modular Backend & Real-Time Engine
│   ├── src/
│   │   ├── config/
│   │   │   └── constants.js              # Server ports, CORS, defaults
│   │   ├── controllers/
│   │   │   ├── authController.js         # JWT auth handlers
│   │   │   ├── stopsController.js        # Stops CRUD & batch presets
│   │   │   ├── depotController.js        # Depot management
│   │   │   ├── routesController.js       # Route publishing & optimization dispatch
│   │   │   └── telemetryController.js    # Driver GPS telemetry state
│   │   ├── db/
│   │   │   ├── connection.js             # PostgreSQL connection pool & automatic fallback
│   │   │   ├── schema.sql                # Normalized schema & indexes
│   │   │   └── repositories/             # Unified Data Access Layer (DAL)
│   │   ├── middleware/
│   │   │   ├── authMiddleware.js         # JWT verification & role authorization
│   │   │   └── rateLimiter.js            # Sliding-window IP rate limiter
│   │   ├── routes/
│   │   │   ├── authRoutes.js             # /api/auth
│   │   │   ├── stopsRoutes.js            # /api/stops
│   │   │   ├── depotRoutes.js            # /api/depot
│   │   │   ├── routesRoutes.js           # /api/routes
│   │   │   ├── telemetryRoutes.js        # /api/driver
│   │   │   └── index.js                  # Main API router
│   │   ├── sockets/
│   │   │   └── socketHandler.js          # Bi-directional WebSocket event handlers
│   │   ├── utils/
│   │   │   └── benchmarkRunner.js        # Multi-dataset CLI benchmark runner
│   │   └── app.js                        # Express application factory
│   ├── test/                             # Node Native Test Suite (14 Passing Tests)
│   ├── server.js                         # HTTP & WebSocket bootstrap
│   └── package.json
│
├── docker-compose.yml                    # Multi-container orchestration (PostgreSQL + API + Client)
├── LICENSE                               # MIT License (Copyright (c) 2026 Rahul Yadav)
├── NOTICE.md                             # Third-party software & data attributions
├── PRD.md                                # Product Requirements Document
└── PROJECT_RESULT.md                     # Final Project Deliverable Report
```

---

## 🔑 Quick Demo Credentials

These accounts are for local in-memory development only. Production requires
PostgreSQL and a unique JWT secret; public registrations cannot create
dispatcher accounts.

| Role | Email | Password | Allowed Access |
| :--- | :--- | :--- | :--- |
| **Dispatcher** | `dispatcher@routeiq.com` | `password123` | Full access to Dispatcher Hub, Stop Management, Route Publishing |
| **Driver** | `driver@routeiq.com` | `password123` | Driver Navigation Console, GPS Telemetry, Stop Check-offs |

---

## 🧪 Automated Testing & Verification

- **Client Tests (Vitest):** 19 passed (0 failures)
- **Server Tests (`node:test`):** 14 passed (0 failures)
- **Multi-Dataset Benchmarks:** 50 datasets tested with reproducible Mulberry32 seeds.

---

## 📄 License & Copyright

This project is licensed under the terms of the [MIT License](LICENSE).

Copyright © 2026 Rahul Yadav. All rights reserved.
