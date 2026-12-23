import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
import type { SimulationState } from '../engine/simulation.js';
import type { FinalPerformanceResult } from '../engine/types.js';

const DATA_DIR = path.resolve(process.cwd(), 'data');
if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

const db = new DatabaseSync(path.join(DATA_DIR, 'lead_time_roulette.db'));

db.exec(`
  CREATE TABLE IF NOT EXISTS game_sessions (
    game_id TEXT PRIMARY KEY,
    player_id TEXT NOT NULL,
    scenario_id TEXT NOT NULL,
    seed INTEGER NOT NULL,
    status TEXT NOT NULL,
    current_round INTEGER NOT NULL,
    current_day INTEGER NOT NULL,
    state_json TEXT NOT NULL,
    results_json TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS player_decisions_log (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    game_id TEXT NOT NULL,
    player_id TEXT NOT NULL,
    scenario_id TEXT NOT NULL,
    seed INTEGER NOT NULL,
    round INTEGER NOT NULL,
    sku_id TEXT NOT NULL,
    action TEXT NOT NULL,
    quantity INTEGER NOT NULL,
    expedite_po_id TEXT,
    inventory_position_before INTEGER NOT NULL,
    created_at TEXT NOT NULL
  );
`);

export function saveGameSession(
  state: SimulationState,
  results?: FinalPerformanceResult
): void {
  const now = new Date().toISOString();
  const stmt = db.prepare(`
    INSERT INTO game_sessions (
      game_id, player_id, scenario_id, seed, status,
      current_round, current_day, state_json, results_json,
      created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(game_id) DO UPDATE SET
      status = excluded.status,
      current_round = excluded.current_round,
      current_day = excluded.current_day,
      state_json = excluded.state_json,
      results_json = excluded.results_json,
      updated_at = excluded.updated_at
  `);

  stmt.run(
    state.gameId,
    state.playerId,
    state.scenario.id,
    state.seed,
    state.status,
    state.currentRound,
    state.currentDay,
    JSON.stringify(state),
    results ? JSON.stringify(results) : null,
    now,
    now
  );
}

export function loadGameSession(gameId: string): {
  state: SimulationState;
  results: FinalPerformanceResult | null;
} | null {
  const stmt = db.prepare(
    'SELECT state_json, results_json FROM game_sessions WHERE game_id = ?'
  );
  const row = stmt.get(gameId) as
    | { state_json: string; results_json: string | null }
    | undefined;
  if (!row) return null;
  return {
    state: JSON.parse(row.state_json) as SimulationState,
    results: row.results_json
      ? (JSON.parse(row.results_json) as FinalPerformanceResult)
      : null,
  };
}

export function logRoundDecisions(state: SimulationState): void {
  const latest = state.roundHistory[state.roundHistory.length - 1];
  if (!latest) return;
  const now = new Date().toISOString();
  const stmt = db.prepare(`
    INSERT INTO player_decisions_log (
      game_id, player_id, scenario_id, seed, round,
      sku_id, action, quantity, expedite_po_id,
      inventory_position_before, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  for (const dec of latest.decisions) {
    const ip =
      latest.inventoryStateAtDecision[dec.skuId]?.inventoryPosition ?? 0;
    stmt.run(
      state.gameId,
      state.playerId,
      state.scenario.id,
      state.seed,
      latest.round,
      dec.skuId,
      dec.action,
      dec.quantity,
      dec.expeditePoId ?? null,
      ip,
      now
    );
  }
}
