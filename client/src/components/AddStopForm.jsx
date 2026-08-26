import { useState, useEffect } from "react";
import { searchAddress } from "../services/geocoder";

// ─── AddStopForm (Enterprise Operational Stop Input) ───────────────────────
function AddStopForm({
    name,
    latitude,
    longitude,
    priority = "standard",
    setName,
    setLatitude,
    setLongitude,
    setPriority = () => {},
    onAddStop,
    onCancelEdit,
    editingId,
    onLocationSelect,
}) {
    const isEditMode = editingId !== null;

    // ── Address Search State ───────────────────────────────────────────────
    const [searchQuery, setSearchQuery] = useState("");
    const [searchResults, setSearchResults] = useState([]);
    const [isSearching, setIsSearching] = useState(false);

    // ── Handle Search Input Change ─────────────────────────────────────────
    function handleSearchChange(e) {
        const val = e.target.value;
        setSearchQuery(val);
        if (val.trim().length >= 3) {
            setIsSearching(true);
        } else {
            setSearchResults([]);
            setIsSearching(false);
        }
    }

    // ── Debounced Search Effect (500ms) ────────────────────────────────────
    useEffect(() => {
        if (searchQuery.trim().length < 3) {
            return;
        }

        const timerId = setTimeout(async () => {
            try {
                const results = await searchAddress(searchQuery);
                setSearchResults(results);
            } catch (err) {
                console.error("Geocoding failed:", err);
                setSearchResults([]);
            } finally {
                setIsSearching(false);
            }
        }, 500);

        return () => clearTimeout(timerId);
    }, [searchQuery]);

    function handleSelectAddress(result) {
        setName(result.shortName);
        setLatitude(result.lat.toString());
        setLongitude(result.lng.toString());
        
        setSearchQuery("");
        setSearchResults([]);
        setIsSearching(false);

        if (onLocationSelect) {
            onLocationSelect([result.lat, result.lng]);
        }
    }

    function handleSubmit() {
        if (!name.trim()) {
            alert("Stop name cannot be empty.");
            return;
        }

        const lat = Number(latitude);
        if (isNaN(lat) || latitude === "") {
            alert("Latitude must be a valid number.");
            return;
        }

        const lng = Number(longitude);
        if (isNaN(lng) || longitude === "") {
            alert("Longitude must be a valid number.");
            return;
        }

        if (lat < -90 || lat > 90) {
            alert("Latitude must be between -90 and 90.");
            return;
        }

        if (lng < -180 || lng > 180) {
            alert("Longitude must be between -180 and 180.");
            return;
        }

        onAddStop();
    }

    return (
        <div className="bg-slate-900 border border-slate-800 rounded p-3 space-y-3">
            
            {/* Header */}
            <div className="flex items-center justify-between border-b border-slate-800 pb-2">
                <span className="text-xs font-mono font-bold text-slate-200 uppercase tracking-wider">
                    {isEditMode ? "Edit Stop Coordinate" : "Add Delivery Stop"}
                </span>
                {isEditMode && (
                    <button
                        onClick={onCancelEdit}
                        className="text-[11px] text-slate-400 hover:text-slate-200 cursor-pointer font-medium"
                    >
                        Cancel
                    </button>
                )}
            </div>

            {/* Address Search Bar */}
            <div className="relative">
                <label className="block text-[11px] font-medium text-slate-400 mb-1">
                    Address / Landmark Lookup
                </label>
                <input
                    type="text"
                    placeholder="Search address or landmark..."
                    value={searchQuery}
                    onChange={handleSearchChange}
                    className="w-full px-2.5 py-1.5 text-xs text-slate-100 placeholder-slate-500 bg-slate-950 border border-slate-700 rounded focus:outline-none focus:border-blue-500 font-mono"
                />

                {/* Dropdown */}
                {isSearching && (
                    <div className="absolute top-full left-0 right-0 mt-1 bg-slate-900 border border-slate-700 rounded shadow-xl p-2 text-xs text-blue-400 font-mono z-50">
                        Querying Nominatim geocoder...
                    </div>
                )}

                {!isSearching && searchResults.length > 0 && (
                    <ul className="absolute top-full left-0 right-0 mt-1 bg-slate-900 border border-slate-700 rounded shadow-2xl max-h-48 overflow-y-auto z-50 divide-y divide-slate-800">
                        {searchResults.map((result) => (
                            <li
                                key={result.id}
                                onClick={() => handleSelectAddress(result)}
                                className="px-3 py-2 hover:bg-slate-800 cursor-pointer transition-colors"
                            >
                                <p className="text-xs font-medium text-slate-100 truncate">
                                    {result.shortName}
                                </p>
                                <p className="text-[10px] text-slate-400 truncate mt-0.5">
                                    {result.displayName}
                                </p>
                            </li>
                        ))}
                    </ul>
                )}
            </div>

            {/* Stop Name */}
            <div>
                <label className="block text-[11px] font-medium text-slate-400 mb-1">
                    Stop Name / Customer Reference
                </label>
                <input
                    type="text"
                    placeholder="e.g. Okhla Logistics Facility"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="w-full px-2.5 py-1.5 text-xs text-slate-100 placeholder-slate-500 bg-slate-950 border border-slate-700 rounded focus:outline-none focus:border-blue-500"
                />
            </div>

            {/* Coordinates */}
            <div className="grid grid-cols-2 gap-2">
                <div>
                    <label className="block text-[11px] font-mono text-slate-400 mb-1">
                        Latitude
                    </label>
                    <input
                        type="number"
                        placeholder="28.6139"
                        value={latitude}
                        onChange={(e) => setLatitude(e.target.value)}
                        step="any"
                        className="w-full px-2.5 py-1.5 text-xs font-mono text-slate-100 placeholder-slate-600 bg-slate-950 border border-slate-700 rounded focus:outline-none focus:border-blue-500"
                    />
                </div>
                <div>
                    <label className="block text-[11px] font-mono text-slate-400 mb-1">
                        Longitude
                    </label>
                    <input
                        type="number"
                        placeholder="77.2090"
                        value={longitude}
                        onChange={(e) => setLongitude(e.target.value)}
                        step="any"
                        className="w-full px-2.5 py-1.5 text-xs font-mono text-slate-100 placeholder-slate-600 bg-slate-950 border border-slate-700 rounded focus:outline-none focus:border-blue-500"
                    />
                </div>
            </div>

            {/* Priority Selector */}
            <div>
                <label className="block text-[11px] font-medium text-slate-400 mb-1">
                    Priority Level
                </label>
                <div className="grid grid-cols-3 gap-1.5">
                    <button
                        type="button"
                        onClick={() => setPriority("standard")}
                        className={`py-1 text-xs font-medium rounded border cursor-pointer transition-colors ${
                            priority === "standard"
                                ? "bg-slate-800 border-blue-500 text-blue-400 font-semibold"
                                : "bg-slate-950 border-slate-800 text-slate-400 hover:bg-slate-800"
                        }`}
                    >
                        Standard
                    </button>
                    <button
                        type="button"
                        onClick={() => setPriority("urgent")}
                        className={`py-1 text-xs font-medium rounded border cursor-pointer transition-colors ${
                            priority === "urgent"
                                ? "bg-red-950/60 border-red-500 text-red-300 font-semibold"
                                : "bg-slate-950 border-slate-800 text-slate-400 hover:bg-slate-800"
                        }`}
                    >
                        Urgent
                    </button>
                    <button
                        type="button"
                        onClick={() => setPriority("flexible")}
                        className={`py-1 text-xs font-medium rounded border cursor-pointer transition-colors ${
                            priority === "flexible"
                                ? "bg-slate-800 border-slate-500 text-slate-200 font-semibold"
                                : "bg-slate-950 border-slate-800 text-slate-400 hover:bg-slate-800"
                        }`}
                    >
                        Flexible
                    </button>
                </div>
            </div>

            {/* Submit */}
            <button
                type="button"
                onClick={handleSubmit}
                className="w-full py-1.5 bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold rounded transition-colors cursor-pointer"
            >
                {isEditMode ? "Save Changes" : "Queue Stop"}
            </button>
        </div>
    );
}

export default AddStopForm;