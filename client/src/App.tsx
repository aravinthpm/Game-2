import {
  AlertTriangle,
  BarChart3,
  Clock,
  LayoutGrid,
  Layers,
  LineChart as LineChartIcon,
  Package,
  ShoppingCart,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { fetchGame, fetchScenarios, startGame, submitRoundDecisions } from './api';
import { AlgorithmPage } from './components/AlgorithmPage';
import { DecisionConsole } from './components/DecisionConsole';
import { DemandAnalysisPanel } from './components/DemandAnalysisPanel';
import { InventoryProjectionPanel } from './components/InventoryProjectionPanel';
import {
  clearLeaderboardAttempts,
  LeaderboardModal,
  loadLeaderboardAttempts,
  saveLeaderboardAttempt,
  type AttemptRecord,
} from './components/LeaderboardModal';
import { LeadTimeAnalysisPanel } from './components/LeadTimeAnalysisPanel';
import { ResultsScreen } from './components/ResultsScreen';
import { SingleCardPlayView } from './components/SingleCardPlayView';
import { StartScreen } from './components/StartScreen';
import { TopNav } from './components/TopNav';
import { TutorialModal } from './components/TutorialModal';
import type {
  CompletedGameReport,
  GameObservation,
  PlayerDecisionItem,
  ScenarioSummary,
  SkuId,
  SkuStatus,
} from './types';

const STORAGE_KEY = 'ltr_active_game_id';
const SEED_TAGS = ['ALPHA', 'DELTA', 'SIGMA', 'OMEGA', 'APEX', 'NOVA', 'PULSE'];

function randomSeedCode() {
  const tag = SEED_TAGS[Math.floor(Math.random() * SEED_TAGS.length)];
  const num = Math.floor(100 + Math.random() * 900);
  return `LTR-2026-${tag}-${num}`;
}

function makeDefaultDecisions(): Record<SkuId, PlayerDecisionItem> {
  return {
    SKU_A: { skuId: 'SKU_A', action: 'wait', quantity: 0, expeditePoId: null },
    SKU_B: { skuId: 'SKU_B', action: 'wait', quantity: 0, expeditePoId: null },
    SKU_C: { skuId: 'SKU_C', action: 'wait', quantity: 0, expeditePoId: null },
  };
}

function statusBadgeClass(status: SkuStatus): string {
  switch (status) {
    case 'Healthy':
      return 'bg-emerald-50 text-emerald-700 border-emerald-200';
    case 'Watch':
      return 'bg-amber-50 text-amber-700 border-amber-200';
    case 'At risk':
      return 'bg-orange-50 text-orange-700 border-orange-200';
    case 'Stockout':
      return 'bg-red-50 text-red-700 border-red-200';
  }
}

export function App() {
  const [scenarios, setScenarios] = useState<ScenarioSummary[]>([]);
  const [selectedScenarioId, setSelectedScenarioId] = useState('training_default');
  const [totalRounds, setTotalRounds] = useState<4 | 8 | 12>(4);
  const [playerName, setPlayerName] = useState('Planner Alpha');
  const [seedCode, setSeedCode] = useState('LTR-2026-ALPHA');
  const [observation, setObservation] = useState<GameObservation | null>(null);
  const [completedReport, setCompletedReport] =
    useState<CompletedGameReport | null>(null);

  const [viewMode, setViewMode] = useState<'single' | 'detailed'>('single');
  const [selectedSku, setSelectedSku] = useState<SkuId>('SKU_A');
  const [analysisTab, setAnalysisTab] = useState<
    'demand' | 'leadtime' | 'inventory'
  >('demand');
  const [decisions, setDecisions] =
    useState<Record<SkuId, PlayerDecisionItem>>(makeDefaultDecisions);
  const [tutorialOpen, setTutorialOpen] = useState(false);
  const [leaderboardOpen, setLeaderboardOpen] = useState(false);
  const [algorithmOpen, setAlgorithmOpen] = useState(false);
  const [attempts, setAttempts] = useState<AttemptRecord[]>(() =>
    loadLeaderboardAttempts()
  );
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetchScenarios()
      .then((list) => {
        setScenarios(list);
        if (list.length > 0) setSelectedScenarioId(list[0].id);
      })
      .catch(console.error);

    const savedId = localStorage.getItem(STORAGE_KEY);
    if (savedId) {
      fetchGame(savedId)
        .then((res) => {
          setObservation(res.observation);
          if (res.completedReport) setCompletedReport(res.completedReport);
        })
        .catch(() => localStorage.removeItem(STORAGE_KEY));
    }
  }, []);

  const recordCompletion = (report: CompletedGameReport) => {
    const refPolicy = report.benchmarks.find(
      (b) => b.policyId === 'gagan_labs_ref'
    );
    const updated = saveLeaderboardAttempt({
      id: report.observation.gameId,
      timestamp: new Date().toISOString(),
      playerName: report.observation.playerId || playerName,
      scenarioId: report.observation.scenarioId,
      scenarioName: report.observation.scenarioName,
      seedCode,
      score: report.results.score.totalScore,
      totalCost: report.results.overallCost.totalCost,
      fillRatePct: report.results.overallFillRate * 100,
      downtimeHours: report.results.totalDowntimeHours,
      ordersPlaced: report.results.totalOrdersPlaced,
      refScore: refPolicy?.score ?? 0,
    });
    setAttempts(updated);
  };

  const handleStart = async () => {
    setLoading(true);
    setError(null);
    try {
      const obs = await startGame(
        selectedScenarioId,
        seedCode,
        playerName.trim() || 'Planner Alpha',
        totalRounds
      );
      localStorage.setItem(STORAGE_KEY, obs.gameId);
      setObservation(obs);
      setCompletedReport(null);
      setDecisions(makeDefaultDecisions());
      setSelectedSku('SKU_A');
      setViewMode('single');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to start game');
    } finally {
      setLoading(false);
    }
  };

  const handleExit = () => {
    localStorage.removeItem(STORAGE_KEY);
    setObservation(null);
    setCompletedReport(null);
    setError(null);
  };

  const handleSubmitRound = async () => {
    if (!observation) return;
    setSubmitting(true);
    setError(null);
    try {
      const payload: PlayerDecisionItem[] = [
        decisions.SKU_A,
        decisions.SKU_B,
        decisions.SKU_C,
      ];
      const res = await submitRoundDecisions(observation.gameId, payload);
      setObservation(res.observation);
      setDecisions(makeDefaultDecisions());
      if (res.completedReport) {
        setCompletedReport(res.completedReport);
        recordCompletion(res.completedReport);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Submission failed');
    } finally {
      setSubmitting(false);
    }
  };

  if (algorithmOpen) {
    return <AlgorithmPage onBack={() => setAlgorithmOpen(false)} />;
  }

  if (!observation) {
    return (
      <>
        <StartScreen
          scenarios={scenarios}
          playerName={playerName}
          onPlayerNameChange={setPlayerName}
          seedCode={seedCode}
          onSeedCodeChange={setSeedCode}
          onRandomizeSeed={() => setSeedCode(randomSeedCode())}
          selectedScenarioId={selectedScenarioId}
          onSelectScenario={setSelectedScenarioId}
          totalRounds={totalRounds}
          onTotalRoundsChange={setTotalRounds}
          onStart={handleStart}
          onOpenTutorial={() => setTutorialOpen(true)}
          onOpenLeaderboard={() => setLeaderboardOpen(true)}
          onOpenAlgorithm={() => setAlgorithmOpen(true)}
          attempts={attempts}
          loading={loading}
        />
        <TutorialModal
          open={tutorialOpen}
          onClose={() => setTutorialOpen(false)}
        />
        <LeaderboardModal
          open={leaderboardOpen}
          onClose={() => setLeaderboardOpen(false)}
          attempts={attempts}
          onClear={() => {
            clearLeaderboardAttempts();
            setAttempts([]);
          }}
        />
      </>
    );
  }

  const activeSku = observation.skus[selectedSku];
  const skuList = Object.values(observation.skus);
  const currency = observation.costModel.currencySymbol;

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      <TopNav
        scenarioName={observation.scenarioName}
        currentRound={observation.currentRound}
        totalRounds={observation.totalRounds}
        currentDay={observation.currentDay}
        totalDays={observation.totalDays}
        remainingDecisions={observation.remainingDecisions}
        isCompleted={observation.status === 'completed'}
        onHelp={() => setTutorialOpen(true)}
        onAlgorithm={() => setAlgorithmOpen(true)}
        onExit={handleExit}
      />

      {completedReport ? (
        <ResultsScreen
          report={completedReport}
          seedCode={seedCode}
          onPlayAgain={handleExit}
          onOpenLeaderboard={() => setLeaderboardOpen(true)}
        />
      ) : (
        <main className="max-w-7xl mx-auto w-full px-4 sm:px-6 py-5 space-y-5">
          {/* Overall Situation Cards + View Mode Switch */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="text-xs text-slate-600">
              Planner: <strong className="text-slate-900">{observation.playerId}</strong> • Seed:{' '}
              <span className="font-mono font-semibold text-slate-800">{seedCode}</span>
            </div>
            <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5 text-xs shadow-2xs">
              <button
                type="button"
                onClick={() => setViewMode('single')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md font-semibold cursor-pointer ${
                  viewMode === 'single'
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <LayoutGrid className="w-3.5 h-3.5" />
                Single Card View
              </button>
              <button
                type="button"
                onClick={() => setViewMode('detailed')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md font-semibold cursor-pointer ${
                  viewMode === 'detailed'
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <LineChartIcon className="w-3.5 h-3.5" />
                Deep Analytics &amp; Charts
              </button>
            </div>
          </div>

          <section className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
            {[
              {
                label: 'Total On-Hand',
                value: `${observation.overallSituation.totalOnHand} units`,
                icon: Package,
              },
              {
                label: 'Total Open POs',
                value: `${observation.overallSituation.totalOpenPOs} units`,
                icon: ShoppingCart,
              },
              {
                label: 'Total Reserved',
                value: `${observation.overallSituation.totalReserved} units`,
                icon: Layers,
              },
              {
                label: 'SKUs at Risk',
                value: `${observation.overallSituation.projectedShortageRiskCount} / 3`,
                icon: AlertTriangle,
              },
              {
                label: 'POs Placed',
                value: `${observation.overallSituation.totalOrdersPlaced}`,
                icon: Clock,
              },
              {
                label: 'Est. Cost to Date',
                value: `${currency}${observation.overallSituation.currentEstimatedCost.toLocaleString()}`,
                icon: BarChart3,
              },
            ].map((card) => {
              const Icon = card.icon;
              return (
                <div
                  key={card.label}
                  className="bg-white border border-slate-200 rounded-xl p-3 shadow-2xs"
                >
                  <div className="flex items-center justify-between text-[11px] font-medium text-slate-500">
                    <span>{card.label}</span>
                    <Icon className="w-3.5 h-3.5 text-slate-400" />
                  </div>
                  <div className="mt-1 text-base font-bold text-slate-900">
                    {card.value}
                  </div>
                </div>
              );
            })}
          </section>

          {viewMode === 'single' ? (
            <SingleCardPlayView
              observation={observation}
              decisions={decisions}
              onChangeDecision={(skuId, next) =>
                setDecisions((prev) => ({ ...prev, [skuId]: next }))
              }
              onSubmit={handleSubmitRound}
              onInspectSku={(skuId) => {
                setSelectedSku(skuId);
                setViewMode('detailed');
              }}
              submitting={submitting}
              error={error}
            />
          ) : (
            <>
              <section className="grid md:grid-cols-3 gap-4">
                {skuList.map((sku) => {
                  const isSelected = sku.skuId === selectedSku;
                  return (
                    <button
                      key={sku.skuId}
                      type="button"
                      onClick={() => setSelectedSku(sku.skuId)}
                      className={`text-left p-4 rounded-xl border transition-all cursor-pointer ${
                        isSelected
                          ? 'bg-white border-slate-900 ring-1 ring-slate-900 shadow-sm'
                          : 'bg-white border-slate-200 hover:border-slate-300'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div>
                          <div className="text-sm font-bold text-slate-900">
                            {sku.name}
                          </div>
                          <div className="text-[11px] text-slate-500">
                            {sku.partCode} • {sku.supplierName}
                          </div>
                        </div>
                        <span
                          className={`text-[11px] font-semibold px-2.5 py-0.5 rounded-full border ${statusBadgeClass(
                            sku.status
                          )}`}
                        >
                          {sku.status}
                        </span>
                      </div>
                      <div className="mt-3 grid grid-cols-3 gap-2 text-xs pt-3 border-t border-slate-100">
                        <div>
                          <div className="text-[10px] text-slate-500">On-Hand</div>
                          <div className="font-semibold text-slate-900">
                            {sku.onHand}
                          </div>
                        </div>
                        <div>
                          <div className="text-[10px] text-slate-500">Open POs</div>
                          <div className="font-semibold text-slate-900">
                            {sku.openPoQuantity}
                          </div>
                        </div>
                        <div>
                          <div className="text-[10px] text-slate-500">Inv. Pos.</div>
                          <div className="font-bold text-blue-700">
                            {sku.inventoryPosition}
                          </div>
                        </div>
                      </div>
                    </button>
                  );
                })}
              </section>

              <section className="space-y-4">
                <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-2">
                  {[
                    { id: 'demand', label: '1. Historical Demand Analysis' },
                    { id: 'leadtime', label: '2. Supplier Lead-Time Analysis' },
                    { id: 'inventory', label: '3. Inventory Projection & Schedule' },
                  ].map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setAnalysisTab(tab.id as typeof analysisTab)}
                      className={`px-3.5 py-2 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
                        analysisTab === tab.id
                          ? 'bg-slate-900 text-white'
                          : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>

                {analysisTab === 'demand' && <DemandAnalysisPanel sku={activeSku} />}
                {analysisTab === 'leadtime' && (
                  <LeadTimeAnalysisPanel sku={activeSku} />
                )}
                {analysisTab === 'inventory' && (
                  <InventoryProjectionPanel
                    sku={activeSku}
                    currentDay={observation.currentDay}
                    totalDays={observation.totalDays}
                    proposedDecision={decisions[activeSku.skuId]}
                  />
                )}
              </section>

              <DecisionConsole
                observation={observation}
                decisions={decisions}
                onChangeDecision={(skuId, next) =>
                  setDecisions((prev) => ({ ...prev, [skuId]: next }))
                }
                onSubmit={handleSubmitRound}
                submitting={submitting}
                error={error}
              />
            </>
          )}
        </main>
      )}

      <TutorialModal
        open={tutorialOpen}
        onClose={() => setTutorialOpen(false)}
      />
      <LeaderboardModal
        open={leaderboardOpen}
        onClose={() => setLeaderboardOpen(false)}
        attempts={attempts}
        onClear={() => {
          clearLeaderboardAttempts();
          setAttempts([]);
        }}
      />
    </div>
  );
}

export default App;
