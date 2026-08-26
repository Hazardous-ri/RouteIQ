import { useState, useEffect } from "react";

// ─── AlgorithmVisualizer Component (Enterprise Modal Dialog) ────────────────
//
// WHAT IT DOES:
//   An interactive playback controller that lets dispatchers step through each
//   2-Opt improvement step in sequence.
// ───────────────────────────────────────────────────────────────────────────

function AlgorithmVisualizer({ isOpen = false, steps = [], onClose, onSelectStep }) {
    const [currentStepIndex, setCurrentStepIndex] = useState(0);
    const [isPlaying, setIsPlaying] = useState(false);

    const totalSteps = steps.length;
    const currentStep = steps[currentStepIndex] || steps[0];

    // Whenever currentStepIndex changes, notify parent to update map polyline
    useEffect(() => {
        if (currentStep && onSelectStep) {
            onSelectStep(currentStep);
        }
    }, [currentStepIndex, currentStep, onSelectStep]);

    // Auto-play effect
    useEffect(() => {
        if (!isPlaying || totalSteps === 0) return;

        const interval = setInterval(() => {
            setCurrentStepIndex((prev) => {
                if (prev >= totalSteps - 1) {
                    setIsPlaying(false);
                    return prev;
                }
                return prev + 1;
            });
        }, 1000);

        return () => clearInterval(interval);
    }, [isPlaying, totalSteps]);

    if (!isOpen || totalSteps === 0 || !currentStep) {
        return null;
    }

    function handlePrev() {
        setIsPlaying(false);
        setCurrentStepIndex((prev) => Math.max(0, prev - 1));
    }

    function handleNext() {
        setIsPlaying(false);
        setCurrentStepIndex((prev) => Math.min(totalSteps - 1, prev + 1));
    }

    function handleTogglePlay() {
        if (currentStepIndex >= totalSteps - 1) {
            setCurrentStepIndex(0);
        }
        setIsPlaying((prev) => !prev);
    }

    function handleReset() {
        setIsPlaying(false);
        setCurrentStepIndex(0);
    }

    return (
        <div className="fixed inset-0 z-[2000] bg-black/70 flex items-center justify-center p-4">
            <div className="bg-slate-900 border border-slate-700 rounded-lg w-full max-w-lg shadow-2xl p-4 space-y-3.5 text-slate-100">
                
                {/* Modal Header */}
                <div className="flex items-center justify-between border-b border-slate-800 pb-2.5">
                    <div>
                        <h3 className="text-xs font-mono font-bold uppercase tracking-wider text-slate-100">
                            2-Opt Optimization Visualizer
                        </h3>
                        <p className="text-[11px] font-mono text-slate-400 mt-0.5">
                            Step {currentStepIndex + 1} of {totalSteps}
                        </p>
                    </div>

                    <button
                        onClick={onClose}
                        className="px-2 py-1 bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-white rounded text-xs font-mono transition-colors cursor-pointer"
                        title="Close Modal"
                    >
                        ✕ Close
                    </button>
                </div>

                {/* Step Info Box */}
                <div className="bg-slate-950 p-3 rounded border border-slate-800 space-y-1">
                    <div className="flex items-center justify-between text-xs font-mono">
                        <span className="font-semibold text-blue-400">
                            {currentStep.type === "initial" ? "Initial Nearest-Neighbor Tour" : `2-Opt Improvement Step #${currentStepIndex}`}
                        </span>
                        <span className="font-bold text-slate-200">
                            {Math.round((currentStep.distance || 0) * 100) / 100} km
                        </span>
                    </div>
                    <p className="text-xs text-slate-300">
                        {currentStep.description || "Iterative 2-Opt local search untangling crossing edges."}
                    </p>
                </div>

                {/* Scrub Progress Bar */}
                <div className="space-y-1">
                    <div className="w-full bg-slate-800 rounded-full h-1.5 overflow-hidden">
                        <div
                            className="bg-blue-500 h-1.5 rounded-full transition-all duration-300"
                            style={{ width: `${((currentStepIndex + 1) / totalSteps) * 100}%` }}
                        />
                    </div>
                    <div className="flex justify-between text-[10px] font-mono text-slate-500">
                        <span>Step 1 (Start)</span>
                        <span>Step {totalSteps} (Optimized)</span>
                    </div>
                </div>

                {/* Controls Toolbar */}
                <div className="flex items-center justify-between pt-1 border-t border-slate-800">
                    <button
                        onClick={handleReset}
                        className="px-2.5 py-1 text-xs font-medium text-slate-400 hover:text-white bg-slate-800 hover:bg-slate-700 border border-slate-700 rounded transition-colors cursor-pointer"
                    >
                        Reset
                    </button>

                    <div className="flex items-center gap-1.5">
                        <button
                            onClick={handlePrev}
                            disabled={currentStepIndex === 0}
                            className="px-3 py-1 text-xs font-medium bg-slate-800 hover:bg-slate-700 disabled:opacity-40 disabled:cursor-not-allowed border border-slate-700 rounded transition-colors cursor-pointer"
                        >
                            ⏮ Prev
                        </button>

                        <button
                            onClick={handleTogglePlay}
                            className="px-4 py-1 text-xs font-bold bg-blue-600 hover:bg-blue-500 text-white rounded transition-colors cursor-pointer"
                        >
                            {isPlaying ? "⏸ Pause" : "▶ Play"}
                        </button>

                        <button
                            onClick={handleNext}
                            disabled={currentStepIndex === totalSteps - 1}
                            className="px-3 py-1 text-xs font-medium bg-slate-800 hover:bg-slate-700 disabled:opacity-40 disabled:cursor-not-allowed border border-slate-700 rounded transition-colors cursor-pointer"
                        >
                            Next ⏭
                        </button>
                    </div>

                    <span className="text-[11px] font-mono text-slate-500">
                        Speed: 1.0s
                    </span>
                </div>

            </div>
        </div>
    );
}

export default AlgorithmVisualizer;
