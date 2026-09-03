import { Routes, Route } from "react-router-dom";
import Login from "../pages/Login";
import Register from "../pages/Register";
import Home from "../pages/Home";
import Driver from "../pages/Driver";
import Dispatcher from "../pages/Dispatcher";
import NotFound from "../pages/NotFound";
import MainLayout from "../layouts/MainLayout";
import AuthLayout from "../layouts/AuthLayout";
import ProtectedRoute from "../components/ProtectedRoute";

export function AppRoutes() {
    return (
        <Routes>

            <Route element={<MainLayout />}>
                <Route path="/" element={<Home />} />

                <Route
                    path="/dispatcher"
                    element={
                        <ProtectedRoute allowedRoles={["dispatcher"]}>
                            <Dispatcher />
                        </ProtectedRoute>
                    }
                />

                <Route
                    path="/driver"
                    element={
                        <ProtectedRoute allowedRoles={["driver", "dispatcher"]}>
                            <Driver />
                        </ProtectedRoute>
                    }
                />
            </Route>

            <Route element={<AuthLayout />}>
                <Route path="/login" element={<Login />} />
                <Route path="/register" element={<Register />} />
            </Route>

            <Route path="*" element={<NotFound />} />
        </Routes>
    );
}

export default AppRoutes;
