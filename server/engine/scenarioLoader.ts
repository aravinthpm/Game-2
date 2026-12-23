import fs from 'node:fs';
import path from 'node:path';
import type { ScenarioConfig } from './types.js';

const SCENARIOS_DIR = path.resolve(process.cwd(), 'scenarios');

export function listScenarios(includeHidden = false): ScenarioConfig[] {
  if (!fs.existsSync(SCENARIOS_DIR)) return [];
  const files = fs.readdirSync(SCENARIOS_DIR).filter((f) => f.endsWith('.json'));
  const scenarios: ScenarioConfig[] = [];
  for (const file of files) {
    const raw = fs.readFileSync(path.join(SCENARIOS_DIR, file), 'utf-8');
    const parsed = JSON.parse(raw) as ScenarioConfig;
    if (!includeHidden && parsed.category === 'hidden_evaluation') continue;
    scenarios.push(parsed);
  }
  return scenarios.sort((a, b) => a.id.localeCompare(b.id));
}

export function loadScenario(scenarioId: string): ScenarioConfig {
  const filePath = path.join(SCENARIOS_DIR, `${scenarioId}.json`);
  if (!fs.existsSync(filePath)) {
    throw new Error(`Scenario '${scenarioId}' not found`);
  }
  const raw = fs.readFileSync(filePath, 'utf-8');
  return JSON.parse(raw) as ScenarioConfig;
}
