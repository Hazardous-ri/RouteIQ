import Navbar from "../components/Navbar.jsx";
import Footer from "../components/Footer.jsx";
import { Outlet } from "react-router-dom";

function MainLayout() {
    return (
        <div className="min-h-screen flex flex-col bg-slate-950 text-slate-100">
            <Navbar />
            <div className="flex-1 flex flex-col min-h-0">
                <Outlet />
            </div>
            <Footer />
        </div>
    );
}

export default MainLayout;
