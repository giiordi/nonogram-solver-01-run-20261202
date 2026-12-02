import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';

// 0 unknown, 1 empty, 2 filled. All search order and work limits are fixed.
const INPUT = process.env.MAKEFUN_INPUT_DIR ?? '/input';
const OUTPUT = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
const STOP = Symbol('work limit');

function solve(w, h, clues, limit) {
  let work = 0, nodes = 0;
  const lines = clues.map((clue, id) => ({
    clue, cells: Array.from({ length: id < h ? w : h }, (_, p) =>
      id < h ? id * w + p : p * w + id - h), cache: new Map()
  }));
  const counts = new Float64Array(w + h);
  let best = new Uint8Array(w * h), bestKnown = 0;

  function lineResult(line, grid) {
    const cells = line.cells, clue = line.clue, n = cells.length, k = clue.length;
    work += n * 2;
    if (work > limit) throw STOP;
    let key = '';
    for (const c of cells) key += grid[c];
    if (line.cache.has(key)) return line.cache.get(key);
    work += (n + 1) * (k + 1);
    if (work > limit) throw STOP;
    const stride = n + 1, size = stride * (k + 1);
    const b = new Float64Array(size), f = new Float64Array(size);
    const bad = new Uint8Array(n + 1);
    for (let p = 0; p < n; p++) bad[p + 1] = bad[p] + (grid[cells[p]] === 1 ? 1 : 0);
    b[k * stride + n] = 1;
    for (let j = k; j >= 0; j--) {
      for (let p = n - 1; p >= 0; p--) {
        const idx = j * stride + p;
        let ways = grid[cells[p]] !== 2 ? b[idx + 1] : 0;
        if (j < k) {
          const end = p + clue[j], next = end + (j + 1 < k ? 1 : 0);
          if (next <= n && bad[end] === bad[p] &&
              (j + 1 === k || grid[cells[end]] !== 2)) ways += b[(j + 1) * stride + next];
        }
        b[idx] = ways;
      }
    }
    if (!b[0]) return null;
    const empty = new Uint8Array(n), diff = new Int16Array(n + 1);
    f[0] = 1;
    for (let j = 0; j <= k; j++) {
      for (let p = 0; p < n; p++) {
        const idx = j * stride + p;
        if (!f[idx]) continue;
        if (grid[cells[p]] !== 2 && b[idx + 1]) {
          empty[p] = 1; f[idx + 1] = 1;
        }
        if (j < k) {
          const end = p + clue[j], next = end + (j + 1 < k ? 1 : 0);
          if (next <= n && bad[end] === bad[p] &&
              (j + 1 === k || grid[cells[end]] !== 2) && b[(j + 1) * stride + next]) {
            diff[p]++; diff[end]--; f[(j + 1) * stride + next] = 1;
            if (next > end) empty[end] = 1;
          }
        }
      }
    }
    const forced = new Uint8Array(n);
    let cover = 0;
    for (let p = 0; p < n; p++) {
      cover += diff[p]; forced[p] = !cover ? 1 : !empty[p] ? 2 : 0;
    }
    const result = { forced, count: b[0] };
    if (line.cache.size >= 256) line.cache.clear();
    line.cache.set(key, result);
    return result;
  }

  function propagate(grid, initial) {
    const queue = initial ? initial.slice() : lines.map((_, i) => i);
    const queued = new Uint8Array(lines.length);
    for (const id of queue) queued[id] = 1;
    for (let q = 0; q < queue.length; q++) {
      const id = queue[q]; queued[id] = 0;
      const line = lines[id], result = lineResult(line, grid);
      if (!result) return false;
      counts[id] = result.count;
      for (let p = 0; p < line.cells.length; p++) {
        const c = line.cells[p], value = result.forced[p];
        if (value && !grid[c]) {
          grid[c] = value;
          const other = id < h ? h + c % w : Math.floor(c / w);
          if (!queued[other]) { queue.push(other); queued[other] = 1; }
        }
      }
    }
    return true;
  }

  function candidates(grid) {
    const list = [];
    for (let c = 0; c < grid.length; c++) if (!grid[c]) {
      const a = Math.log(counts[Math.floor(c / w)]), b = Math.log(counts[h + c % w]);
      list.push({ cell: c, score: a + b + 0.05 * Math.min(a, b) });
    }
    list.sort((a, b) => a.score - b.score || a.cell - b.cell);
    return list;
  }
  function knownCount(grid) {
    let n = 0; for (const v of grid) if (v) n++; return n;
  }
  function search(grid, initial, depth) {
    nodes++;
    if (depth >= 512) throw STOP;
    if (!propagate(grid, initial)) return null;
    for (;;) {
      const known = knownCount(grid);
      if (known > bestKnown) { bestKnown = known; best = grid.slice(); }
      if (known === grid.length) return grid;
      const list = candidates(grid);
      let branch = null, branchScore = -1, changed = false;
      // Probe both values. Contradictions and common consequences are deductions.
      const probes = Math.min(list.length, depth < 2 ? 128 : 8);
      for (let i = 0; i < probes; i++) {
        const cell = list[i].cell;
        const seeds = [Math.floor(cell / w), h + cell % w];
        const yes = grid.slice(), no = grid.slice();
        yes[cell] = 2; no[cell] = 1;
        const yesOK = propagate(yes, seeds), noOK = propagate(no, seeds);
        if (!yesOK && !noOK) return null;
        if (!yesOK || !noOK) {
          grid = yesOK ? yes : no; changed = true; break;
        }
        const yc = knownCount(yes), nc = knownCount(no);
        if (yc === grid.length) return yes;
        if (nc === grid.length) return no;
        for (let c = 0; c < grid.length; c++) {
          if (!grid[c] && yes[c] && yes[c] === no[c]) { grid[c] = yes[c]; changed = true; }
        }
        if (changed) break;
        const score = (yc - known) * (nc - known) + Math.min(yc, nc) - known;
        if (score > branchScore) { branchScore = score; branch = [yes, no]; }
      }
      if (changed) {
        if (!propagate(grid, null)) return null;
        continue;
      }
      // Try the side with the strongest propagation first.
      if (knownCount(branch[0]) < knownCount(branch[1])) branch.reverse();
      for (const child of branch) {
        const answer = search(child, null, depth + 1);
        if (answer) return answer;
      }
      return null;
    }
  }
  let answer;
  try { answer = search(new Uint8Array(w * h), null, 0); }
  catch (e) { if (e !== STOP) throw e; }
  return { grid: answer ?? best, solved: !!answer, work, nodes };
}

