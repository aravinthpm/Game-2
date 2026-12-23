import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import cors from 'cors';
import express from 'express';
import {
  loadGameSession,
  logRoundDecisions,
  saveGameSession,
} from '../db/store.js';
import { runAllBenchmarks } from '../engine/benchmarks.js';
import { buildDecisionReview } from '../engine/decisionReview.js';
import { hashSeedCode } from '../engine/prng.js';
import { listScenarios, loadScenario } from '../engine/scenarioLoader.js';
import { computeFinalPerformance } from '../engine/scoring.js';
import {
  advanceSimulationRound,
  buildObservation,
  createSimulationState,
  validateDecisions,
} from '../engine/simulation.js';
import type { CompletedGameReport, PlayerDecisionItem } from '../engine/types.js';

export function createApp() {
  const app = express();
  app.use(cors());
  app.use(express.json());

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', service: 'Lead Time Roulette Engine' });
  });

  /** List public & challenge scenarios (never exposes hidden evaluation scenarios) */
  app.get('/api/scenarios', (_req, res) => {
    const scenarios = listScenarios(false).map((s) => ({
      id: s.id,
      name: s.name,
      category: s.category,
      difficulty: s.difficulty,
      description: s.description,
      defaultSeed: s.defaultSeed,
      totalDays: s.totalDays,
      totalRounds: s.totalRounds,
      skuCount: s.skus.length,
    }));
    res.json({ scenarios });
  });

  /** Pre-game historical data & starting state preview (never exposes future values) */
  app.get('/api/scenarios/:scenarioId/preview', (req, res) => {
    try {
      const baseScenario = loadScenario(req.params.scenarioId);
      const roundsParam = Number(req.query.rounds);
      const totalRounds =
        roundsParam === 4 || roundsParam === 8 || roundsParam === 12
          ? roundsParam
          : baseScenario.totalRounds;
      const scenario = {
        ...baseScenario,
        totalRounds,
        totalDays: totalRounds * baseScenario.roundDays,
      };
      const seedParam = typeof req.query.seed === 'string' ? req.query.seed : '';
      const seedNum = seedParam
        ? /^\d+$/.test(seedParam.trim())
          ? Number(seedParam.trim())
          : hashSeedCode(seedParam)
        : scenario.defaultSeed;
      const previewState = createSimulationState(
        'preview',
        'preview',
        scenario,
        seedNum
      );
      res.json({
        observation: buildObservation(previewState),
      });
    } catch (err) {
      res.status(404).json({
        error: err instanceof Error ? err.message : 'Scenario not found',
      });
    }
  });

  /** Start a new game session */
  app.post('/api/games', (req, res) => {
    try {
      const scenarioId =
        typeof req.body?.scenarioId === 'string'
          ? req.body.scenarioId
          : 'training_default';
      const baseScenario = loadScenario(scenarioId);
      const roundsParam = Number(req.body?.totalRounds);
      const totalRounds =
        roundsParam === 4 || roundsParam === 8 || roundsParam === 12
          ? roundsParam
          : baseScenario.totalRounds;
      const scenario = {
        ...baseScenario,
        totalRounds,
        totalDays: totalRounds * baseScenario.roundDays,
      };
      let seed = scenario.defaultSeed;
      if (typeof req.body?.seedCode === 'string' && req.body.seedCode.trim()) {
        const raw = req.body.seedCode.trim();
        seed = /^\d+$/.test(raw) ? Number(raw) : hashSeedCode(raw);
      } else if (
        typeof req.body?.seed === 'number' &&
        Number.isFinite(req.body.seed)
      ) {
        seed = Math.floor(req.body.seed);
      }
      const playerId =
        typeof req.body?.playerId === 'string' && req.body.playerId.trim()
          ? req.body.playerId.trim().slice(0, 64)
          : `planner-${crypto.randomUUID().slice(0, 8)}`;

      const gameId = crypto.randomUUID();
      const state = createSimulationState(gameId, playerId, scenario, seed);
      saveGameSession(state);

      res.status(201).json({
        observation: buildObservation(state),
      });
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Failed to create game',
      });
    }
  });

  /** Restore game state (for page refresh persistence) */
  app.get('/api/games/:gameId', (req, res) => {
    const loaded = loadGameSession(req.params.gameId);
    if (!loaded) {
      res.status(404).json({ error: 'Game session not found' });
      return;
    }

    const obs = buildObservation(loaded.state);
    if (loaded.state.status === 'completed') {
      const results =
        loaded.results ?? computeFinalPerformance(loaded.state);
      const report: CompletedGameReport = {
        observation: obs,
        results,
        decisionReview: buildDecisionReview(loaded.state),
        benchmarks: runAllBenchmarks(
          loaded.state.scenario,
          loaded.state.seed,
          results.overallCost.totalCost,
          results.overallFillRate
        ),
      };
      res.json({ observation: obs, completedReport: report });
      return;
    }

    res.json({ observation: obs });
  });

  /** Submit round decisions and advance simulation */
  app.post('/api/games/:gameId/decide', (req, res) => {
    const loaded = loadGameSession(req.params.gameId);
    if (!loaded) {
      res.status(404).json({ error: 'Game session not found' });
      return;
    }

    const decisions = req.body?.decisions as PlayerDecisionItem[] | undefined;
    if (!Array.isArray(decisions)) {
      res.status(400).json({ error: 'decisions array is required' });
      return;
    }

    const validation = validateDecisions(loaded.state, decisions);
    if (!validation.valid) {
      res.status(400).json({ error: validation.error });
      return;
    }

    advanceSimulationRound(loaded.state, decisions);
    logRoundDecisions(loaded.state);

    const obs = buildObservation(loaded.state);
    if (loaded.state.status === 'completed') {
      const results = computeFinalPerformance(loaded.state);
      saveGameSession(loaded.state, results);
      const report: CompletedGameReport = {
        observation: obs,
        results,
        decisionReview: buildDecisionReview(loaded.state),
        benchmarks: runAllBenchmarks(
          loaded.state.scenario,
          loaded.state.seed,
          results.overallCost.totalCost,
          results.overallFillRate
        ),
      };
      res.json({ observation: obs, completedReport: report });
      return;
    }

    saveGameSession(loaded.state);
    res.json({ observation: obs });
  });

  /** Export historical dataset (for Python SDK / offline analysis; never exposes future values) */
  app.get('/api/games/:gameId/export', (req, res) => {
    const loaded = loadGameSession(req.params.gameId);
    if (!loaded) {
      res.status(404).json({ error: 'Game session not found' });
      return;
    }
    const obs = buildObservation(loaded.state);
    res.json({
      scenarioId: obs.scenarioId,
      seed: obs.seed,
      currentDay: obs.currentDay,
      skus: Object.values(obs.skus).map((s) => ({
        skuId: s.skuId,
        name: s.name,
        moq: s.moq,
        orderMultiple: s.orderMultiple,
        demandHistory: s.demandHistory,
        supplierHistory: s.supplierHistory,
      })),
    });
  });

  // Serve built frontend in production if present
  const clientDist = path.resolve(process.cwd(), 'client', 'dist');
  if (fs.existsSync(clientDist)) {
    app.use(express.static(clientDist));
    app.get('/{*splat}', (_req, res) => {
      res.sendFile(path.join(clientDist, 'index.html'));
    });
  }

  return app;
}

const isMain =
  process.argv[1] &&
  path.resolve(process.argv[1]).endsWith(path.join('api', 'server.ts'));

if (isMain) {
  const port = Number(process.env.PORT ?? 3001);
  const app = createApp();
  app.listen(port, () => {
    console.log(`Lead Time Roulette API listening on http://localhost:${port}`);
  });
}
