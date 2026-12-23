export type SkuId = 'SKU_A' | 'SKU_B' | 'SKU_C';

export type SkuStatus = 'Healthy' | 'Watch' | 'At risk' | 'Stockout';

export interface CostModelConfig {
  holdingCostPerUnitPerDay: number;
  orderAdminCost: number;
  expediteFee: number;
  downtimeCostPerHour: number;
  currencySymbol: string;
  disclaimer: string;
}

export interface DemandProfileConfig {
  type: 'stable' | 'seasonal' | 'intermittent';
  baseMean: number;
  stdDev: number;
  minDemand?: number;
  peakMean?: number;
  cycleDays?: number;
  peakDurationDays?: number;
  phaseOffsetDays?: number;
  zeroProb?: number;
  spikeProb?: number;
  spikeMin?: number;
  spikeMax?: number;
}

export interface LeadTimeProfileConfig {
  type: 'predictable' | 'seasonal_correlated' | 'variable';
  promisedDays: number;
  meanDays: number;
  stdDevDays: number;
  peakMeanDays?: number;
  peakStdDevDays?: number;
  minDays: number;
  maxDays: number;
}

export interface InitialPOConfig {
  orderDay: number;
  promisedLeadTime: number;
  actualLeadTime: number;
  quantity: number;
}

export interface SkuConfig {
  id: SkuId;
  name: string;
  partCode: string;
  unit: string;
  supplierName: string;
  moq: number;
  orderMultiple: number;
  consumptionRatePerHour: number;
  initialOnHand: number;
  initialReserved: number;
  initialOpenPO: InitialPOConfig | null;
  demandProfile: DemandProfileConfig;
  leadTimeProfile: LeadTimeProfileConfig;
}

export interface ScenarioConfig {
  id: string;
  name: string;
  category: 'public_training' | 'replayable_challenge' | 'hidden_evaluation';
  difficulty: string;
  description: string;
  defaultSeed: number;
  historyDays: number;
  totalDays: number;
  roundDays: number;
  totalRounds: number;
  expeditingEnabled: boolean;
  maxExpeditesPerGame: number;
  costModel: CostModelConfig;
  skus: SkuConfig[];
}

export interface DemandRecord {
  day: number; // negative for historical (-365..-1), 1..28 for simulation
  dateLabel: string;
  quantity: number;
}

export interface SupplierDeliveryRecord {
  poId: string;
  skuId: SkuId;
  orderDay: number;
  orderDateLabel: string;
  promisedDay: number;
  promisedDateLabel: string;
  actualReceiptDay: number;
  actualReceiptDateLabel: string;
  promisedLeadTime: number;
  actualLeadTime: number;
  delayDays: number;
  onTime: boolean;
  quantity: number;
}

export interface PurchaseOrder {
  poId: string;
  skuId: SkuId;
  orderDay: number;
  orderDateLabel: string;
  promisedDay: number;
  promisedDateLabel: string;
  quantity: number;
  expedited: boolean;
  status: 'open' | 'delivered';
  actualReceiptDay?: number; // only populated once delivered in public view
  actualReceiptDateLabel?: string;
}

/** Internal PO with hidden receipt day stored only on server */
export interface InternalPurchaseOrder extends PurchaseOrder {
  hiddenActualReceiptDay: number;
  hiddenOriginalReceiptDay: number;
}

export interface InventorySnapshot {
  day: number;
  dateLabel: string;
  skuId: SkuId;
  startingOnHand: number;
  receivedQuantity: number;
  demandQuantity: number;
  allocatedQuantity: number;
  unmetQuantity: number;
  endingOnHand: number;
  reservedInventory: number;
  openPoQuantity: number;
  backorders: number;
  inventoryPosition: number;
  downtimeHours: number;
  holdingCost: number;
  downtimeCost: number;
}

export interface ProductionRequirement {
  day: number;
  dateLabel: string;
  requiredQuantity: number;
  isActual: boolean;
}

export interface PlayerDecisionItem {
  skuId: SkuId;
  action: 'order' | 'wait';
  quantity: number;
  expeditePoId?: string | null;
}

export interface RoundDecisionRecord {
  round: number;
  decisionDay: number;
  decisions: PlayerDecisionItem[];
  inventoryStateAtDecision: Record<
    SkuId,
    {
      onHand: number;
      reserved: number;
      openPOs: number;
      backorders: number;
      inventoryPosition: number;
      recentAvgDemand: number;
      avgLeadTime: number;
    }
  >;
}

