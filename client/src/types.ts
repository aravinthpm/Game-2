export type SkuId = 'SKU_A' | 'SKU_B' | 'SKU_C';
export type SkuStatus = 'Healthy' | 'Watch' | 'At risk' | 'Stockout';

export interface ScenarioSummary {
  id: string;
  name: string;
  category: string;
  difficulty: string;
  description: string;
  defaultSeed: number;
  totalDays: number;
  totalRounds: number;
  skuCount: number;
}

export interface CostModelConfig {
  holdingCostPerUnitPerDay: number;
  orderAdminCost: number;
  expediteFee: number;
  downtimeCostPerHour: number;
  currencySymbol: string;
  disclaimer: string;
}

export interface DemandRecord {
  day: number;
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
  actualReceiptDay?: number;
  actualReceiptDateLabel?: string;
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

export interface PlayerDecisionItem {
  skuId: SkuId;
  action: 'order' | 'wait';
  quantity: number;
  expeditePoId?: string | null;
}

export interface GameObservation {
  gameId: string;
  playerId: string;
  scenarioId: string;
  scenarioName: string;
  seed: number;
  status: 'in_progress' | 'completed';
  currentRound: number;
  currentDay: number;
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
  roundHistory: unknown[];
}

export interface SkuPerformanceMetrics {
  skuId: SkuId;
  skuName: string;
  totalCost: number;
  holdingCost: number;
  orderAdminCost: number;
  downtimeCost: number;
  expeditingCost: number;
  fillRate: number;
  productionContinuity: number;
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
  totalScore: number;
  productionContinuityScore: number;
  inventoryEfficiencyScore: number;
  operatingCostScore: number;
  planningDisciplineScore: number;
  meetsMinimumServiceLevel: boolean;
}

export interface FinalPerformanceResult {
  score: ScoreBreakdown;
  overallCost: {
    holdingCost: number;
    orderAdminCost: number;
    downtimeCost: number;
    expeditingCost: number;
    totalCost: number;
  };
  overallFillRate: number;
  overallContinuity: number;
  totalDowntimeHours: number;
  totalStockoutDays: number;
  averageInventory: number;
  totalOrdersPlaced: number;
  skuMetrics: Record<SkuId, SkuPerformanceMetrics>;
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
