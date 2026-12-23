import {
  formatDayLabel,
  generateExogenousScenario,
  type GeneratedExogenousScenario,
} from './scenarioGenerator.js';
import { computeDemandStats, computeSupplierStats } from './stats.js';
import type {
  CostRecord,
  GameObservation,
  InternalPurchaseOrder,
  InventorySnapshot,
  PlayerDecisionItem,
  ProductionRequirement,
  PurchaseOrder,
  RoundDecisionRecord,
  ScenarioConfig,
  SkuConfig,
  SkuId,
  SkuObservation,
  SkuStatus,
} from './types.js';

export interface SkuRuntimeState {
  onHand: number;
  reserved: number;
  backorders: number;
  purchaseOrders: InternalPurchaseOrder[];
  inventoryHistory: InventorySnapshot[];
  totalOrderAdminCost: number;
  totalExpeditingCost: number;
  ordersPlaced: number;
  poSequence: number;
}

export interface SimulationState {
  gameId: string;
  playerId: string;
  scenario: ScenarioConfig;
  seed: number;
  exogenous: GeneratedExogenousScenario;
  status: 'in_progress' | 'completed';
  currentRound: number; // 1..4
  currentDay: number; // 0, 7, 14, 21, 28
  expeditesUsed: number;
  skuStates: Record<SkuId, SkuRuntimeState>;
  roundHistory: RoundDecisionRecord[];
}

export function computeInventoryPosition(
  onHand: number,
  openPoQuantity: number,
  reserved: number,
  backorders: number
): number {
  return onHand + openPoQuantity - reserved - backorders;
}

export function createSimulationState(
  gameId: string,
  playerId: string,
  scenario: ScenarioConfig,
  seed?: number
): SimulationState {
  const actualSeed = seed ?? scenario.defaultSeed;
  const exogenous = generateExogenousScenario(scenario, actualSeed);

  const skuStates = {} as Record<SkuId, SkuRuntimeState>;
  for (const sku of scenario.skus) {
    const pos: InternalPurchaseOrder[] = [];
    let seq = 2001;
    if (sku.initialOpenPO) {
      const init = sku.initialOpenPO;
      pos.push({
        poId: `PO-${sku.id.slice(-1)}-${seq++}`,
        skuId: sku.id,
        orderDay: init.orderDay,
        orderDateLabel: formatDayLabel(init.orderDay),
        promisedDay: init.orderDay + init.promisedLeadTime,
        promisedDateLabel: formatDayLabel(init.orderDay + init.promisedLeadTime),
        quantity: init.quantity,
        expedited: false,
        status: 'open',
        hiddenActualReceiptDay: init.orderDay + init.actualLeadTime,
        hiddenOriginalReceiptDay: init.orderDay + init.actualLeadTime,
      });
    }

    const openPoQty = pos.reduce((s, p) => s + p.quantity, 0);
    const initialSnapshot: InventorySnapshot = {
      day: 0,
      dateLabel: formatDayLabel(0),
      skuId: sku.id,
      startingOnHand: sku.initialOnHand,
      receivedQuantity: 0,
      demandQuantity: 0,
      allocatedQuantity: 0,
      unmetQuantity: 0,
      endingOnHand: sku.initialOnHand,
      reservedInventory: sku.initialReserved,
      openPoQuantity: openPoQty,
      backorders: 0,
      inventoryPosition: computeInventoryPosition(
        sku.initialOnHand,
        openPoQty,
        sku.initialReserved,
        0
      ),
      downtimeHours: 0,
      holdingCost: 0,
      downtimeCost: 0,
    };

    skuStates[sku.id] = {
      onHand: sku.initialOnHand,
      reserved: sku.initialReserved,
      backorders: 0,
      purchaseOrders: pos,
      inventoryHistory: [initialSnapshot],
      totalOrderAdminCost: 0,
      totalExpeditingCost: 0,
      ordersPlaced: 0,
      poSequence: seq,
    };
  }

  return {
    gameId,
    playerId,
    scenario,
    seed: actualSeed,
    exogenous,
    status: 'in_progress',
    currentRound: 1,
    currentDay: 0,
    expeditesUsed: 0,
    skuStates,
    roundHistory: [],
  };
}

