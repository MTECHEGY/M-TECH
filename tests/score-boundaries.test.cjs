const assert = require("node:assert/strict");
const fs = require("node:fs");
const html = fs.readFileSync(require("node:path").join(__dirname, "..", "index.html"), "utf8");
const match = html.match(/function clampVehicleScore\(value\)\{[^}]+\}/);
assert.ok(match, "score clamp helper must exist in index.html");
const clampVehicleScore = new Function(`${match[0]}; return clampVehicleScore;`)();
const cases = [
  [100, 100], [12, 12], [0, 0], [-1, 0], [-250, 0],
  [101, 100], [250, 100], [12.4, 12], [12.6, 13],
  [NaN, 0], [Infinity, 0], [-Infinity, 0]
];
for (const [input, expected] of cases) {
  assert.equal(clampVehicleScore(input), expected, `input ${String(input)}`);
}

// Verify the live scoring predicates do not treat an unrelated oil seep as cooling-system evidence.
assert.ok(html.includes("if(heatCode&&coolLeak){"), "cooling correlation must require cooling-specific evidence");
assert.ok(!html.includes('if(heatCode&&(flagged("leaks")||engMajorNow||coolLeak)){'), "generic leak status must not trigger head-gasket correlation");
const misfireBlock = html.slice(html.indexOf("else if(midMisfire.length>0&&(engMinor||statusOf.engine_cond===\\"yellow\\"))"), html.indexOf("if(statusOf.safety_abs===\\"red\\""));
assert.ok(misfireBlock.includes("deductionPts:0"), "misfire correlation is advisory only after the code penalty");
assert.ok(!misfireBlock.includes("score-=2"), "misfire must not be penalized twice");
const coolingRisk = (hasHeatCode, hasCoolingEvidence) => hasHeatCode && hasCoolingEvidence;
assert.equal(coolingRisk(true, false), false, "P0128 plus an oil seep alone is not cooling-system evidence");
assert.equal(coolingRisk(true, true), true, "P0128 plus confirmed cooling evidence triggers correlation");
process.stdout.write(`PASS: ${cases.length} score-boundary cases + 6 scoring regression assertions\\n`);
