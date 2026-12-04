// Offline only: the source field names must come from the reviewed export manifest.
import { readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
const [input, output, answerField, selectionField] = process.argv.slice(2);
if (!input || !output || !answerField || !selectionField || input === output) throw Error('Usage: input output source-answer-field source-selection-field');
const session = JSON.parse(readFileSync(input, 'utf8'));
function convert(record, source, target, limit) {
  if (source === target || target in record || !Number.isInteger(record[source]) || record[source] < 0 || record[source] >= limit) throw Error('Unexpected stored format; stop and inspect export');
  record[target] = [record[source]];
  delete record[source];
}
const modules = new Map();
for (const batch of session.modules?.batches ?? []) {
  for (const module of batch.modules) {
    modules.set(module.id, module);
    if (module.type === 'multipleChoice') convert(module.content, answerField, 'correctIndices', module.content.choices.length);
  }
  batch.fingerprint = createHash('sha256').update(JSON.stringify(batch.modules.map(module => ({type:module.type, content:module.type === 'multipleChoice' ? {prompt:module.content.prompt,choices:module.content.choices,correctIndices:module.content.correctIndices,rationale:module.content.rationale} : module.content, knowledgeSourceRefs:module.knowledgeSourceRefs})))).digest('hex');
}
for (const attempt of session.modules?.attempts ?? []) {
  const module = modules.get(attempt.moduleId);
  if (module?.type !== 'multipleChoice') throw Error('Orphan attempt; stop and inspect export');
  convert(attempt, selectionField, 'choiceIndices', module.content.choices.length);
}
writeFileSync(output, JSON.stringify(session), {flag:'wx', mode:0o600});
