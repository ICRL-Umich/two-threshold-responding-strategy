# Two-Threshold Responding Strategy

A guided calculator for human factors researchers and educators: enter task payoffs, AVI diagnosticity, and cross-checking cost, then see when to comply with, disregard, or cross-check a diagnostic alert.

## Current status and privacy

This calculator and its source repository are public. The website is hosted on GitHub Pages; no GitHub account is needed to use it.

All calculations run in the browser. The application has no backend, analytics, external fonts, third-party JavaScript, credentials, or participant data. The theoretical manuscript and empirical dataset are not included.

## Try the calculator

**[Open the calculator website](https://icrl-umich.github.io/two-threshold-responding-strategy/).**

For offline use, download `calculator-preview.html` and open it in a modern browser. It is a self-contained copy of the calculator, with no installation or server required. The GitHub file page itself shows the HTML source; download the file before opening it.

For development, serve the source folder:

```sh
python3 -m http.server 8765 --bind 127.0.0.1 --directory dist
```

Then open `http://127.0.0.1:8765/`.

## What it does

1. Enter the values of a hit and correct rejection and the costs of a miss and false alarm on one common scale. The calculator derives the value ratio `u`, shown under **Show calculations**.
2. Enter the cost per cross-check on the same scale as the task payoffs, then describe AVI by entering `p(ex | S)` and `p(ex | N)`. The calculator derives `v` and `w` automatically. For fully informative AVI, enter `1` and `0`.
3. View the calculated bounds and the live graph beside the inputs. Move the slider beneath the graph to see the selected PPV and its optimal expected value. Expand **Show calculations** for the full equations and **About the strategy** for the introduction and citation.

The compact layout keeps inputs and the graph together on desktop screens and stacks them on narrow screens.

Enter cue probabilities as decimals between 0 and 1, with `p(ex | S) > p(ex | N)`. The tool exports a labeled SVG graph and a CSV of expected values.

This version covers **responses following an alert**, not no-alert reliance. PPV is the probability of event presence conditional on an alert, not the hit rate or overall accuracy. Enter parameters directly in the input fields; there is no example selector.

## Mathematical specification

Let `P = PPV`, `s = p(ex | S)`, `f = p(ex | N)`, `A = V_hit + C_Miss`, and `B = V_CR + C_FA`. Costs are entered as nonnegative magnitudes and subtracted by the calculator. Both `A` and `B` must be positive.

The interface takes the two cue probabilities directly and derives the likelihood ratios:

```text
v = s / f
w = (1 - s) / (1 - f)
```

When `f = 0`, `v` is displayed as infinity. Expected values and bounds are calculated directly from the cue probabilities, including fully informative AVI (`s = 1, f = 0`), without substituting infinity into a ratio formula. The calculation engine retains ratio-input support for compatibility and mathematical tests, but the website exposes only probability inputs.

```text
EV(comply | alert) = V_hit * P - C_FA * (1 - P)
EV(disregard | alert) = V_CR * (1 - P) - C_Miss * P

EV(cc | alert) =
  max(s * P * V_hit - f * (1 - P) * C_FA,
      f * (1 - P) * V_CR - s * P * C_Miss)
+ max((1 - s) * P * V_hit - (1 - f) * (1 - P) * C_FA,
      (1 - f) * (1 - P) * V_CR - (1 - s) * P * C_Miss)
- C_cc

lb_g = (f * B + C_cc) / (s * A + f * B)
ub_g = ((1 - f) * B - C_cc) / ((1 - s) * A + (1 - f) * B)
```

The expanded expected value is evaluated over the entire PPV range, not just inside the cross-checking interval. Access cost is counted exactly once. These formulas also cover the fully informative case without dividing by a zero cue probability.

The cross-checking interval exists when `C_cc < A * B / (A + B) * (s - f)`. Equality gives a three-way tie at `P = B / (A + B)`. Above this cost, the best blind response remains optimal. Zero-cost inspection may tie with a blind response outside the interval of unique cross-checking optimality. Numerical comparisons use a small floating-point tolerance; displayed results are rounded.

## Assumptions and interpretation

- Binary world state, automation output, and AVI cue.
- Positively diagnostic AVI: `s > f`.
- Conditional independence of the AVI cue and automation output given the true world state.
- Outcome payoffs and access cost on a common, linearly valued scale.
- Predictive values and AVI properties are model parameters, not necessarily participants' beliefs.

This is a normative expected-value benchmark, not a behavioral prediction or a promise of error-free performance. Maximizing the width of the cross-checking interval is not an independent objective. The objective is to maximize expected value.

## Model source

Yang, X. J., & Wickens, C. D. (2026). Optimal responses to imperfect diagnostic aids: When to comply, disregard, or cross-check. *Human Factors.*

Equation references follow the accompanying manuscript: (1), (2), (5), (6), (7), (15), (16), (17), and expanded expression (25). Final publication details and the DOI will be added when available.

## Test and rebuild

Node.js 20 or newer is needed for development commands; no npm packages are required.

```sh
npm test
npm run build
```

Tests cover the manuscript's examples, empirical payoff scaling, empty intervals, three-way ties, zero-cost ties, invalid inputs, impossible cue observations, small and large payoff scales, and 21,000 randomized PPV comparisons against an independently implemented posterior-probability calculation.

After changing `dist/`, rebuild `calculator-preview.html`. The generated preview must remain consistent with the source files.

## Files

```text
dist/index.html          Accessible page structure and explanatory text
dist/styles.css          Responsive interface
dist/model.mjs           Calculation engine, independent of the interface
dist/app.mjs             Guided calculations, plots, and downloads
tests/model.test.mjs     Automated mathematical checks
scripts/build-standalone.mjs
calculator-preview.html Generated offline preview
.github/workflows/static.yml Tests and GitHub Pages deployment
```

## Website deployment

GitHub Pages uses the GitHub Actions workflow in `.github/workflows/static.yml`. Each push to `main` runs the model tests and, if they pass, deploys only `dist/` as the website. The workflow can also be run manually from the Actions tab. Keep manuscript drafts, data, local secrets, and unrelated project files outside this repository.

No software license has been assigned. Public repository visibility does not itself grant a general license to reuse the code.
