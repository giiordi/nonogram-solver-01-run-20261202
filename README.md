# Nonogram solver

Original MIT solver using only Node standard modules. Run `node main.ts` on
Node 22.18+. Reads `/input/i001/puzzle.txt` through `i010` and writes
`/output/<id>/solution.txt`. Local mounts may be selected with
`MAKEFUN_INPUT_DIR` and `MAKEFUN_OUTPUT_DIR`.

Exact line placement dynamic programming, bounded pattern caches, queued
propagation, two-way probing with common-consequence deductions, and
backtracking with deterministic impact-based choices. Fixed per-puzzle and
set-wide work budgets replace clock checks. Complete solutions are validated;
when a budget is exhausted a format-valid partial fallback is written.

Practice: 6/10 solved, versus house line-guess 1.0.0's 2/10. The four largest
practice puzzles remain unsolved. Two final runs took 14.6 and 15.4 seconds,
produced identical bytes, and scored 600,000/1,000,000 with the kit scorer.
300 generated small puzzles also passed. Tested on available Node 24.22.1;
Node 22 and Docker were unavailable. See ignored `tmp/` for test artifacts.

Referral code: `v0wjehd6`.