export interface CostRecord {
  holdingCost: number;
  orderAdminCost: number;
  downtimeCost: number;
  expeditingCost: number;
  totalCost: number;
}

export interface SkuPerformanceMetrics {
  skuId: SkuId;
  skuName: string;
  totalCost: number;
  holdingCost: number;
  orderAdminCost: number;
  downtimeCost: number;
  expeditingCost: number;
  fillRate: number; // 0..1
  productionContinuity: number; // 0..1
  stockoutDays: number;
  downtimeHours: number;
  averageInventory: number;
  endingInventory: number;
  excessInventory: number;
  ordersPlaced: number;
  totalDemand: number;
  totalAllocated: number;
  totalUnmet: number;
}

export interface ScoreBreakdown {
  totalScore: number; // 0..100
  productionContinuityScore: number; // 0..100 (weight 40%)
  inventoryEfficiencyScore: number; // 0..100 (weight 25%)
  operatingCostScore: number; // 0..100 (weight 25%)
  planningDisciplineScore: number; // 0..100 (weight 10%)
  meetsMinimumServiceLevel: boolean;
}

export interface FinalPerformanceResult {
  score: ScoreBreakdown;
  overallCost: CostRecord;
  overallFillRate: number;
  overallContinuity: number;
  totalDowntimeHours: number;
  totalStockoutDays: number;
  averageInventory: number;
  totalOrdersPlaced: number;
  skuMetrics: Record<SkuId, SkuPerformanceMetrics>;
}

export interface DemandStats {
  average: number;
  median: number;
  stdDev: number;
  min: number;
  max: number;
  zeroPercent: number;
  recentMovingAvg: number;
}

export interface SupplierStats {
  averageLeadTime: number;
  medianLeadTime: number;
  stdDevLeadTime: number;
  minLeadTime: number;
  maxLeadTime: number;
  p90LeadTime: number;
  onTimePercent: number;
  avgDelayWhenLate: number;
}

export interface SkuObservation {
  skuId: SkuId;
  name: string;
  partCode: string;
  unit: string;
  supplierName: string;
  moq: number;
  orderMultiple: number;
  consumptionRatePerHour: number;
  onHand: number;
  reserved: number;
  openPoQuantity: number;
  backorders: number;
  inventoryPosition: number;
  status: SkuStatus;
  demandStats: DemandStats;
  supplierStats: SupplierStats;
  demandHistory: DemandRecord[];
  supplierHistory: SupplierDeliveryRecord[];
  openPurchaseOrders: PurchaseOrder[];
  deliveredPurchaseOrders: PurchaseOrder[];
  inventoryHistory: InventorySnapshot[];
  productionSchedule: ProductionRequirement[];
}

export interface GameObservation {
  gameId: string;
  playerId: string;
  scenarioId: string;
  scenarioName: string;
  seed: number;
  status: 'in_progress' | 'completed';
  currentRound: number; // 1..4 (or 4 when completed)
  currentDay: number; // 0, 7, 14, 21, 28
  totalDays: number;
  totalRounds: number;
  remainingDecisions: number;
  expeditingEnabled: boolean;
  expeditesRemaining: number;
  costModel: CostModelConfig;
  overallSituation: {
    totalOnHand: number;
    totalOpenPOs: number;
    totalReserved: number;
    projectedShortageRiskCount: number;
    totalOrdersPlaced: number;
    currentEstimatedCost: number;
  };
  skus: Record<SkuId, SkuObservation>;
  roundHistory: RoundDecisionRecord[];
}

export interface DecisionReviewItem {
  round: number;
  decisionDay: number;
  skuId: SkuId;
  skuName: string;
  whatPlayerKnew: string;
  whatPlayerDecided: string;
  whatHappenedSubsequently: string;
  assessment: 'Sound' | 'Suboptimal' | 'Risky';
  reasoning: string;
  alternativeSuggestion: string;
}

export interface BenchmarkComparisonItem {
  policyId: string;
  policyName: string;
  description: string;
  totalCost: number;
  fillRate: number;
  downtimeHours: number;
  averageInventory: number;
  ordersPlaced: number;
  score: number;
  costDifferenceVsPlayer: number;
  serviceLevelDifferenceVsPlayer: number;
}

export interface CompletedGameReport {
  observation: GameObservation;
  results: FinalPerformanceResult;
  decisionReview: DecisionReviewItem[];
  benchmarks: BenchmarkComparisonItem[];
}