export function validateDecisions(
  state: SimulationState,
  decisions: PlayerDecisionItem[]
): { valid: boolean; error?: string } {
  if (state.status !== 'in_progress') {
    return { valid: false, error: 'Game is already completed.' };
  }

  const skuMap = new Map<SkuId, SkuConfig>();
  for (const s of state.scenario.skus) skuMap.set(s.id, s);

  if (decisions.length !== state.scenario.skus.length) {
    return {
      valid: false,
      error: `Decisions must be submitted for all ${state.scenario.skus.length} SKUs.`,
    };
  }

  const seen = new Set<SkuId>();
  let expeditesRequested = 0;

  for (const dec of decisions) {
    if (seen.has(dec.skuId)) {
      return { valid: false, error: `Duplicate decision for ${dec.skuId}.` };
    }
    seen.add(dec.skuId);

    const skuCfg = skuMap.get(dec.skuId);
    if (!skuCfg) {
      return { valid: false, error: `Unknown SKU ${dec.skuId}.` };
    }

    if (dec.action === 'wait') {
      if (dec.quantity !== 0) {
        return {
          valid: false,
          error: `${skuCfg.name}: Wait action must have quantity 0.`,
        };
      }
    } else if (dec.action === 'order') {
      if (!Number.isInteger(dec.quantity) || dec.quantity < skuCfg.moq) {
        return {
          valid: false,
          error: `${skuCfg.name}: Order quantity (${dec.quantity}) must be at least MOQ (${skuCfg.moq}).`,
        };
      }
      if (dec.quantity % skuCfg.orderMultiple !== 0) {
        return {
          valid: false,
          error: `${skuCfg.name}: Order quantity (${dec.quantity}) must be a multiple of ${skuCfg.orderMultiple}.`,
        };
      }
    } else {
      return { valid: false, error: `Invalid action '${dec.action}'.` };
    }

    if (dec.expeditePoId) {
      if (!state.scenario.expeditingEnabled) {
        return { valid: false, error: 'Expediting is disabled in this scenario.' };
      }
      const rt = state.skuStates[dec.skuId];
      const targetPo = rt.purchaseOrders.find(
        (p) => p.poId === dec.expeditePoId && p.status === 'open'
      );
      if (!targetPo) {
        return {
          valid: false,
          error: `${skuCfg.name}: Open PO '${dec.expeditePoId}' not found.`,
        };
      }
      if (targetPo.expedited) {
        return {
          valid: false,
          error: `${skuCfg.name}: PO '${dec.expeditePoId}' is already expedited.`,
        };
      }
      expeditesRequested++;
    }
  }

  if (state.expeditesUsed + expeditesRequested > state.scenario.maxExpeditesPerGame) {
    return {
      valid: false,
      error: `Exceeds maximum expedites allowed per game (${state.scenario.maxExpeditesPerGame}).`,
    };
  }

  return { valid: true };
}

/**
 * Applies validated round decisions and advances the simulation by roundDays (7 days).
 * Daily order of operations (Section 11.4):
 * 1. Receive orders due that day
 * 2. Calculate required material consumption
 * 3. Allocate available stock (to backorders + today's demand)
 * 4. Record shortages & unmet requirements
 * 5. Calculate production downtime
 * 6. Calculate daily holding cost & carry forward remaining inventory and backorders
 */
