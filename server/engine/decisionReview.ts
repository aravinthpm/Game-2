import type { SimulationState } from './simulation.js';
import type { DecisionReviewItem, SkuId } from './types.js';

export function buildDecisionReview(state: SimulationState): DecisionReviewItem[] {
  const items: DecisionReviewItem[] = [];

  for (const roundRec of state.roundHistory) {
    const startDay = roundRec.decisionDay + 1;
    const endDay = Math.min(
      state.scenario.totalDays,
      roundRec.decisionDay + state.scenario.roundDays
    );

    for (const dec of roundRec.decisions) {
      const skuCfg = state.scenario.skus.find((s) => s.id === dec.skuId)!;
      const rt = state.skuStates[dec.skuId];
      const invAtDec = roundRec.inventoryStateAtDecision[dec.skuId as SkuId];

      const roundSnaps = rt.inventoryHistory.filter(
        (s) => s.day >= startDay && s.day <= endDay
      );
      const roundDemand = roundSnaps.reduce((s, h) => s + h.demandQuantity, 0);
      const roundUnmet = roundSnaps.reduce((s, h) => s + h.unmetQuantity, 0);
      const roundReceived = roundSnaps.reduce((s, h) => s + h.receivedQuantity, 0);

      const whatPlayerKnew = `On-hand: ${invAtDec.onHand} units, Open POs: ${invAtDec.openPOs} units, Reserved: ${invAtDec.reserved}, Inventory Position: ${invAtDec.inventoryPosition} units. Recent 14-day avg demand: ${invAtDec.recentAvgDemand}/day; historical avg lead time: ${invAtDec.avgLeadTime} days.`;

      const whatPlayerDecided =
        dec.action === 'order'
          ? `Ordered ${dec.quantity} units${dec.expeditePoId ? ` + expedited ${dec.expeditePoId}` : ''}.`
          : `Waited (0 units ordered)${dec.expeditePoId ? ` + expedited ${dec.expeditePoId}` : ''}.`;

      const whatHappenedSubsequently = `Days ${startDay}–${endDay}: Consumed ${roundDemand} units, received ${roundReceived} units${roundUnmet > 0 ? `, experienced ${roundUnmet} units unmet demand (shortage)` : ', no shortages'}.`;

      // Evaluate reasonableness given ONLY information available at decisionDay (no hindsight bias)
      const expectedLeadTimeCover =
        invAtDec.recentAvgDemand * (invAtDec.avgLeadTime + 5);
      const daysRemaining = state.scenario.totalDays - roundRec.decisionDay;

      let assessment: DecisionReviewItem['assessment'] = 'Sound';
      let reasoning = '';
      let alternativeSuggestion = '';

      if (dec.action === 'wait') {
        if (
          invAtDec.inventoryPosition < expectedLeadTimeCover &&
          daysRemaining > invAtDec.avgLeadTime
        ) {
          assessment = 'Risky';
          reasoning = `At decision time, Inventory Position (${invAtDec.inventoryPosition}) was below estimated lead-time + review cover (~${Math.round(expectedLeadTimeCover)} units). Even if no shortage occurred immediately, waiting exposed production to lead-time and demand variability.`;
          alternativeSuggestion = `Ordering ${skuCfg.moq}–${skuCfg.moq + skuCfg.orderMultiple} units would have provided a safer buffer.`;
        } else {
          assessment = 'Sound';
          reasoning = `Inventory Position (${invAtDec.inventoryPosition}) was sufficient relative to visible demand and lead-time expectations${roundUnmet > 0 ? ', though an unexpected demand spike or late delivery still caused a shortage — an outcome of uncertainty rather than poor reasoning' : ''}.`;
          alternativeSuggestion = 'Waiting was justified given the visible buffer.';
        }
      } else {
        // Player ordered
        const projectedIpAfter = invAtDec.inventoryPosition + dec.quantity;
        if (
          projectedIpAfter >
          invAtDec.recentAvgDemand * Math.min(20, daysRemaining + 6) + 150
        ) {
          assessment = 'Suboptimal';
          reasoning = `Ordering ${dec.quantity} units pushed Inventory Position to ${projectedIpAfter} units, well above remaining horizon needs, increasing holding cost.`;
          alternativeSuggestion = `A smaller lot (e.g., ${skuCfg.moq} units) or waiting one round would have reduced excess holding cost.`;
        } else {
          assessment = 'Sound';
          reasoning = `Replenishing ${dec.quantity} units kept Inventory Position (${projectedIpAfter}) aligned with lead-time demand and uncertainty${roundUnmet > 0 ? '. Any short-term gap reflects supplier transit time or demand spikes that could not be prevented within lead time' : ''}.`;
          alternativeSuggestion = 'Decision was well-calibrated to visible risk.';
        }
      }

      items.push({
        round: roundRec.round,
        decisionDay: roundRec.decisionDay,
        skuId: dec.skuId,
        skuName: skuCfg.name,
        whatPlayerKnew,
        whatPlayerDecided,
        whatHappenedSubsequently,
        assessment,
        reasoning,
        alternativeSuggestion,
      });
    }
  }

  return items;
}
