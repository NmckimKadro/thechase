// Evens out src/sim/ai-calibration.ts from race-calibrate output: tracks where
// the bot finishes worse than the mean get a slower AI, better a faster one.
// node tools/lead-probe/adjust.mjs '{"lone-pine":3.3,...}' [gain=0.0025] [cap=0.02] [target=mean]
import { readFileSync, writeFileSync } from 'node:fs';
const res = JSON.parse(process.argv[2]);
const gain = Number(process.argv[3] ?? 0.0025);
const cap = Number(process.argv[4] ?? 0.02);
const file = 'src/sim/ai-calibration.ts';
let src = readFileSync(file, 'utf8');
const vals = Object.values(res);
const mean = process.argv[5] ? Number(process.argv[5]) : vals.reduce((a, b) => a + b, 0) / vals.length;
for (const [id, p] of Object.entries(res)) {
  const re = new RegExp(`('?${id}'?): ([0-9.]+),`);
  const m = src.match(re);
  if (!m) continue;
  const d = Math.max(-cap, Math.min(cap, (p - mean) * gain));
  const k = Math.round((Number(m[2]) * (1 - d)) * 10000) / 10000;
  src = src.replace(re, `$1: ${k},`);
  console.log(id, p.toFixed(1), m[2], '->', k);
}
console.log('mean', mean.toFixed(2));
writeFileSync(file, src);
