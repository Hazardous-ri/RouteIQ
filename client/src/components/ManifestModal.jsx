// ─── ManifestModal Component (Enterprise Delivery Manifest) ────────────────
//
// Displays a printable, interactive delivery route manifest table with:
// 1. Direct CSV download
// 2. One-click Copy to Clipboard
// 3. Print / Save as PDF
// ───────────────────────────────────────────────────────────────────────────

function ManifestModal({
    isOpen,
    onClose,
    stops = [],
    depot = null,
    totalDistance = 0,
    benchmarkData = null,
    completedIds = new Set()
}) {
    if (!isOpen) return null;

    const exportCsv = () => {
        let csvContent = "Sequence,Stop Name,Priority,Latitude,Longitude,Status\n";

        stops.forEach((stop, index) => {
            const isDone = completedIds.has(stop.id) ? "Completed" : "Pending";
            const row = [
                index + 1,
                `"${(stop.name || "").replace(/"/g, '""')}"`,
                stop.priority || "standard",
                stop.position ? stop.position[0] : "",
                stop.position ? stop.position[1] : "",
                isDone
            ].join(",");
            csvContent += row + "\n";
        });

        const blob = new Blob(["\uFEFF" + csvContent], { type: "text/csv;charset=utf-8;" });
        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");
        link.href = url;
        link.setAttribute("download", `RouteIQ_Manifest_${new Date().toISOString().slice(0, 10)}.csv`);
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        URL.revokeObjectURL(url);
    };

    const copyToClipboard = () => {
        let textContent = "RouteIQ Delivery Manifest\n";
        textContent += `Generated: ${new Date().toLocaleString()}\n`;
        textContent += `Total Distance: ${totalDistance} km\n\n`;
        textContent += "Seq | Stop Name | Priority | Coordinates | Status\n";
        textContent += "---------------------------------------------------------\n";

        stops.forEach((stop, index) => {
            const isDone = completedIds.has(stop.id) ? "Completed" : "Pending";
            textContent += `${index + 1} | ${stop.name} | ${stop.priority || "standard"} | ${stop.position[0]}, ${stop.position[1]} | ${isDone}\n`;
        });

        navigator.clipboard.writeText(textContent).then(() => {
            alert("Delivery manifest copied to clipboard.");
        });
    };

    const handlePrint = () => {
        window.print();
    };

    return (
        <div className="fixed inset-0 z-[2000] bg-black/75 flex items-center justify-center p-4">
            <div className="bg-slate-900 border border-slate-700 rounded-lg w-full max-w-3xl max-h-[85vh] flex flex-col shadow-2xl text-slate-100 overflow-hidden">
                
                {/* Modal Header */}
                <div className="px-5 py-3.5 bg-slate-950 border-b border-slate-800 flex items-center justify-between">
                    <div>
                        <h2 className="text-sm font-mono font-bold text-slate-100 uppercase tracking-wider">
                            Delivery Route Manifest
                        </h2>
                        <p className="text-xs text-slate-400 mt-0.5 font-mono">
                            {stops.length} Stops • Total Distance: {totalDistance} km
                        </p>
                    </div>

                    <button
                        onClick={onClose}
                        className="px-2 py-1 bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-white rounded text-xs font-mono transition-colors cursor-pointer"
                    >
                        ✕ Close
                    </button>
                </div>

                {/* Summary Metadata */}
                <div className="px-5 py-2.5 bg-slate-950/60 border-b border-slate-800 flex flex-wrap items-center justify-between gap-3 text-xs font-mono">
                    {depot && (
                        <div className="text-slate-300">
                            <span className="text-slate-500">Hub Depot: </span>
                            <span className="font-bold text-slate-200">{depot[0].toFixed(4)}, {depot[1].toFixed(4)}</span>
                        </div>
                    )}
                    {benchmarkData?.savingsPercent > 0 && (
                        <div className="text-emerald-400 font-semibold">
                            +{benchmarkData.savingsPercent}% Distance Saved (~{benchmarkData.co2SavedKg || 0}kg CO₂)
                        </div>
                    )}
                </div>

                {/* Table Content */}
                <div className="p-5 overflow-y-auto flex-1">
                    <div className="border border-slate-800 rounded overflow-hidden">
                        <table className="w-full text-left text-xs font-mono">
                            <thead className="bg-slate-950 text-slate-400 uppercase text-[10px] tracking-wider border-b border-slate-800">
                                <tr>
                                    <th className="p-2.5">#</th>
                                    <th className="p-2.5">Stop Name</th>
                                    <th className="p-2.5">Priority</th>
                                    <th className="p-2.5">Coordinates</th>
                                    <th className="p-2.5">Status</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-800 text-slate-200">
                                {stops.map((stop, index) => {
                                    const isDone = completedIds.has(stop.id);
                                    return (
                                        <tr key={stop.id || index} className="hover:bg-slate-800/50 transition-colors">
                                            <td className="p-2.5 font-bold text-blue-400">{String(index + 1).padStart(2, "0")}</td>
                                            <td className="p-2.5 font-medium text-slate-100">{stop.name}</td>
                                            <td className="p-2.5">
                                                {stop.priority === "urgent" ? (
                                                    <span className="px-1.5 py-0.5 rounded text-[9px] font-bold bg-red-950 text-red-300 border border-red-800">
                                                        URGENT
                                                    </span>
                                                ) : (
                                                    <span className="text-[10px] text-slate-400 uppercase">
                                                        {stop.priority || "Standard"}
                                                    </span>
                                                )}
                                            </td>
                                            <td className="p-2.5 text-slate-400 font-mono text-[11px]">
                                                {stop.position ? `${stop.position[0].toFixed(4)}, ${stop.position[1].toFixed(4)}` : "—"}
                                            </td>
                                            <td className="p-2.5">
                                                <span className={`text-[10px] font-bold font-mono ${
                                                    isDone ? "text-emerald-400" : "text-slate-400"
                                                }`}>
                                                    {isDone ? "✓ DELIVERED" : "○ PENDING"}
                                                </span>
                                            </td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    </div>
                </div>

                {/* Actions Footer */}
                <div className="px-5 py-3 bg-slate-950 border-t border-slate-800 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex gap-2">
                        <button
                            onClick={exportCsv}
                            className="px-3 py-1.5 bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold rounded transition-colors cursor-pointer"
                        >
                            Download CSV
                        </button>
                        <button
                            onClick={copyToClipboard}
                            className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-medium rounded border border-slate-700 transition-colors cursor-pointer"
                        >
                            Copy Text
                        </button>
                        <button
                            onClick={handlePrint}
                            className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-medium rounded border border-slate-700 transition-colors cursor-pointer"
                        >
                            Print
                        </button>
                    </div>

                    <button
                        onClick={onClose}
                        className="px-3 py-1.5 text-xs text-slate-400 hover:text-slate-200 cursor-pointer"
                    >
                        Dismiss
                    </button>
                </div>

            </div>
        </div>
    );
}

export default ManifestModal;
