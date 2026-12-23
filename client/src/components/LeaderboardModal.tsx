import { Trash2, Trophy, X } from 'lucide-react';

export interface AttemptRecord {
  id: string;
  timestamp: string;
  playerName: string;
  scenarioId: string;
  scenarioName: string;
  seedCode: string;
  score: number;
  totalCost: number;
  fillRatePct: number;
  downtimeHours: number;
  ordersPlaced: number;
  refScore: number;
}

const LB_STORAGE_KEY = 'ltr_leaderboard_attempts_v1';

export function loadLeaderboardAttempts(): AttemptRecord[] {
  try {
    const raw = localStorage.getItem(LB_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveLeaderboardAttempt(record: AttemptRecord): AttemptRecord[] {
  const existing = loadLeaderboardAttempts();
  if (existing.some((a) => a.id === record.id)) return existing;
  const next = [record, ...existing].slice(0, 100);
  localStorage.setItem(LB_STORAGE_KEY, JSON.stringify(next));
  return next;
}

export function clearLeaderboardAttempts(): void {
  localStorage.removeItem(LB_STORAGE_KEY);
}

interface LeaderboardModalProps {
  open: boolean;
  onClose: () => void;
  attempts: AttemptRecord[];
  onClear: () => void;
}

export function LeaderboardModal({
  open,
  onClose,
  attempts,
  onClear,
}: LeaderboardModalProps) {
  if (!open) return null;

  const sorted = [...attempts].sort((a, b) => b.score - a.score);

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
      <div className="bg-white rounded-xl border border-slate-200 shadow-xl max-w-4xl w-full max-h-[85vh] flex flex-col overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-amber-50 text-amber-600 flex items-center justify-center">
              <Trophy className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Planner Leaderboard
              </h2>
              <p className="text-xs text-slate-500">
                Local attempts ranked by Composite Score (0–100)
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {sorted.length > 0 && (
              <button
                type="button"
                onClick={onClear}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs font-medium text-slate-600 hover:bg-red-50 hover:text-red-700 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Clear
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-md text-slate-500 hover:bg-slate-100 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <div className="overflow-y-auto p-6">
          {sorted.length === 0 ? (
            <div className="text-center py-10 text-sm text-slate-500">
              No completed runs yet. Complete a 4-round simulation to record
              your score on the leaderboard!
            </div>
          ) : (
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                <tr>
                  <th className="py-2.5 px-3 font-semibold">#</th>
                  <th className="py-2.5 px-3 font-semibold">Planner</th>
                  <th className="py-2.5 px-3 font-semibold">Scenario / Seed</th>
                  <th className="py-2.5 px-3 font-semibold">Score</th>
                  <th className="py-2.5 px-3 font-semibold">Ref Policy</th>
                  <th className="py-2.5 px-3 font-semibold">Total Cost</th>
                  <th className="py-2.5 px-3 font-semibold">Fill Rate</th>
                  <th className="py-2.5 px-3 font-semibold">Downtime</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {sorted.map((a, idx) => (
                  <tr key={a.id} className="hover:bg-slate-50">
                    <td className="py-2.5 px-3 font-bold text-slate-700">
                      {idx + 1}
                    </td>
                    <td className="py-2.5 px-3 font-semibold text-slate-900">
                      {a.playerName}
                    </td>
                    <td className="py-2.5 px-3 text-slate-600">
                      <div>{a.scenarioName}</div>
                      <div className="font-mono text-[10px] text-slate-400">
                        {a.seedCode}
                      </div>
                    </td>
                    <td className="py-2.5 px-3 font-bold text-blue-700">
                      {a.score}
                    </td>
                    <td className="py-2.5 px-3 text-slate-600">{a.refScore}</td>
                    <td className="py-2.5 px-3 font-medium text-slate-900">
                      ₹{a.totalCost.toLocaleString()}
                    </td>
                    <td className="py-2.5 px-3">{a.fillRatePct.toFixed(1)}%</td>
                    <td className="py-2.5 px-3">{a.downtimeHours} hrs</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  );
}
