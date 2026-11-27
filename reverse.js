// This immutable module contains only instructions. Each distance oracle owns
// its memory; no input, frontier or answer survives into another call.
const u = value => {const out=[];do{const b=value&127;value>>>=7;out.push(b|(value?128:0));}while(value);return out;};
const s = value => {const out=[];for(;;){const b=value&127;value>>=7;const done=(value===0&&!(b&64))||(value===-1&&(b&64));out.push(b|(done?0:128));if(done)return out;}};
const str = value => [value.length,...Array.from(value,c=>c.charCodeAt(0))];
const section=(id,data)=>[id,...u(data.length),...data];
const c=v=>[0x41,s(v)],g=v=>[0x20,v],set=(v,e)=>[e,0x21,v];
const op=o=>(a,b)=>[a,b,o];
const add=op(0x6a),sub=op(0x6b),mul=op(0x6c),lt=op(0x48),gt=op(0x4a),le=op(0x4c),ge=op(0x4e),eq=op(0x46),and=op(0x71);
const iff=(condition,yes,no=[])=>[condition,0x04,0x40,yes,0x05,no,0x0b];
const loop=(condition,body)=>[0x02,0x40,0x03,0x40,condition,0x45,0x0d,1,body,0x0c,0,0x0b,0x0b];
const address=(p,i)=>add(p,mul(i,c(4)));
const load=(p,i)=>[address(p,i),0x28,2,0];
const save=(p,i,v)=>[address(p,i),v,0x36,2,0];
const inc=v=>set(v,add(g(v),c(1)));
// Parameters: old/new lengths, old/new pointers, row-zero pointer, edit cap.
const N=0,M=1,A=2,B=3,T=4,CAP=5,MAXP=6;
const D=7,J=8,K=9,X=10,Y=11,LEFT=12,RIGHT=13,PRIOR=14,ROW=15,OLDER=16,DONE=17,TEMP=18,PAGES=19,NEED=20;
const body=[
  loop(and(lt(g(X),g(N)),lt(g(Y),g(M))),[iff(eq(load(g(A),g(X)),load(g(B),g(Y))),[inc(X),inc(Y)],[0x0c,2])]),
  save(g(T),c(0),g(X)),iff(and(eq(g(X),g(N)),eq(g(Y),g(M))),[c(0),0x0f]),
  set(PRIOR,g(T)),set(ROW,add(g(T),c(4))),set(D,c(1)),
  loop(le(g(D),g(CAP)),[
    set(PAGES,[0x3f,0]),
    set(NEED,[add(address(g(ROW),add(g(D),c(1))),c(65535)),c(16),0x76]),
    iff(gt(g(NEED),g(PAGES)),[
      iff(gt(g(NEED),g(MAXP)),[c(-2),0x0f]),
      set(TEMP,mul(g(PAGES),c(2))),
      iff(gt(g(TEMP),g(MAXP)),set(TEMP,g(MAXP))),
      iff(lt(g(TEMP),g(NEED)),set(TEMP,g(NEED))),
      iff(eq([sub(g(TEMP),g(PAGES)),0x40,0],c(-1)),[c(-2),0x0f])
    ]),
    set(J,c(0)),set(K,sub(c(0),g(D))),set(DONE,c(0)),
    loop(le(g(J),g(D)),[
      set(X,c(-1)),
      iff(gt(g(J),c(0)),[
        set(LEFT,load(g(PRIOR),sub(g(J),c(1)))),
        set(X,add(g(LEFT),c(1)))
      ]),
      iff(lt(g(J),g(D)),[
        set(RIGHT,load(g(PRIOR),g(J))),
        iff(gt(g(RIGHT),g(X)),set(X,g(RIGHT)))
      ]),
      // Unbounded edit moves make every diagonal reachable; adding two edits
      // dominates the d-2 reach. Only equal runs stop at the real text ends.
      [
        set(Y,sub(g(X),g(K))),
        loop(and(lt(g(X),g(N)),lt(g(Y),g(M))),[
          iff(eq(load(g(A),g(X)),load(g(B),g(Y))),[inc(X),inc(Y)],[0x0c,2])
        ]),
      ],
      save(g(ROW),g(J),g(X)),inc(J),set(K,add(g(K),c(2)))
    ]),
    set(TEMP,sub(g(N),g(M))),
    iff(and(ge(g(D),g(TEMP)),ge(g(D),sub(c(0),g(TEMP)))),[
      iff(eq(and(add(g(D),g(TEMP)),c(1)),c(0)),[
        iff(ge(load(g(ROW),[add(g(D),g(TEMP)),c(1),0x75]),g(N)),[g(D),0x0f])
      ])
    ]),
    set(OLDER,g(PRIOR)),set(PRIOR,g(ROW)),set(ROW,address(g(ROW),add(g(D),c(1)))),inc(D)
  ]),c(-1),0x0b
].flat(Infinity);
const code=[1,21-7,0x7f,...body];
const module=new WebAssembly.Module(new Uint8Array([
  0,97,115,109,1,0,0,0,
  ...section(1,[1,0x60,7,...Array(7).fill(0x7f),1,0x7f]),
  ...section(2,[1,...str('env'),...str('memory'),2,0,1]),
  ...section(3,[1,0]),...section(7,[1,...str('distance'),0,0]),
  ...section(10,[1,...u(code.length),...code])
]));

export function reverseFrontier(a,b,cap=a.length+b.length,maxPages=4096) {
  const base=a.length+b.length;
  const pages=Math.max(1,Math.ceil((base+1)*4/65536));
  if(pages>maxPages)return null;
  const memory=new WebAssembly.Memory({initial:pages,maximum:maxPages});
  let words=new Int32Array(memory.buffer);
  words.set(a);words.set(b,a.length);
  const instance=new WebAssembly.Instance(module,{env:{memory}});
  const distance=instance.exports.distance(a.length,b.length,0,a.length*4,base*4,cap,maxPages);
  if(distance===-2)return null;
  words=new Int32Array(memory.buffer);
  if(distance<0)throw new Error('Reduced distance exceeded its alignment bound');
  return {distance,reach:(d,k)=>words[base+d*(d+1)/2+(k+d)/2]};
}
