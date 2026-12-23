import { HelpCircle, LogOut } from 'lucide-react';

interface TopNavProps {
  scenarioName: string;
  currentRound: number;
  totalRounds: number;
  currentDay: number;
  totalDays: number;
  remainingDecisions: number;
  isCompleted: boolean;
  onHelp: () => void;
  onAlgorithm: () => void;
  onExit: () => void;
}

export function TopNav({
  scenarioName,
  currentRound,
  totalRounds,
  currentDay,
  totalDays,
  remainingDecisions,
  isCompleted,
  onHelp,
  onAlgorithm,
  onExit,
}: TopNavProps) {
  const progressPct = Math.round((currentDay / Math.max(1, totalDays)) * 100);

  return (
    <header className="bg-white border-b border-slate-200 sticky top-0 z-30">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-md bg-slate-900 text-white flex items-center justify-center font-bold text-xs">
            GL
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-sm font-bold text-slate-900">
                Lead Time Roulette
              </span>
              <span className="text-xs text-slate-400">|</span>
              <span className="text-xs font-medium text-slate-600">
                {scenarioName}
              </span>
            </div>
            <div className="text-[11px] text-slate-500">
              Material Planning Simulation
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-4 sm:gap-6">
          <div className="flex items-center gap-4 text-xs">
            <div>
              <div className="text-slate-500">Round</div>
              <div className="font-semibold text-slate-900">
                {isCompleted ? `Complete (${totalRounds}/${totalRounds})` : `${currentRound} of ${totalRounds}`}
              </div>
            </div>
            <div className="h-6 w-px bg-slate-200" />
            <div>
              <div className="text-slate-500">Simulated Day</div>
              <div className="font-semibold text-slate-900">
                Day {currentDay} / {totalDays}
              </div>
            </div>
            <div className="h-6 w-px bg-slate-200" />
            <div>
              <div className="text-slate-500">Remaining Decisions</div>
              <div className="font-semibold text-slate-900">
                {remainingDecisions}
              </div>
            </div>
          </div>

          <div className="hidden md:flex items-center gap-2 w-32">
            <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
              <div
                className="h-full bg-slate-800 transition-all duration-300"
                style={{ width: `${progressPct}%` }}
              />
            </div>
            <span className="text-xs font-medium text-slate-600 w-9 text-right">
              {progressPct}%
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onAlgorithm}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              Algorithm
            </button>
            <button
              type="button"
              onClick={onHelp}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              <HelpCircle className="w-3.5 h-3.5" />
              Help
            </button>
            <button
              type="button"
              onClick={onExit}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              Exit
            </button>
          </div>
        </div>
      </div>
    </header>
  );
}
