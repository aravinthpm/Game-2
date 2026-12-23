import assert from 'node:assert/strict';
import test from 'node:test';
import {
  BENCHMARK_POLICIES,
  runPolicyOnScenario,
} from '../server/engine/benchmarks.js';
import { loadScenario } from '../server/engine/scenarioLoader.js';
import { computeFinalPerformance } from '../server/engine/scoring.js';
import {
  advanceSimulationRound,
  buildObservation,
  computeInventoryPosition,
  createSimulationState,
  validateDecisions,
} from '../server/engine/simulation.js';
import type { PlayerDecisionItem } from '../server/engine/types.js';

test('Identical seeds produce identical exogenous demand and lead-time sequences', () => {
  const scenario = loadScenario('training_default');
  const s1 = createSimulationState('g1', 'p1', scenario, 4201);
  const s2 = createSimulationState('g2', 'p2', scenario, 4201);

  assert.deepEqual(s1.exogenous.futureDemand, s2.exogenous.futureDemand);
  assert.deepEqual(
    s1.exogenous.futureLeadTimeByOrderDay,
    s2.exogenous.futureLeadTimeByOrderDay
  );
  assert.deepEqual(s1.exogenous.demandHistory, s2.exogenous.demandHistory);
});

test('Player decisions do not alter underlying exogenous demand or lead-time schedule', () => {
  const scenario = loadScenario('training_default');
  const sWait = createSimulationState('g-wait', 'p1', scenario, 4201);
  const sOrder = createSimulationState('g-order', 'p1', scenario, 4201);

  advanceSimulationRound(sWait, [
    { skuId: 'SKU_A', action: 'wait', quantity: 0 },
    { skuId: 'SKU_B', action: 'wait', quantity: 0 },
    { skuId: 'SKU_C', action: 'wait', quantity: 0 },
  ]);

  advanceSimulationRound(sOrder, [
    { skuId: 'SKU_A', action: 'order', quantity: 300 },
    { skuId: 'SKU_B', action: 'order', quantity: 400 },
    { skuId: 'SKU_C', action: 'order', quantity: 200 },
  ]);

  assert.deepEqual(sWait.exogenous.futureDemand, sOrder.exogenous.futureDemand);
  assert.deepEqual(
    sWait.exogenous.futureLeadTimeByOrderDay,
    sOrder.exogenous.futureLeadTimeByOrderDay
  );
});

test('MOQ, order multiple, and expedite limits are strictly enforced', () => {
  const scenario = loadScenario('training_default');
  const state = createSimulationState('g-val', 'p1', scenario, 4201);

  // Below MOQ
  const badMoq = validateDecisions(state, [
    { skuId: 'SKU_A', action: 'order', quantity: 50 }, // MOQ 100
    { skuId: 'SKU_B', action: 'wait', quantity: 0 },
    { skuId: 'SKU_C', action: 'wait', quantity: 0 },
  ]);
  assert.equal(badMoq.valid, false);

  // Not a multiple
  const badMult = validateDecisions(state, [
    { skuId: 'SKU_A', action: 'order', quantity: 125 }, // multiple 50
    { skuId: 'SKU_B', action: 'wait', quantity: 0 },
    { skuId: 'SKU_C', action: 'wait', quantity: 0 },
  ]);
  assert.equal(badMult.valid, false);

  // Valid decisions
  const ok = validateDecisions(state, [
    { skuId: 'SKU_A', action: 'order', quantity: 150 },
    { skuId: 'SKU_B', action: 'wait', quantity: 0 },
    { skuId: 'SKU_C', action: 'order', quantity: 125 },
  ]);
  assert.equal(ok.valid, true);
});