export function advanceSimulationRound(
  state: SimulationState,
  decisions: PlayerDecisionItem[]
): void {
  const validation = validateDecisions(state, decisions);
  if (!validation.valid) {
    throw new Error(validation.error);
  }

  const decisionDay = state.currentDay;

  // Record snapshot of what player knew at decision time
  const inventoryStateAtDecision = {} as RoundDecisionRecord['inventoryStateAtDecision'];
  for (const sku of state.scenario.skus) {
    const rt = state.skuStates[sku.id];
    const openPoQty = rt.purchaseOrders
      .filter((p) => p.status === 'open')
      .reduce((s, p) => s + p.quantity, 0);
    const visibleDemand = getVisibleDemandRecords(state, sku.id);
    const dStats = computeDemandStats(visibleDemand);
    const sStats = computeSupplierStats(getVisibleSupplierRecords(state, sku.id));
    inventoryStateAtDecision[sku.id] = {
      onHand: rt.onHand,
      reserved: rt.reserved,
      openPOs: openPoQty,
      backorders: rt.backorders,
      inventoryPosition: computeInventoryPosition(
        rt.onHand,
        openPoQty,
        rt.reserved,
        rt.backorders
      ),
      recentAvgDemand: dStats.recentMovingAvg,
      avgLeadTime: sStats.averageLeadTime,
    };
  }

  state.roundHistory.push({
    round: state.currentRound,
    decisionDay,
    decisions: decisions.map((d) => ({ ...d })),
    inventoryStateAtDecision,
  });

  // Process player decisions (create POs and apply expedites)
  for (const dec of decisions) {
    const skuCfg = state.scenario.skus.find((s) => s.id === dec.skuId)!;
    const rt = state.skuStates[dec.skuId];

    if (dec.expeditePoId) {
      const po = rt.purchaseOrders.find(
        (p) => p.poId === dec.expeditePoId && p.status === 'open'
      );
      if (po && !po.expedited) {
        po.expedited = true;
        const reduction =
          state.exogenous.futureExpediteReductionByOrderDay[dec.skuId][
            Math.max(0, decisionDay)
          ] ?? 1;
        // Expediting improves delivery-time distribution but never guarantees immediate delivery (at least decisionDay + 2)
        po.hiddenActualReceiptDay = Math.max(
          decisionDay + 2,
          po.hiddenActualReceiptDay - reduction
        );
        rt.totalExpeditingCost += state.scenario.costModel.expediteFee;
        state.expeditesUsed += 1;
      }
    }

    if (dec.action === 'order' && dec.quantity > 0) {
      const actualLt =
        state.exogenous.futureLeadTimeByOrderDay[dec.skuId][decisionDay] ??
        skuCfg.leadTimeProfile.promisedDays;
      const promisedLt = skuCfg.leadTimeProfile.promisedDays;
      const receiptDay = decisionDay + actualLt;
      const po: InternalPurchaseOrder = {
        poId: `PO-${dec.skuId.slice(-1)}-${rt.poSequence++}`,
        skuId: dec.skuId,
        orderDay: decisionDay,
        orderDateLabel: formatDayLabel(decisionDay),
        promisedDay: decisionDay + promisedLt,
        promisedDateLabel: formatDayLabel(decisionDay + promisedLt),
        quantity: dec.quantity,
        expedited: false,
        status: 'open',
        hiddenActualReceiptDay: receiptDay,
        hiddenOriginalReceiptDay: receiptDay,
      };
      rt.purchaseOrders.push(po);
      rt.totalOrderAdminCost += state.scenario.costModel.orderAdminCost;
      rt.ordersPlaced += 1;
    }
  }

  // Advance simulated days
  const startDay = state.currentDay + 1;
  const endDay = Math.min(
    state.scenario.totalDays,
    state.currentDay + state.scenario.roundDays
  );

  for (let day = startDay; day <= endDay; day++) {
    for (const sku of state.scenario.skus) {
      const rt = state.skuStates[sku.id];
      const startingOnHand = rt.onHand;

      // 1. Receive orders due today (never received twice)
      let receivedToday = 0;
      for (const po of rt.purchaseOrders) {
        if (po.status === 'open' && po.hiddenActualReceiptDay <= day) {
          po.status = 'delivered';
          po.actualReceiptDay = day;
          po.actualReceiptDateLabel = formatDayLabel(day);
          receivedToday += po.quantity;
        }
      }
      rt.onHand += receivedToday;

      // 2. Calculate required material consumption
      const demandToday = state.exogenous.futureDemand[sku.id][day - 1] ?? 0;
      const totalRequired = demandToday + rt.backorders;

      // 3. Allocate available stock (never allow negative onHand)
      const allocated = Math.min(rt.onHand, totalRequired);
      rt.onHand -= allocated;
      const unmet = totalRequired - allocated;

      // 4. Record shortages & update backorders
      rt.backorders = unmet;

      // 5. Calculate production downtime from unmet material requirements
      const downtimeHours =
        unmet > 0 ? unmet / sku.consumptionRatePerHour : 0;
      const downtimeCost =
        downtimeHours * state.scenario.costModel.downtimeCostPerHour;

      // 6. Holding cost on ending on-hand inventory
      const holdingCost =
        rt.onHand * state.scenario.costModel.holdingCostPerUnitPerDay;

      const openPoQty = rt.purchaseOrders
        .filter((p) => p.status === 'open')
        .reduce((s, p) => s + p.quantity, 0);

      rt.inventoryHistory.push({
        day,
        dateLabel: formatDayLabel(day),
        skuId: sku.id,
        startingOnHand,
        receivedQuantity: receivedToday,
        demandQuantity: demandToday,
        allocatedQuantity: allocated,
        unmetQuantity: unmet,
        endingOnHand: rt.onHand,
        reservedInventory: rt.reserved,
        openPoQuantity: openPoQty,
        backorders: rt.backorders,
        inventoryPosition: computeInventoryPosition(
          rt.onHand,
          openPoQty,
          rt.reserved,
          rt.backorders
        ),
        downtimeHours: Math.round(downtimeHours * 100) / 100,
        holdingCost: Math.round(holdingCost * 100) / 100,
        downtimeCost: Math.round(downtimeCost * 100) / 100,
      });
    }
  }

  state.currentDay = endDay;
  if (state.currentRound >= state.scenario.totalRounds || endDay >= state.scenario.totalDays) {
    state.status = 'completed';
  } else {
    state.currentRound += 1;
  }
}

