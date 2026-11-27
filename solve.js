import {reverseFrontier} from './reverse.js';

function lines(text) { return text.match(/[^\n]*\n|[^\n]+$/g) ?? []; }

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

function missingCounts(tokens,otherCounts) {
  const counts=new Int32Array(tokens.length+1);
  for(let i=tokens.length-1;i>=0;i--)counts[i]=counts[i+1]+(otherCounts[tokens[i]]===0?1:0);
  return counts;
}

function search(a, b, start, n, m) {
  if (!n) return m ? [[2, m]] : [];
  if (!m) return [[1, n]];
  const ids = new Map(),aa=new Int32Array(n),bb=new Int32Array(m);
  const countsA=new Int32Array(n+1),countsB=new Int32Array(n+1);
  for(let x=0;x<n;x++){
    const text=a[start+x];let id=ids.get(text);
    if(id===undefined){id=ids.size+1;ids.set(text,id);}
    aa[x]=id;countsA[id]++;
  }
  for(let y=0;y<m;y++){const id=ids.get(b[start+y])??0;bb[y]=id;countsB[id]++;}
  const missingA=missingCounts(aa,countsB),missingB=missingCounts(bb,countsA);
  const cap=n+m-missingA[0]-missingB[0];
  const oracle=reverseOracle(aa,bb,countsA,countsB,cap);
  if(!oracle.sharedN)return [[1,n],[2,m]];
  const limit=oracle.distance+missingA[0]+missingB[0];

  // Removing globally absent lines preserves all matchings and subtracts their
  // forced edits. Reverse at-most frontiers therefore test the exact remaining
  // budget. The forward search alone chooses the reference's canonical history.
  let trace = new Int32Array(Math.max(16,(limit+1)*4));
  const offsets = new Int32Array(limit+2), lows = new Int32Array(limit+1);
  offsets[1]=1;
  let liveLo = 0, liveHi = 0;
  let depth = 0;
  outer: for (let d = 1; d <= limit; d++) {
    const prevOffset=offsets[d-1],prevLength=offsets[d]-prevOffset;
    const prevLo = lows[d - 1];
    const lo = liveLo - 1, hi = liveHi + 1;
    if(!Number.isFinite(lo))throw new Error('Empty certified frontier');
    const rowOffset=offsets[d],end=rowOffset+(hi-lo)/2+1;
    if(end>trace.length){const grown=new Int32Array(Math.max(end,trace.length*2));grown.set(trace);trace=grown;}
    lows[d]=lo;offsets[d+1]=end;
    liveLo = Infinity; liveHi = -Infinity;
    for (let j = 0, k = lo; k <= hi; j++, k += 2) {
      const pj = (k - 1 - prevLo) / 2;
      const left = pj >= 0 && pj < prevLength ? trace[prevOffset+pj] : -1;
      const right = pj + 1 >= 0 && pj + 1 < prevLength ? trace[prevOffset+pj+1] : -1;
      const del = left >= 0 && left < n ? left + 1 : -1;
      const ins = right >= 0 && right - k <= m ? right : -1;
      let x = del >= ins ? del : ins;
      if (x < 0) { trace[rowOffset+j] = -1; continue; }
      let y = x - k;
      const ma = missingA[x], mb = missingB[y];
      const budget=limit-d-ma-mb,rx=n-x-ma,ry=m-y-mb,kReverse=rx-ry;
      if (budget<Math.abs(kReverse)||budget>oracle.distance||oracle.reach(budget,kReverse)<rx) {
        trace[rowOffset+j] = -1;
        continue;
      }
      while (x < n && y < m && aa[x] === bb[y]) { x++; y++; }
      trace[rowOffset+j] = x;
      if (k < liveLo) liveLo = k;
      liveHi = k;
      if (x === n && y === m) { depth = d; break outer; }
    }
  }
  if (!depth) throw new Error('Exact search did not reach its certified upper bound');
  let x = n, y = m;
  const reverse = [];
  for (let d = depth; d > 0; d--) {
    const k = x - y, prevOffset=offsets[d-1],prevLength=offsets[d]-prevOffset, pj = (k - 1 - lows[d - 1]) / 2;
    const left = pj >= 0 && pj < prevLength ? trace[prevOffset+pj] : -1;
    const right = pj + 1 >= 0 && pj + 1 < prevLength ? trace[prevOffset+pj+1] : -1;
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