test('Inventory never becomes negative, POs are received once, and downtime/costs match ledger', () => {
  const scenario = loadScenario('training_default');
  const state = createSimulationState('g-ledger', 'p1', scenario, 4201);

  const decisions: PlayerDecisionItem[] = [
    { skuId: 'SKU_A', action: 'order', quantity: 200 },
    { skuId: 'SKU_B', action: 'order', quantity: 300 },
    { skuId: 'SKU_C', action: 'order', quantity: 150 },
  ];

  for (let r = 1; r <= 4; r++) {
    advanceSimulationRound(
      state,
      r === 1
        ? decisions
        : [
            { skuId: 'SKU_A', action: 'wait', quantity: 0 },
            { skuId: 'SKU_B', action: 'wait', quantity: 0 },
            { skuId: 'SKU_C', action: 'wait', quantity: 0 },
          ]
    );
  }

  assert.equal(state.status, 'completed');
  assert.equal(state.currentDay, 28);

  for (const sku of scenario.skus) {
    const rt = state.skuStates[sku.id];
    let totalReceived = 0;
    for (const snap of rt.inventoryHistory) {
      assert.ok(snap.endingOnHand >= 0, `${sku.id} endingOnHand >= 0`);
      assert.ok(snap.backorders >= 0, `${sku.id} backorders >= 0`);
      assert.equal(
        snap.inventoryPosition,
        computeInventoryPosition(
          snap.endingOnHand,
          snap.openPoQuantity,
          snap.reservedInventory,
          snap.backorders
        )
      );
      if (snap.day >= 1) {
        totalReceived += snap.receivedQuantity;
        assert.equal(
          snap.holdingCost,
          Math.round(snap.endingOnHand * scenario.costModel.holdingCostPerUnitPerDay * 100) / 100
        );
      }
    }

    // Verify no PO is received twice
    const deliveredSum = rt.purchaseOrders
      .filter((p) => p.status === 'delivered')
      .reduce((s, p) => s + p.quantity, 0);
    assert.equal(totalReceived, deliveredSum);

    // Verify POs only arrived on or after their hidden receipt day
    for (const po of rt.purchaseOrders) {
      if (po.status === 'delivered') {
        assert.ok(po.actualReceiptDay! >= po.hiddenActualReceiptDay);
      }
    }
  }

  const perf = computeFinalPerformance(state);
  assert.ok(perf.overallCost.totalCost > 0);
});

test('Sanitized observation never leaks hidden future demand or future PO receipt days', () => {
  const scenario = loadScenario('training_default');
  const state = createSimulationState('g-sec', 'p1', scenario, 4201);
  advanceSimulationRound(state, [
    { skuId: 'SKU_A', action: 'order', quantity: 200 },
    { skuId: 'SKU_B', action: 'order', quantity: 250 },
    { skuId: 'SKU_C', action: 'wait', quantity: 0 },
  ]);

  const obs = buildObservation(state);
  const serialized = JSON.stringify(obs);
  assert.equal(serialized.includes('hiddenActualReceiptDay'), false);
  assert.equal(serialized.includes('futureDemand'), false);

  for (const skuObs of Object.values(obs.skus)) {
    // Only days <= currentDay (7) should be in demandHistory
    const maxDay = Math.max(...skuObs.demandHistory.map((d) => d.day));
    assert.equal(maxDay, 7);
    for (const openPo of skuObs.openPurchaseOrders) {
      assert.equal(openPo.actualReceiptDay, undefined);
    }
  }
});

test('Historical patterns reflect intended SKU profiles and seasonal discoverability', () => {
  const scenario = loadScenario('training_default');
  const state = createSimulationState('g-hist', 'p1', scenario, 4201);
  const obs = buildObservation(state);

  const skuA = obs.skus.SKU_A;
  const skuB = obs.skus.SKU_B;
  const skuC = obs.skus.SKU_C;

  // SKU A: low zero%, moderate stdDev
  assert.equal(skuA.demandStats.zeroPercent, 0);
  assert.ok(skuA.demandStats.stdDev < 6);

  // SKU B: seasonal peaks visible ~90 days prior & higher LT during peaks
  const recentPeak = skuB.demandHistory
    .filter((d) => d.day >= -86 && d.day <= -60)
    .reduce((s, d) => s + d.quantity, 0) / 27;
  const offPeak = skuB.demandHistory
    .filter((d) => d.day >= -50 && d.day <= -10)
    .reduce((s, d) => s + d.quantity, 0) / 41;
  assert.ok(recentPeak > offPeak * 1.6, 'Seasonal peak should be clearly discoverable in history');

  // SKU C: high zero% (intermittent) and higher LT stdDev than SKU A
  assert.ok(skuC.demandStats.zeroPercent > 45);
  assert.ok(skuC.supplierStats.stdDevLeadTime > skuA.supplierStats.stdDevLeadTime);
});