export function getVisibleDemandRecords(state: SimulationState, skuId: SkuId) {
  const hist = state.exogenous.demandHistory[skuId];
  const rt = state.skuStates[skuId];
  // Append observed simulation days (day >= 1)
  const observed = rt.inventoryHistory
    .filter((snap) => snap.day >= 1)
    .map((snap) => ({
      day: snap.day,
      dateLabel: snap.dateLabel,
      quantity: snap.demandQuantity,
    }));
  return [...hist, ...observed];
}

export function getVisibleSupplierRecords(state: SimulationState, skuId: SkuId) {
  const hist = state.exogenous.supplierHistory[skuId];
  const rt = state.skuStates[skuId];
  const deliveredInGame = rt.purchaseOrders
    .filter((p) => p.status === 'delivered' && p.actualReceiptDay !== undefined)
    .map((p) => {
      const actualLt = p.actualReceiptDay! - p.orderDay;
      const promisedLt = p.promisedDay - p.orderDay;
      return {
        poId: p.poId,
        skuId,
        orderDay: p.orderDay,
        orderDateLabel: p.orderDateLabel,
        promisedDay: p.promisedDay,
        promisedDateLabel: p.promisedDateLabel,
        actualReceiptDay: p.actualReceiptDay!,
        actualReceiptDateLabel: p.actualReceiptDateLabel!,
        promisedLeadTime: promisedLt,
        actualLeadTime: actualLt,
        delayDays: Math.max(0, actualLt - promisedLt),
        onTime: actualLt <= promisedLt,
        quantity: p.quantity,
      };
    });
  return [...hist, ...deliveredInGame];
}

function sanitizePO(po: InternalPurchaseOrder): PurchaseOrder {
  const base: PurchaseOrder = {
    poId: po.poId,
    skuId: po.skuId,
    orderDay: po.orderDay,
    orderDateLabel: po.orderDateLabel,
    promisedDay: po.promisedDay,
    promisedDateLabel: po.promisedDateLabel,
    quantity: po.quantity,
    expedited: po.expedited,
    status: po.status,
  };
  if (po.status === 'delivered') {
    base.actualReceiptDay = po.actualReceiptDay;
    base.actualReceiptDateLabel = po.actualReceiptDateLabel;
  }
  return base;
}

function computeSkuStatus(
  onHand: number,
  backorders: number,
  inventoryPosition: number,
  avgDailyDemand: number,
  avgLeadTime: number
): SkuStatus {
  if (onHand === 0 || backorders > 0) return 'Stockout';
  const coverDays = avgDailyDemand > 0 ? onHand / avgDailyDemand : 30;
  const ipCoverDays = avgDailyDemand > 0 ? inventoryPosition / avgDailyDemand : 30;
  if (coverDays < Math.max(2, avgLeadTime * 0.65) || ipCoverDays < avgLeadTime + 2) {
    return 'At risk';
  }
  if (coverDays < avgLeadTime + 2.5 || ipCoverDays < avgLeadTime + 6) {
    return 'Watch';
  }
  return 'Healthy';
}

