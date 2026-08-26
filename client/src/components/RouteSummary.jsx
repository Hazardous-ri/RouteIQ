// ─── RouteSummary Component (Compact Operational KPI Summary) ──────────────
//
// WHAT IT DOES:
//   Displays the active sequenced route metrics: Distance, Stop Count,
//   Estimated Driving Time, and Optimization Reduction.
// ───────────────────────────────────────────────────────────────────────────

function RouteSummary({
    depot = null,
    stops = [],
    optimizedStops = null,
    totalDistance = 0,
    osrmDistance = 0,
    hasOptimized = false,
    benchmarkData = null
}) {
    const displayStops = optimizedStops || stops || [];
    const distanceKm = Number(totalDistance || osrmDistance || 0);

    if (!depot || displayStops.length === 0 || !hasOptimized) {
        return null;
    }

    // Estimate driving duration at ~30 km/h urban fleet average
    const durationMin = Math.round(distanceKm * 2);
    const durationFormatted = durationMin > 60
        ? `${Math.floor(durationMin / 60)}h ${durationMin % 60}m`
        : `${durationMin} min`;

    const savingsPct = benchmarkData?.savingsPercent || 0;

    return (
        <div className="bg-slate-900 border border-slate-800 rounded p-3 space-y-2.5">
            {/* Header */}
            <div className="flex items-center justify-between border-b border-slate-800 pb-1.5">
                <span className="text-[11px] font-mono font-bold text-slate-300 uppercase tracking-wider">
                    Route Summary
                </span>
                <span className="text-[10px] font-mono font-semibold text-emerald-400 bg-emerald-950/60 px-1.5 py-0.2 rounded border border-emerald-800/80">
                    2-Opt Optimized
                </span>
            </div>

            {/* 4-Metric Operational Grid */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center">
                
                {/* Distance */}
                <div className="bg-slate-950 p-2 rounded border border-slate-800">
                    <span className="block text-[10px] font-mono text-slate-400 uppercase">Distance</span>
                    <span className="text-xs font-mono font-bold text-slate-100 mt-0.5 block">
                        {distanceKm.toFixed(2)} km
                    </span>
                </div>

                {/* Stops */}
                <div className="bg-slate-950 p-2 rounded border border-slate-800">
                    <span className="block text-[10px] font-mono text-slate-400 uppercase">Stops</span>
                    <span className="text-xs font-mono font-bold text-slate-100 mt-0.5 block">
                        {displayStops.length}
                    </span>
                </div>

                {/* Drive Time */}
                <div className="bg-slate-950 p-2 rounded border border-slate-800">
                    <span className="block text-[10px] font-mono text-slate-400 uppercase">Est. Time</span>
                    <span className="text-xs font-mono font-bold text-slate-100 mt-0.5 block">
                        {durationFormatted}
                    </span>
                </div>

                {/* Savings */}
                <div className="bg-slate-950 p-2 rounded border border-slate-800">
                    <span className="block text-[10px] font-mono text-slate-400 uppercase">Saved</span>
                    <span className="text-xs font-mono font-bold text-emerald-400 mt-0.5 block">
                        {savingsPct > 0 ? `+${savingsPct}%` : "0%"}
                    </span>
                </div>

            </div>

            {/* Depot & Hub metadata */}
            <div className="flex items-center justify-between text-[10px] font-mono text-slate-400 pt-0.5">
                <span>Hub Depot: <strong className="text-slate-200">{depot[0].toFixed(4)}, {depot[1].toFixed(4)}</strong></span>
                <span>OSRM Road Matrix</span>
            </div>
        </div>
    );
}

export default RouteSummary;
