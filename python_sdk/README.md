# Lead Time Roulette — Python Policy SDK (Preview)

This directory defines the `ReplenishmentPolicy` interface for future **Python Build Mode** and algorithmic benchmarking on Gagan Labs Decision Intelligence Games.

## Interface

Implement `ReplenishmentPolicy.decide(observation)` returning:

```python
{
    "SKU_A": {"action": "order", "quantity": 300},
    "SKU_B": {"action": "order", "quantity": 500},
    "SKU_C": {"action": "wait", "quantity": 0},
}
```

You can export historical datasets from any active game session via:
`GET /api/games/{gameId}/export`
