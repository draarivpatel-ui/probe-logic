# Probe Logic

A local single-page lab for deducing a hidden two-input logic gate by choosing
which input pairs to probe. See `PRODUCT.md` for the assumed audience, stack,
and scope.

## Run it

Open `index.html` directly in a browser - no server, build, or install needed.
Everything runs locally from the files in this folder.

- Pick an input pair (A B = 00, 01, 10, or 11) in the probe fieldset. The
  recommended probe is marked; the diagram and note show the predicted split
  for whichever probe is selected.
- Press **Run probe** to record the simulated reading for the selected input.
- The candidate register marks eliminated gates; the probe log lists each
  reading. When one gate remains, its name is revealed and probing stops.
- **Restart this challenge** clears the current case; **Next challenge**
  moves to a different hidden gate and clears the case.

## Tests

Requires Node.js (no packages). From this folder:

```
npm test
```

The 206-test suite checks `engine.js` output bits, candidate elimination,
split counts, information gain and recommendation optimality for every gate
against every reachable set of observations, input validation, plus static
checks of the markup, styles, accessibility hooks, content security
policy and the social preview card.

## Boundaries

- Readings are simulated and perfect; real measurement noise is out of scope.
- The hidden gate is always one of the eight in the register; missing or
  unexpected gates are out of scope.
- No persistence, sharing, or external services.
