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
process.stdout.write(`PASS: ${cases.length} score-boundary cases\n`);
