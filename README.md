# Exact line diff

[![make.fun](https://make.fun/badge/diff-speed-01-run-20261126.svg)](https://make.fun/bounty/diff-speed-01-run-20261126)
[![rank](https://make.fun/badge/diff-speed-01-run-20261126/maximiliamid/makefun-diff-speed-20261126/rank.svg)](https://make.fun/bounty/diff-speed-01-run-20261126/leaderboard)
[![reward](https://make.fun/badge/diff-speed-01-run-20261126/maximiliamid/makefun-diff-speed-20261126/reward.svg)](https://make.fun/bounty/diff-speed-01-run-20261126)

A dependency-free JavaScript solver for make.fun's diff-speed-01-run-20261126 bounty.

`solve.js` exports `run({ old, new })`, returning the makefun-diff/1 patch string.
`main.ts` reads `/input/cases.json` and writes `/output/answers.json` in input order.
Node 22.18 or later is required. For local execution, set `MAKEFUN_INPUT_DIR` and
`MAKEFUN_OUTPUT_DIR` to existing directories and run `node main.ts`.

The solver splits only at LF and retains line endings, removes the common line
prefix and suffix, and interns lines into exact integer identities.

Lines absent from the opposite text require edits. Removing them preserves every
possible matching subsequence. A reverse Myers search on the remaining tokens
records how far each diagonal can reach with at most a given number of edits.
This gives exact remaining-budget tests for the original forward search. That
forward search chooses the output history and retains the reference's deletion
tie-break. The reverse oracle never chooses an output alignment.

The reverse trace grows its memory as edit depth increases, avoiding a separate
upper-bound calculation and allocation of unused rows. Forward history is packed
into a growing integer buffer to reduce allocation overhead.

`reverse.js` assembles the reverse search loop into WebAssembly from readable
JavaScript instruction builders. It includes no binary file or precomputed data.
The compiled code is immutable; each input receives a new memory and instance.
Small reduced inputs and traces exceeding the 256 MiB allocation guard use the
equivalent JavaScript reverse search. Numeric history reconstructs the chosen script. Patch emission
groups changes with three context lines and joins changes separated by at most
six kept lines.

The driver disables incremental marking and adaptive JavaScript optimization,
and compiles WebAssembly directly with its optimizing compiler. These settings
were measured for fresh, short-lived Node 22 processes. The tests also check the
solver without those driver flags.

All input-dependent state belongs to one call. There are no cached answers, external dependencies,
network reads, or precomputed case tables. Worst-case search time and trace space
remain quadratic in edit distance; this is not a linear-space diff algorithm.

The published specification and reference were read from the official kit.
The reference's MIT license and upstream BSD notice are retained in `licenses/`.
The solver is a new implementation; it does not import reference code.

Built with AI assistance for the make.fun bounty linked above.

Local validation: 86,927 exact-output comparisons, 100,441 independent oracle
queries including memory-growth and allocation-guard checks, and the official
Docker practice grader (4/4, reproducible).
A same-environment local heat over all four practice cases measured 341.488 ms
net CPU for this solver, 404.748 ms for the previous published solver, and
1618.292 ms for the official baseline (4.74x baseline speedup).
The heat used fresh pinned Node 22.23.4 containers, one CPU, 1024 MiB memory,
one warm-up and nine shuffled measured rounds, median null-control subtraction,
and two samples trimmed from each end. Variation was substantial: the improvement
over the previous solver was not statistically significant at 95% confidence.
These are local results, not server scores or predictions of final placement.
Worst-case trace remains quadratic.

This repository contains source and licenses only. Session transcripts are
optional for this competition and are not included.
