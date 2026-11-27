import {reverseFrontier} from './reverse.js';

function lines(text) {
  const out = [];
  let start = 0;
  for (;;) {
    const end = text.indexOf('\n', start);
    if (end < 0) break;
    out.push(text.slice(start, end + 1));
    start = end + 1;
  }
  if (start < text.length) out.push(text.slice(start));
  return out;
}

function searchLimit(a, b, countsA, countsB, positionsB) {
  const tailPositions = [], tailOld = [];
  const previous = new Int32Array(a.length);
  for (let x = 0; x < a.length; x++) {
    const id = a[x];
    if (countsA[id] !== 1 || countsB[id] !== 1) continue;
    const y = positionsB[id];
    let lo = 0, hi = tailPositions.length;
    while (lo < hi) {
      const mid = (lo + hi) >>> 1;
      if (tailPositions[mid] < y) lo = mid + 1;
      else hi = mid;
    }
    previous[x] = lo ? tailOld[lo - 1] : -1;
    tailPositions[lo] = y;
    tailOld[lo] = x;
  }
  const anchors = [];
  if (tailOld.length) for (let x = tailOld[tailOld.length - 1]; x >= 0; x = previous[x]) anchors.push(x);
  anchors.reverse();
  anchors.push(a.length);
  let x = 0, y = 0, cost = 0;
  for (const ax of anchors) {
    const by = ax === a.length ? b.length : positionsB[a[ax]];
    while (x < ax && y < by && a[x] === b[y]) { x++; y++; }
    let ex = ax, ey = by;
    while (ex > x && ey > y && a[ex - 1] === b[ey - 1]) { ex--; ey--; }
    cost += ex - x + ey - y;
    x = ax + 1;
    y = by + 1;
  }
  return cost;
}

function filteredReverse(tokens,otherCounts) {
  const result=[];
  for(let i=tokens.length-1;i>=0;i--)if(otherCounts[tokens[i]])result.push(tokens[i]);
  return result;
}

function reverseOracle(a,b,countsA,countsB,cap) {
  const old=filteredReverse(a,countsB),neu=filteredReverse(b,countsA);
  const n=old.length,m=neu.length;
  let initial=0;
  while(initial<n&&initial<m&&old[initial]===neu[initial])initial++;
  if(initial===n&&initial===m)return {reach:()=>initial,distance:0,sharedN:n,sharedM:m};
  if(n+m>64){
    const native=reverseFrontier(old,neu,cap);
    if(native)return {...native,sharedN:n,sharedM:m};
  }
  const rows=[new Int32Array([initial])];
  for(let d=1;d<=n+m;d++) {
    const prev=rows[d-1],older=d>1?rows[d-2]:null,row=new Int32Array(d+1);
    let complete=false;
    for(let j=0,k=-d;j<=d;j++,k+=2) {
      const left=j>0?prev[j-1]:-1,right=j<d?prev[j]:-1;
      let x=left>=0?left+1:-1;
      if(right>=0&&right>x)x=right;
      // Query rows mean "at most d edits", including paths already at an edge.
      if(older&&j>0&&j<d&&older[j-1]>x)x=older[j-1];
      if(x<0){row[j]=-1;continue;}
      let y=x-k;
      while(x<n&&y<m&&old[x]===neu[y]){x++;y++;}
      row[j]=x;
      if(x>=n&&y>=m)complete=true;
    }
    rows.push(row);
    if(complete)return {reach:(budget,k)=>rows[budget][(k+budget)/2],distance:d,sharedN:n,sharedM:m};
  }
  throw new Error('Reverse distance did not reach both ends');
}

function encodeLines(tokens,start,length,ids) {
  const out=new Int32Array(length);
  for(let i=0;i<length;i++){
    const text=tokens[start+i];
    let id=ids.get(text);
    if(id===undefined){id=ids.size+1;ids.set(text,id);}
    out[i]=id;
  }
  return out;
}

function countTokens(tokens,size) {
  const counts=new Int32Array(size);
  for(let i=0;i<tokens.length;i++)counts[tokens[i]]++;
  return counts;
}

function missingCounts(tokens,otherCounts) {
  const counts=new Int32Array(tokens.length+1);
  for(let i=tokens.length-1;i>=0;i--)counts[i]=counts[i+1]+(otherCounts[tokens[i]]===0?1:0);
  return counts;
}

