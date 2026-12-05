# Usta PRO calculators

All 35 calculators are declared in `src/features/calc/calculators.ts`. Inputs are kept in SI-compatible units and each compute function returns outputs, a human-readable formula, and validation warnings. Brick counting uses net wall volume divided by the brick-plus-joint module volume; openings are rejected when larger than the gross wall area. Block and mix defaults are editable assumptions, not market prices.

Calculations are offline and saved locally. Prices default to zero because the app does not invent supplier prices; users enter their own prices.
