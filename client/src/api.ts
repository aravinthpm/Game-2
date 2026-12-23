import type {
  CompletedGameReport,
  GameObservation,
  PlayerDecisionItem,
  ScenarioSummary,
} from './types';

const API_BASE = '/api';

export async function fetchScenarios(): Promise<ScenarioSummary[]> {
  const res = await fetch(`${API_BASE}/scenarios`);
  if (!res.ok) throw new Error('Failed to load scenarios');
  const data = await res.json();
  return data.scenarios;
}

export async function fetchScenarioPreview(
  scenarioId: string,
  seedCode: string,
  totalRounds = 4
): Promise<GameObservation> {
  const params = new URLSearchParams();
  if (seedCode.trim()) params.set('seed', seedCode.trim());
  params.set('rounds', String(totalRounds));
  const res = await fetch(
    `${API_BASE}/scenarios/${encodeURIComponent(scenarioId)}/preview?${params.toString()}`
  );
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Failed to load scenario preview');
  return data.observation;
}

export async function startGame(
  scenarioId: string,
  seedCode?: string,
  playerId?: string,
  totalRounds = 4
): Promise<GameObservation> {
  const res = await fetch(`${API_BASE}/games`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ scenarioId, seedCode, playerId, totalRounds }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Failed to start game');
  return data.observation;
}

export async function fetchGame(gameId: string): Promise<{
  observation: GameObservation;
  completedReport?: CompletedGameReport;
}> {
  const res = await fetch(`${API_BASE}/games/${gameId}`);
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Failed to load game');
  return data;
}

export async function submitRoundDecisions(
  gameId: string,
  decisions: PlayerDecisionItem[]
): Promise<{
  observation: GameObservation;
  completedReport?: CompletedGameReport;
}> {
  const res = await fetch(`${API_BASE}/games/${gameId}/decide`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ decisions }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Invalid decision');
  return data;
}