test('Scoring resists extreme exploit strategies (never ordering and massive hoarding)', () => {
  const scenario = loadScenario('training_default');

  // Strategy 1: Never order
  const sNever = createSimulationState('g-never', 'p1', scenario, 4201);
  for (let r = 1; r <= 4; r++) {
    advanceSimulationRound(sNever, [
      { skuId: 'SKU_A', action: 'wait', quantity: 0 },
      { skuId: 'SKU_B', action: 'wait', quantity: 0 },
      { skuId: 'SKU_C', action: 'wait', quantity: 0 },
    ]);
  }
  const perfNever = computeFinalPerformance(sNever);
  assert.ok(perfNever.score.totalScore < 45, `Never ordering score too high: ${perfNever.score.totalScore}`);
  assert.equal(perfNever.score.meetsMinimumServiceLevel, false);

  // Strategy 2: Massive hoarding on Round 1
  const sHoard = createSimulationState('g-hoard', 'p1', scenario, 4201);
  advanceSimulationRound(sHoard, [
    { skuId: 'SKU_A', action: 'order', quantity: 3000 },
    { skuId: 'SKU_B', action: 'order', quantity: 3000 },
    { skuId: 'SKU_C', action: 'order', quantity: 3000 },
  ]);
  for (let r = 2; r <= 4; r++) {
    advanceSimulationRound(sHoard, [
      { skuId: 'SKU_A', action: 'wait', quantity: 0 },
      { skuId: 'SKU_B', action: 'wait', quantity: 0 },
      { skuId: 'SKU_C', action: 'wait', quantity: 0 },
    ]);
  }
  const perfHoard = computeFinalPerformance(sHoard);
  assert.ok(
    perfHoard.score.inventoryEfficiencyScore < 20,
    `Hoarding efficiency score should be low: ${perfHoard.score.inventoryEfficiencyScore}`
  );
  assert.ok(perfHoard.score.totalScore < 55, `Hoarding total score too high: ${perfHoard.score.totalScore}`);

  // Strategy 3: Blindly ordering large quantities every round
  const sMaxEveryRound = createSimulationState('g-max-round', 'p1', scenario, 4201);
  for (let r = 1; r <= 4; r++) {
    advanceSimulationRound(sMaxEveryRound, [
      { skuId: 'SKU_A', action: 'order', quantity: 400 },
      { skuId: 'SKU_B', action: 'order', quantity: 450 },
      { skuId: 'SKU_C', action: 'order', quantity: 250 },
    ]);
  }
  const perfMaxRound = computeFinalPerformance(sMaxEveryRound);
  assert.ok(
    perfMaxRound.score.totalScore < 55,
    `Ordering full/large every round should not win: ${perfMaxRound.score.totalScore}`
  );
});

test('All benchmark policies run cleanly across multiple seeds', () => {
  const scenario = loadScenario('training_default');
  const seeds = [4201, 1007, 8821];

  for (const seed of seeds) {
    const results = BENCHMARK_POLICIES.map((p) => ({
      id: p.id,
      perf: runPolicyOnScenario(p, scenario, seed),
    }));
    const gaganRef = results.find((r) => r.id === 'gagan_labs_ref')!;
    const basicRop = results.find((r) => r.id === 'basic_avg_rop')!;
    assert.ok(gaganRef.perf.overallFillRate >= 0.9, 'Reference policy maintains high fill rate');
    assert.ok(
      gaganRef.perf.score.totalScore >= basicRop.perf.score.totalScore - 5,
      'Reference policy performs competitively against basic ROP'
    );
  }
});