export function buildObservation(state: SimulationState): GameObservation {
  const skusObs = {} as Record<SkuId, SkuObservation>;
  let totalOnHand = 0;
  let totalOpenPOs = 0;
  let totalReserved = 0;
  let projectedShortageRiskCount = 0;
  let totalOrdersPlaced = 0;
  let currentEstimatedCost = 0;

  for (const sku of state.scenario.skus) {
    const rt = state.skuStates[sku.id];
    const visibleDemand = getVisibleDemandRecords(state, sku.id);
    const visibleSupplier = getVisibleSupplierRecords(state, sku.id);
    const demandStats = computeDemandStats(visibleDemand);
    const supplierStats = computeSupplierStats(visibleSupplier);

    const openPOs = rt.purchaseOrders
      .filter((p) => p.status === 'open')
      .map(sanitizePO);
    const deliveredPOs = rt.purchaseOrders
      .filter((p) => p.status === 'delivered')
      .map(sanitizePO);

    const openPoQty = openPOs.reduce((s, p) => s + p.quantity, 0);
    const ip = computeInventoryPosition(
      rt.onHand,
      openPoQty,
      rt.reserved,
      rt.backorders
    );
    const status = computeSkuStatus(
      rt.onHand,
      rt.backorders,
      ip,
      demandStats.average,
      supplierStats.averageLeadTime
    );

    // Production schedule: actual for past days (1..currentDay), nominal baseline plan for future days
    // NEVER exposes hidden future actual demand!
    const productionSchedule: ProductionRequirement[] = [];
    const nominalPlan = Math.round(demandStats.average);
    for (let d = 1; d <= state.scenario.totalDays; d++) {
      const snap = rt.inventoryHistory.find((s) => s.day === d);
      if (snap) {
        productionSchedule.push({
          day: d,
          dateLabel: snap.dateLabel,
          requiredQuantity: snap.demandQuantity,
          isActual: true,
        });
      } else {
        productionSchedule.push({
          day: d,
          dateLabel: formatDayLabel(d),
          requiredQuantity: nominalPlan,
          isActual: false,
        });
      }
    }

    const holdingToDate = rt.inventoryHistory.reduce((s, h) => s + h.holdingCost, 0);
    const downtimeToDate = rt.inventoryHistory.reduce((s, h) => s + h.downtimeCost, 0);
    currentEstimatedCost +=
      holdingToDate + downtimeToDate + rt.totalOrderAdminCost + rt.totalExpeditingCost;

    totalOnHand += rt.onHand;
    totalOpenPOs += openPoQty;
    totalReserved += rt.reserved;
    totalOrdersPlaced += rt.ordersPlaced;
    if (status === 'At risk' || status === 'Stockout') {
      projectedShortageRiskCount += 1;
    }

    skusObs[sku.id] = {
      skuId: sku.id,
      name: sku.name,
      partCode: sku.partCode,
      unit: sku.unit,
      supplierName: sku.supplierName,
      moq: sku.moq,
      orderMultiple: sku.orderMultiple,
      consumptionRatePerHour: sku.consumptionRatePerHour,
      onHand: rt.onHand,
      reserved: rt.reserved,
      openPoQuantity: openPoQty,
      backorders: rt.backorders,
      inventoryPosition: ip,
      status,
      demandStats,
      supplierStats,
      demandHistory: visibleDemand,
      supplierHistory: visibleSupplier,
      openPurchaseOrders: openPOs,
      deliveredPurchaseOrders: deliveredPOs,
      inventoryHistory: [...rt.inventoryHistory],
      productionSchedule,
    };
  }

  return {
    gameId: state.gameId,
    playerId: state.playerId,
    scenarioId: state.scenario.id,
    scenarioName: state.scenario.name,
    seed: state.seed,
    status: state.status,
    currentRound: state.currentRound,
    currentDay: state.currentDay,
    totalDays: state.scenario.totalDays,
    totalRounds: state.scenario.totalRounds,
    remainingDecisions:
      state.status === 'completed'
        ? 0
        : state.scenario.totalRounds - state.currentRound + 1,
    expeditingEnabled: state.scenario.expeditingEnabled,
    expeditesRemaining: Math.max(
      0,
      state.scenario.maxExpeditesPerGame - state.expeditesUsed
    ),
    costModel: state.scenario.costModel,
    overallSituation: {
      totalOnHand,
      totalOpenPOs,
      totalReserved,
      projectedShortageRiskCount,
      totalOrdersPlaced,
      currentEstimatedCost: Math.round(currentEstimatedCost * 100) / 100,
    },
    skus: skusObs,
    roundHistory: [...state.roundHistory],
  };
}

export function getCostBreakdownForState(state: SimulationState): CostRecord {
  let holdingCost = 0;
  let orderAdminCost = 0;
  let downtimeCost = 0;
  let expeditingCost = 0;

  for (const sku of state.scenario.skus) {
    const rt = state.skuStates[sku.id];
    holdingCost += rt.inventoryHistory.reduce((s, h) => s + h.holdingCost, 0);
    downtimeCost += rt.inventoryHistory.reduce((s, h) => s + h.downtimeCost, 0);
    orderAdminCost += rt.totalOrderAdminCost;
    expeditingCost += rt.totalExpeditingCost;
  }

  const totalCost = holdingCost + orderAdminCost + downtimeCost + expeditingCost;
  return {
    holdingCost: Math.round(holdingCost * 100) / 100,
    orderAdminCost: Math.round(orderAdminCost * 100) / 100,
    downtimeCost: Math.round(downtimeCost * 100) / 100,
    expeditingCost: Math.round(expeditingCost * 100) / 100,
    totalCost: Math.round(totalCost * 100) / 100,
  };
}
