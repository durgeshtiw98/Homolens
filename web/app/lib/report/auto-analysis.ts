import type { Result } from './parse';
import type { ResearchOutput } from './store';
import { modelInputs } from './model-input';

/** Called only after the user confirms the report and opts in to the research demo. */
export async function runAutomaticAnalysis(results: Result[], age: number, sex: string, pregnant: string, signal: AbortSignal): Promise<ResearchOutput> {
  const inputs = modelInputs(results);
  if (!Number.isInteger(age) || age < 18 || age > 80 || !['female', 'male'].includes(sex) || !['unknown', 'no', 'yes'].includes(pregnant) || !Object.keys(inputs.features).length) throw new Error('Invalid research model inputs');
  const response = await fetch('/api/research-predict', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ age, sex, pregnant: pregnant === 'unknown' ? null : pregnant === 'yes', features: inputs.features, recent_tests: inputs.recent_tests }), cache: 'no-store', signal });
  if (!response.ok) throw new Error('Model unavailable');
  const output: ResearchOutput = await response.json();
  if (!Array.isArray(output.results) || !Array.isArray(output.disclaimers)) throw new Error('Unexpected model response');
  return output;
}