function search(a, b, start, n, m) {
  if (!n) return m ? [[2, m]] : [];
  if (!m) return [[1, n]];
  const ids = new Map();
  const aa=encodeLines(a,start,n,ids),bb=encodeLines(b,start,m,ids),size=ids.size+1;
  const countsA=countTokens(aa,size),countsB=countTokens(bb,size),positionsB=new Int32Array(size);
  for(let y=0;y<m;y++)positionsB[bb[y]]=y;
  const missingA=missingCounts(aa,countsB),missingB=missingCounts(bb,countsA);
  const cap=searchLimit(aa,bb,countsA,countsB,positionsB)-missingA[0]-missingB[0];
  const oracle=reverseOracle(aa,bb,countsA,countsB,cap);
  if(!oracle.sharedN)return [[1,n],[2,m]];
  const limit=oracle.distance+missingA[0]+missingB[0];

  // Removing globally absent lines preserves all matchings and subtracts their
  // forced edits. Reverse at-most frontiers therefore test the exact remaining
  // budget. The forward search alone chooses the reference's canonical history.
  const trace = [new Int32Array([0])];
  const lows = [0];
  let liveLo = 0, liveHi = 0;
  let depth = 0;
  outer: for (let d = 1; d <= limit; d++) {
    const prev = trace[d - 1];
    const prevLo = lows[d - 1];
    const lo = liveLo - 1, hi = liveHi + 1;
    const row = new Int32Array((hi - lo) / 2 + 1);
    lows.push(lo);
    trace.push(row);
    liveLo = Infinity; liveHi = -Infinity;
    for (let j = 0, k = lo; k <= hi; j++, k += 2) {
      const pj = (k - 1 - prevLo) / 2;
      const left = pj >= 0 && pj < prev.length ? prev[pj] : -1;
      const right = pj + 1 >= 0 && pj + 1 < prev.length ? prev[pj + 1] : -1;
      const del = left >= 0 && left < n ? left + 1 : -1;
      const ins = right >= 0 && right - k <= m ? right : -1;
      let x = del >= ins ? del : ins;
      if (x < 0) { row[j] = -1; continue; }
      let y = x - k;
      const ma = missingA[x], mb = missingB[y];
      const budget=limit-d-ma-mb,rx=n-x-ma,ry=m-y-mb,kReverse=rx-ry;
      if (budget<Math.abs(kReverse)||budget>oracle.distance||oracle.reach(budget,kReverse)<rx) {
        row[j] = -1;
        continue;
      }
      while (x < n && y < m && aa[x] === bb[y]) { x++; y++; }
      row[j] = x;
      if (k < liveLo) liveLo = k;
      liveHi = k;
      if (x === n && y === m) { depth = d; break outer; }
    }
  }
  if (!depth) throw new Error('Exact search did not reach its certified upper bound');
  let x = n, y = m;
  const reverse = [];
  for (let d = depth; d > 0; d--) {
    const k = x - y, prev = trace[d - 1], pj = (k - 1 - lows[d - 1]) / 2;
    const left = pj >= 0 && pj < prev.length ? prev[pj] : -1;
    const right = pj + 1 >= 0 && pj + 1 < prev.length ? prev[pj + 1] : -1;
    const del = left >= 0 && left < n ? left + 1 : -1;
    const ins = right >= 0 && right - k <= m ? right : -1;
    const deletion = del >= ins;
    const after = deletion ? del : ins;
    const common = x - after;
    if (common) reverse.push([0, common]);
    reverse.push([deletion ? 1 : 2, 1]);
    x = deletion ? left : right;
    y = x - (deletion ? k - 1 : k + 1);
  }
  return reverse.reverse();
}

export function run(input) {
  if (input === null || typeof input !== 'object' || typeof input.old !== 'string' || typeof input.new !== 'string') {
    throw new TypeError('makefun-diff: the input is { old, new }, two strings');
  }
  const a = lines(input.old), b = lines(input.new);
  const n = a.length, m = b.length;
  let prefix = 0, suffix = 0;
  while (prefix < n && prefix < m && a[prefix] === b[prefix]) prefix++;
  while (suffix < n - prefix && suffix < m - prefix && a[n - suffix - 1] === b[m - suffix - 1]) suffix++;
  const runs = search(a, b, prefix, n - prefix - suffix, m - prefix - suffix);
  const changes = [];
  let o = prefix, p = prefix, deleted = 0, inserted = 0, change;
  for (const [kind, count] of runs) {
    if (kind === 0) { o += count; p += count; change = undefined; }
    else {
      if (!change) { change = { o, p, d: 0, i: 0 }; changes.push(change); }
      if (kind === 1) { change.d += count; o += count; deleted += count; }
      else { change.i += count; p += count; inserted += count; }
    }
  }
  const body = [];
  const write = (op, line) => { body.push(op, line); if (!line.endsWith('\n')) body.push('\n%\n'); };
  let hunks = 0;
  for (let first = 0; first < changes.length;) {
    let end = first + 1;
    while (end < changes.length && changes[end].o - changes[end - 1].o - changes[end - 1].d <= 6) end++;
    const c0 = changes[first], last = changes[end - 1];
    const os = Math.max(0, c0.o - 3), ns = c0.p - c0.o + os;
    const after = Math.min(3, n - last.o - last.d);
    const oe = last.o + last.d + after, ne = last.p + last.i + after;
    body.push(`@ ${os + 1} ${oe - os} ${ns + 1} ${ne - ns}\n`);
    let at = os;
    for (let ci = first; ci < end; ci++) {
      const c = changes[ci];
      while (at < c.o) write('=', a[at++]);
      for (let i = 0; i < c.d; i++) write('-', a[at++]);
      for (let i = 0; i < c.i; i++) write('+', b[c.p + i]);
    }
    while (at < oe) write('=', a[at++]);
    hunks++;
    first = end;
  }
  return `makefun-diff/1 old=${n} new=${m} hunks=${hunks} deleted=${deleted} inserted=${inserted}\n` + body.join('');
}