function runs(values) {
  const result = []; let run = 0;
  for (const v of [...values, 1]) {
    if (v === 2) run++;
    else if (run) { result.push(run); run = 0; }
  }
  return result.join(',');
}
function validate(grid, w, h, clues) {
  if (grid.includes(0)) return false;
  for (let r = 0; r < h; r++) if (runs(grid.subarray(r * w, (r + 1) * w)) !== clues[r].join(',')) return false;
  for (let c = 0; c < w; c++) if (runs(Array.from({length:h}, (_, r) => grid[r * w + c])) !== clues[h + c].join(',')) return false;
  return true;
}
// Bound the entire set as well as each puzzle, without reading a clock.
// Reserve each puzzle's share before searching; unused work remains available.
let remainingWork = 250000000;
const puzzles = [];
for (let i = 1; i <= 10; i++) {
  const id = 'i' + String(i).padStart(3, '0');
  const text = readFileSync(join(INPUT, id, 'puzzle.txt'), 'utf8').trim().split(/\r?\n/);
  const [w, h] = text.shift().split(/\s+/).map(Number);
  const clues = text.map(s => s.trim().split(/\s+/).map(Number).filter(x => x > 0));
  const dir = join(OUTPUT, id); mkdirSync(dir, { recursive: true });
  const path = join(dir, 'solution.txt');
  // All ten receive format-valid answers before any search starts.
  writeFileSync(path, ('.'.repeat(w) + '\n').repeat(h));
  puzzles.push({ id, w, h, clues, path });
}
for (let i = 0; i < puzzles.length; i++) {
  const { id, w, h, clues, path } = puzzles[i];
  const reserved = (puzzles.length - i - 1) * 15000000;
  const allowance = Math.min(50000000, Math.max(0, remainingWork - reserved));
  const result = solve(w, h, clues, allowance);
  remainingWork -= Math.min(allowance, result.work);
  const valid = validate(result.grid, w, h, clues);
  if (result.solved && !valid) throw new Error('invalid solution: ' + id);
  // A budget fallback is explicitly not claimed to satisfy the clues.
  let out = '';
  for (let r = 0; r < h; r++) {
    for (let c = 0; c < w; c++) out += result.grid[r * w + c] === 2 ? '#' : '.';
    out += '\n';
  }
  writeFileSync(path, out);
  console.error(id, valid ? 'solved' : 'budget', 'work', result.work, 'nodes', result.nodes);
}
