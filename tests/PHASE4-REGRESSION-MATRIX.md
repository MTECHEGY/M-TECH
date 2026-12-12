# M-TECH Phase 4 — Regression Test Matrix

Baseline: `main` at `7ce680e9d91811e3f78b177b3d98183d4c1888e5`
Work branch: `phase4-dtc-structural-tests`

## DTC classification and calculation

| Case | Expected result |
|---|---|
| P0335 CKP alone | Engine electrical/sensor fault; moderate deduction; no automatic engine-mechanical red |
| P0340 CMP alone | Engine electrical/sensor fault; moderate deduction; no automatic engine-mechanical red |
| P0715 input speed sensor alone | Transmission electronic/sensor fault; yellow diagnostic status; no internal gearbox verdict |
| P0720 output speed sensor alone | Transmission electronic/sensor fault; yellow diagnostic status; no internal gearbox verdict |
| P0700 alone | TCM diagnostic request; inspect companion TCM codes; no automatic internal damage verdict |
| P0841 alone | Pressure sensor/circuit diagnosis; no automatic internal gearbox verdict |
| P0715 + P0720 | One combined electronic-transmission deduction, capped at 8; no duplicate generic DTC deduction |
| P0730 alone | Heavy/internal transmission fault; red DTC status and critical restriction |
| P0776 alone | Valve-body/pressure-control class; heavy transmission treatment |
| P0730 + P0720 | Heavy-code penalty counted once; sensor code is not counted again in the generic DTC bucket |
| P0016 alone | Core engine timing fault remains severe |
| P0300 alone | Misfire remains a maintenance/ignition diagnosis unless corroborated by mechanical symptoms |
| Engine condition red + core engine DTC | Mechanical engine deduction is not duplicated by a second core-DTC deduction |
| Transmission condition red + sensor DTC | One combined transmission-critical deduction; no separate red-condition duplicate |

## Structural verdict

| Case | Expected result |
|---|---|
| One structural yellow | Proportional 3-point deduction; excluded from generic yellow buckets |
| Multiple structural yellows | 3 points each, capped at 12; no duplicate yellow deduction |
| One structural red | Hard-critical restriction; explicit no-buy recommendation pending specialist review |
| Structural red + outer-body filler | Structural verdict takes priority; outer-body summary cannot override it |
| Multiple structural reds | Hard-critical restriction remains; no contradictory positive purchase recommendation |

## Guardrails

- Market pricing data, micron/Zn data, and the 81 paint ranges are untouched.
- General condition scale remains 80–120.
- Electronic-only transmission codes do not force red or trigger the heavy-transmission score cap.
- Heavy transmission codes remain distinct from external sensors and diagnostic communication codes.
- No test case permits a positive buy recommendation when a core structural red finding exists.

## Execution status

- JavaScript syntax parsing: all 4 inline scripts passed.
- DTC helper regression checks: 10/10 passed.
- Penalty arithmetic checks: sensor single = 4; two electronic sensors = 8; heavy code = 22; heavy + sensor = 22 (no duplicate).
- Structural guard assertions: passed.
- Full interactive browser workflow and real vehicle fixture testing remain required before merge to `main`.
