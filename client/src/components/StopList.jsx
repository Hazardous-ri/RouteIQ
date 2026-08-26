// ─── StopList Component (Enterprise Operational Queue) ─────────────────────
//
// PROPS:
//   stops        → array of stop objects
//   onEdit       → function(stop)
//   onDelete     → function(id)
//   onEditStop   → alias for onEdit
//   onDeleteStop → alias for onDelete
// ───────────────────────────────────────────────────────────────────────────

function StopList({ stops = [], onDelete, onEdit, onDeleteStop, onEditStop }) {
    const handleEdit = onEdit || onEditStop || (() => {});
    const handleDelete = onDelete || onDeleteStop || (() => {});

    if (!stops || stops.length === 0) {
        return (
            <div className="p-4 bg-slate-900 border border-slate-800 rounded text-center my-2">
                <p className="text-xs font-medium text-slate-300">No delivery stops in queue</p>
                <p className="text-[11px] text-slate-500 mt-0.5">
                    Select a city hub above or add stops manually via search/map.
                </p>
            </div>
        );
    }

    return (
        <div className="space-y-1.5">
            {/* Header row */}
            <div className="flex items-center justify-between px-1 text-[11px] font-mono text-slate-400 uppercase tracking-wider">
                <span>Delivery Queue</span>
                <span className="font-semibold text-slate-300 bg-slate-800 px-1.5 py-0.5 rounded border border-slate-700">
                    {stops.length} {stops.length === 1 ? "Stop" : "Stops"}
                </span>
            </div>

            {/* List Table */}
            <div className="space-y-1 max-h-64 overflow-y-auto pr-1">
                {stops.map((stop, index) => {
                    const isUrgent = stop.priority === "urgent";
                    const isFlexible = stop.priority === "flexible";
                    const seqNum = String(index + 1).padStart(2, "0");

                    return (
                        <div
                            key={stop.id || index}
                            className="flex items-center justify-between gap-2 bg-slate-900 border border-slate-800 hover:border-slate-700 p-2 rounded transition-colors group"
                        >
                            {/* Left: Sequence & Info */}
                            <div className="flex items-center gap-2.5 min-w-0">
                                <span className={`font-mono text-[11px] font-bold px-1.5 py-0.5 rounded border ${
                                    isUrgent 
                                        ? "bg-red-950/60 text-red-400 border-red-800/80" 
                                        : "bg-slate-800 text-slate-300 border-slate-700"
                                }`}>
                                    {seqNum}
                                </span>

                                <div className="min-w-0">
                                    <div className="flex items-center gap-1.5">
                                        <p className="text-xs font-semibold text-slate-100 truncate">
                                            {stop.name}
                                        </p>
                                        {isUrgent && (
                                            <span className="text-[9px] px-1 py-0.2 rounded font-mono font-bold bg-red-950 text-red-300 border border-red-800">
                                                URGENT
                                            </span>
                                        )}
                                        {isFlexible && (
                                            <span className="text-[9px] px-1 py-0.2 rounded font-mono font-medium bg-slate-800 text-slate-400 border border-slate-700">
                                                FLEX
                                            </span>
                                        )}
                                    </div>
                                    <p className="text-[10px] text-slate-500 font-mono mt-0.5 truncate">
                                        {Array.isArray(stop.position)
                                            ? `${stop.position[0].toFixed(4)}, ${stop.position[1].toFixed(4)}`
                                            : ""}
                                    </p>
                                </div>
                            </div>

                            {/* Right: Operational Actions */}
                            <div className="flex items-center gap-1 flex-shrink-0">
                                <button
                                    type="button"
                                    onClick={() => handleEdit(stop)}
                                    className="px-2 py-1 text-[11px] font-medium text-slate-300 hover:text-white bg-slate-800 hover:bg-slate-700 border border-slate-700 rounded transition-colors cursor-pointer"
                                    title="Edit Stop"
                                >
                                    Edit
                                </button>
                                <button
                                    type="button"
                                    onClick={() => handleDelete(stop.id)}
                                    className="px-2 py-1 text-[11px] font-medium text-red-400 hover:text-red-300 hover:bg-red-950/50 border border-slate-800 hover:border-red-900 rounded transition-colors cursor-pointer"
                                    title="Remove Stop"
                                >
                                    ✕
                                </button>
                            </div>
                        </div>
                    );
                })}
            </div>
        </div>
    );
}

export default StopList;