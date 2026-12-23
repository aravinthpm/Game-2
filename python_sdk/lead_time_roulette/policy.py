from __future__ import annotations

from abc import ABC, abstractmethod
from typing import Any, Dict, TypedDict


class SkuDecision(TypedDict):
    action: str  # "order" | "wait"
    quantity: int


class ReplenishmentPolicy(ABC):
    """Base class for Lead Time Roulette algorithmic replenishment policies."""

    @abstractmethod
    def decide(self, observation: Dict[str, Any]) -> Dict[str, SkuDecision]:
        """
        Given a sanitized game observation (historical demand, historical supplier
        deliveries, current inventory state, and open POs — never future hidden data),
        return a decision dictionary keyed by SKU ID.
        """
        raise NotImplementedError


class BaselineRopPolicy(ReplenishmentPolicy):
    """Example policy using empirical average demand and lead time."""

    def decide(self, observation: Dict[str, Any]) -> Dict[str, SkuDecision]:
        decisions: Dict[str, SkuDecision] = {}
        for sku_id, sku in observation.get("skus", {}).items():
            avg_d = sku["demandStats"]["average"]
            avg_lt = sku["supplierStats"]["averageLeadTime"]
            ip = sku["inventoryPosition"]
            moq = sku["moq"]
            multiple = sku["orderMultiple"]

            rop = avg_d * (avg_lt + 3)
            if ip <= rop:
                raw = max(moq, round(avg_d * (avg_lt + 8) - ip))
                qty = ((raw + multiple - 1) // multiple) * multiple
                decisions[sku_id] = {"action": "order", "quantity": int(qty)}
            else:
                decisions[sku_id] = {"action": "wait", "quantity": 0}
        return decisions
