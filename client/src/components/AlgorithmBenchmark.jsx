// ─── AlgorithmBenchmark Component (Compact Operations Analytics Panel) ─────
//
// WHAT IT DOES:
//   Displays a clean comparative audit of the self-implemented algorithms
//   (Nearest-Neighbor Construction + 2-Opt Local Search) against naive order.
// ───────────────────────────────────────────────────────────────────────────

function AlgorithmBenchmark({ benchmarkData, onOpenVisualizer }) {
    if (!benchmarkData || !benchmarkData.naiveDistance) {
        return null;
    }

    const {
        naiveDistance,
        nnDistance,
        twoOptDistance,
        savingsPercent,
        executionTimeMs,
        swapCount,
        steps = [],
        co2SavedKg,
        fuelSavedLiters
    } = benchmarkData;

    const totalSwaps = swapCount ?? Math.max(0, steps.length - 1);

    return (
        <div className="bg-slate-900 border border-slate-800 rounded p-3 space-y-2.5">
            {/* Header */}
            <div className="flex items-center justify-between border-b border-slate-800 pb-1.5">
                <span className="text-[11px] font-mono font-bold text-slate-300 uppercase tracking-wider">
                    Algorithm Analytics
                </span>
                <span className="text-[10px] font-mono text-slate-400">
                    Solved in <strong className="text-slate-200">{executionTimeMs} ms</strong>
                </span>
            </div>

            {/* Comparison Table */}
            <div className="space-y-1 text-xs font-mono">
                {/* 1. Original */}
                <div className="flex items-center justify-between py-1 px-2 rounded bg-slate-950/80 border border-slate-800/80">
                    <span className="text-slate-400">Original Route (Naive)</span>
                    <span className="text-slate-300 font-semibold">{naiveDistance} km</span>
                </div>

                {/* 2. NN */}
                <div className="flex items-center justify-between py-1 px-2 rounded bg-slate-950/80 border border-slate-800/80">
                    <span className="text-slate-400">Nearest Neighbor <span className="text-[10px] text-slate-500">O(N²)</span></span>
                    <span className="text-slate-300 font-semibold">{nnDistance} km</span>
                </div>

                {/* 3. 2-Opt */}
                <div className="flex items-center justify-between py-1 px-2 rounded bg-slate-950 border border-blue-900/40">
                    <span className="text-blue-400 font-semibold">2-Opt Final <span className="text-[10px] text-slate-500">O(N³)</span></span>
                    <span className="text-emerald-400 font-bold">{twoOptDistance} km <span className="text-[10px] font-normal text-emerald-300 font-mono">(+{savingsPercent}% saved)</span></span>
                </div>
            </div>

            {/* Stats row */}
            <div className="grid grid-cols-2 gap-2 text-[11px] font-mono text-slate-400 pt-0.5">
                <div className="bg-slate-950 p-1.5 rounded border border-slate-800">
                    <span className="block text-[10px] text-slate-500">2-OPT SWAPS</span>
                    <span className="font-bold text-slate-200">{totalSwaps} untangle steps</span>
                </div>
                <div className="bg-slate-950 p-1.5 rounded border border-slate-800">
                    <span className="block text-[10px] text-slate-500">ESG IMPACT</span>
                    <span className="font-bold text-emerald-400">~{co2SavedKg || 0}kg CO₂ (~{fuelSavedLiters || 0}L)</span>
                </div>
            </div>

            {/* Visualizer Trigger Button */}
            {steps.length > 1 && onOpenVisualizer && (
                <button
                    type="button"
                    onClick={onOpenVisualizer}
                    className="w-full py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 hover:text-white text-xs font-semibold rounded border border-slate-700 transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
                >
                    <span>View Optimization Steps ({steps.length})</span>
                    <span>→</span>
                </button>
            )}
        </div>
    );
}

export default AlgorithmBenchmark;
