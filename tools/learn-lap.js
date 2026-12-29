// Improves the reference lap by driving it: random search over line offset, speed
// profile and autopilot gains in the full vehicle model. node learn-lap.js <seconds per round> <rounds> <standard|fast> [brake]
// The brake pedal is never used unless "brake" is given.
// Runs parallel workers; each round restarts everyone from the best lap so far.
const os=require('os'),{Worker,isMainThread,workerData,parentPort}=require('worker_threads');const fs=require('fs'),path=require('path'),J=path.join(__dirname,'..','js');globalThis.window=globalThis;
for(const f of['track.js','raceline.js','physics.js','autopilot.js'])(0,eval)(fs.readFileSync(path.join(J,f),'utf8'));
const{Kart,Walls,Progress}=KartPhysics,W=new Walls([TRACK.outer,TRACK.inner]),P=new Progress(TRACK.center),dt=1/1000,C=TRACK.center;
const secs=isMainThread?+process.argv[2]||12:workerData.secs,KN=(isMainThread?process.argv[4]:workerData.KN)||'standard',UB=isMainThread?process.argv[5]==='brake':workerData.UB,K=48,B=JSON.parse(fs.readFileSync(path.join(__dirname,'line-'+KN+'.json'))),n=B.length;
const nrm=B.map((p,i)=>{const a=B[(i+n-2)%n],b=B[(i+2)%n],l=Math.hypot(b.x-a.x,b.y-a.y);return[-(b.y-a.y)/l,(b.x-a.x)/l]});
const spl=(o,i)=>{const u=i/n*K,j=u|0,t=u-j,a=o[(j+K-1)%K],b=o[j%K],c=o[(j+1)%K],d=o[(j+2)%K];return((1-t)**3*a+(3*t**3-6*t*t+4)*b+(-3*t**3+3*t*t+3*t+1)*c+t**3*d)/6};
const mk=g=>B.map((p,i)=>{const o=spl(g.o,i);return{x:p.x+nrm[i][0]*o,y:p.y+nrm[i][1]*o,v:p.v*spl(g.v,i)}});
function run(g,rec){const k=new Kart(KartPhysics.KARTS[KN]);k.reset(C[466][0],C[466][1],Math.atan2(C[469][1]-C[466][1],C[469][0]-C[466][0]));k.temp=1;const ap=new Autopilot(mk(g),1,g.g,UB);let h=null,ls=null,t0=null,t=0,L=[],use=0,tr=[];
 let z=0,near=0;while(t<75){k.step(dt,ap.drive(k,dt),W);t+=dt;if(++z%10)continue;for(const o of[-.32,.32]){const w=W.hit(k.x+Math.cos(k.yaw)*o,k.y+Math.sin(k.yaw)*o,.76);if(w)near+=w.pen*.25/* keep 8 cm from the barrier */}if(!isFinite(k.x))return{c:999};const q=P.find(k.x,k.y,h);h=q.idx;if(k.hits>2||Math.abs(k.vy)>.9*Math.abs(k.vx)+1)return{c:200-t};
  if(ls>P.total*.8&&q.s<P.total*.2){const tc=t-q.s/Math.max(1,k.speed);if(t0!=null)L.push(tc-t0);t0=tc;if(L.length==2)break}if(rec&&L.length==1)tr.push({x:k.x,y:k.y,yaw:k.yaw,v:k.speed,t:t-t0,s:q.s,st:k.steerWheel,th:k.thr,br:k.brk});ls=q.s;if(q.dist>4)return{c:200-t}}
 return{c:k.hits*2+(L.length<2?150:Math.max(L[1],L[0])+near),L,tr}}
let seed=1;const R=()=>{seed=(seed*1664525+1013904223)>>>0;return seed/4294967296},gs=()=>(R()+R()+R()+R()-2)*1.2;
function search(best,sd,f){seed=sd;for(let i=0;i<9;i++)R();let bc=run(best).c,N=0;const T0=Date.now();
 while(Date.now()-T0<secs*1000){const g={o:best.o.slice(),v:best.v.slice(),g:best.g.slice()},j=R()*K,w=.6+R()*3,m=R(),z=f*(R()<.3?.3:1),a=gs()*.45*z,b=gs()*.22*z;
  if(m<.08){const q=R()*4|0;g.g[q]*=1+gs()*.35*z}else for(let x=0;x<K;x++){let d=Math.abs(x-j);d=Math.min(d,K-d);const e=Math.exp(-d*d/w/w);if(m<.65)g.o[x]+=a*e;if(m>.35)g.v[x]=Math.max(.5,g.v[x]+b*e)}
  const r=run(g);N++;if(r.c<bc){bc=r.c;best=g}}return{best,bc,N}}
if(!isMainThread)parentPort.postMessage(search(workerData.best,workerData.sd,workerData.f));
else(async()=>{const rounds=+process.argv[3]||4,F=path.join(__dirname,'learned-'+KN+(UB?'-brake':'')+'.json'),nw=Math.max(1,Math.min(5,(os.cpus().length-4)>>1));
 let best={o:Array(K).fill(0),v:Array(K).fill(.93),g:[1.5,.42,1.3,.2]};if(fs.existsSync(F)){const q=JSON.parse(fs.readFileSync(F));if(q.best&&run(q.best).c<run(best).c)best=q.best}
 console.log('workers',nw,'start',run(best).c.toFixed(3));
 for(let r=0;r<rounds;r++){const A=await Promise.all([...Array(nw)].map((_,i)=>new Promise((ok,no)=>{const w=new Worker(__filename,{workerData:{best,secs,KN,UB,sd:Date.now()%1e6+i*7919,f:[1,.6,.35,.2][i%4]}});w.on('message',ok);w.on('error',no)})));A.sort((a,b)=>a.bc-b.bc);const base=best;let bc=A[0].bc;best=A[0].best;
  // corners are mostly independent, so stack the other workers' changes when they still help
  for(const q of A.slice(1)){const g={};for(const z of['o','v','g'])g[z]=best[z].map((v,i)=>v+q.best[z][i]-base[z][i]);const c=run(g).c;if(c<bc){bc=c;best=g}}
  console.log(KN,'round',r+1,bc.toFixed(3),'sims',A.reduce((s,a)=>s+a.N,0))}
 const r=run(best,true),out=[];let last=-1;for(const q of r.tr)if(q.t-last>=.049){last=q.t;out.push(['x','y','yaw','v','t','s','st','th','br'].map(z=>+q[z].toFixed(3)))}
 fs.writeFileSync(F,JSON.stringify({kart:KN,lap:r.L[1],best,line:mk(best),trace:out}));console.log('saved lap',r.L[1].toFixed(2),'mph',(Math.min(...r.tr.map(q=>q.v))*2.237).toFixed(1),(Math.max(...r.tr.map(q=>q.v))*2.237).toFixed(1))})();
