// Minimum-time racing line without the brake pedal: offsets from the centreline, optimised
// against a point-mass model (cornering grip, motor power, motor braking) inside the walls.
// node build-raceline.js <standard|fast> [cornering g] [seconds] [--fit]   --fit compares with the onboard trace and saves nothing
const fs=require('fs'),path=require('path'),J=path.join(__dirname,'..','js');
globalThis.window=globalThis;for(const f of['track.js','physics.js'])(0,eval)(fs.readFileSync(path.join(J,f),'utf8'));
const T=globalThis.TRACK,{Walls,Progress,DEFAULTS,KARTS}=globalThis.KartPhysics,KN=process.argv[2]||'standard',D={...DEFAULTS,...KARTS[KN]},g=9.81,W=new Walls([T.outer,T.inner]),CL=.80;
const C=T.center,n=C.length,PR=new Progress(C),NP=462,M=D.kartMass+D.driverMass,SCRUB=.055;
const at=u=>{u=((u%1)+1)%1*n;const i=u|0,f=u-i,a=C[i],b=C[(i+1)%n],p=C[(i+n-4)%n],q=C[(i+5)%n],l=Math.hypot(q[0]-p[0],q[1]-p[1]);return[a[0]+(b[0]-a[0])*f,a[1]+(b[1]-a[1])*f,-(q[1]-p[1])/l,(q[0]-p[0])/l]};
const base=[...Array(NP)].map((_,i)=>at(i/NP));
const lim=base.map(p=>[-1,1].map(d=>{let o=0;while(o<6&&!W.hit(p[0]+p[2]*d*(o+.05),p[1]+p[3]*d*(o+.05),CL))o+=.05;return d*o}));
const N=NP,X=new Float64Array(N),Y=new Float64Array(N),k=new Float64Array(N),v=new Float64Array(N),ds=new Float64Array(N);
function prof(o,mu){for(let i=0;i<N;i++){X[i]=base[i][0]+base[i][2]*o[i];Y[i]=base[i][1]+base[i][3]*o[i]}
 for(let i=0;i<N;i++){const j=(i+1)%N,a=(i+N-2)%N,b=(i+2)%N;ds[i]=Math.hypot(X[j]-X[i],Y[j]-Y[i]);const x1=X[i]-X[a],y1=Y[i]-Y[a],x2=X[b]-X[i],y2=Y[b]-Y[i],dt=x1*x2+y1*y2,l=Math.sqrt((x1*x1+y1*y1)*(x2*x2+y2*y2))*Math.hypot(X[b]-X[a],Y[b]-Y[a])+1e-9;k[i]=dt<=0?3:Math.abs(2*(x1*y2-y1*x2)/l)}
 for(let i=0;i<N;i++)v[i]=Math.min(D.vGov-.3,Math.sqrt(mu*g/Math.max(k[i],1e-4)));
 const lat=i=>v[i]*v[i]*k[i];
 for(let z=0;z<2;z++){for(let i=0;i<N;i++){const ax=Math.min(D.power/Math.max(v[i],1),D.fDrive)/M-D.crr*g-D.cda*v[i]*v[i]/M-SCRUB*lat(i),j=(i+1)%N,q=Math.sqrt(Math.max(1,v[i]*v[i]+2*ax*ds[i]));if(q<v[j])v[j]=q}
  for(let i=N-1;i>=0;i--){const j=(i+1)%N,q=Math.sqrt(v[j]*v[j]+2*((D.regen+D.cda*v[j]*v[j])/M+D.crr*g+SCRUB*lat(j))*ds[i]);if(q<v[i])v[i]=q}}
 let t=0;for(let i=0;i<N;i++)t+=2*ds[i]/(v[i]+v[(i+1)%N]);return t}
let seed=7;const rnd=()=>{seed=(seed*1664525+1013904223)>>>0;return seed/4294967296};
function optimise(mu,secs){let o=new Float64Array(N),E=1e9;
 const cost=q=>{const t=prof(q,mu);let r=0;for(let i=0;i<N;i++){const d=k[i]-k[(i+1)%N];r+=d*d}return t+r*1.2};E=cost(o);const T0=Date.now(),tot=secs*1000;let el=0,it=0;
 while(el<tot){if((it++&63)==0)el=Date.now()-T0;const f=1-el/tot,w=2+rnd()*rnd()*(14+30*f),j=rnd()*N|0,a=(rnd()-.5)*(3*f*f+.08),h=Math.ceil(w*2.6),q=o.slice();for(let e=-h;e<=h;e++){const i=(j+e+N)%N;q[i]=Math.max(lim[i][0],Math.min(lim[i][1],q[i]+a*Math.exp(-e*e/(w*w))))}const c=cost(q);if(c<E){E=c;o=q}}return o}
const mu=+process.argv[3]||1.2,secs=+process.argv[4]||25,o=optimise(mu,secs),t=prof(o,mu);let cum=[0];for(let i=0;i<N;i++)cum.push(cum[i]+ds[i]);
console.log('cornering g',mu,'ideal',t.toFixed(2),'line m',cum[N].toFixed(1),'mph',(Math.min(...v)*2.237).toFixed(1),'-',(Math.max(...v)*2.237).toFixed(1));
const TR=JSON.parse(fs.readFileSync(path.join(__dirname,'onboard-trace.json'))),f=t=>{const u=(t-TR.t0)/TR.dt,i=Math.max(0,Math.min(TR.hz.length-2,u|0));return TR.hz[i]+(TR.hz[i+1]-TR.hz[i])*(u-i)};
if(process.argv[5]==='--fit'){let B=null;for(let lap=25;lap<25.9;lap+=.2)for(let ts=177.6;ts<213;ts+=.2){let I=0,d=[],h=.1,m=lap/h|0;for(let i=0;i<m;i++){d.push(I);I+=f(ts+i*h)*h}const c=cum[N]/I;let e=0,V=[];for(let i=0;i<m;i++){const x=d[i]*c;let a=0,b=N;while(b-a>1){const q=(a+b)>>1;cum[q]<=x?a=q:b=q}const w=f(ts+i*h)*c;e+=(w-v[a%N])**2;V.push([a/N*PR.total,w,v[a%N]])}e=Math.sqrt(e/m);if(!B||e<B.e)B={e,lap,ts,c,V}}
 console.log(' fit rmse',B.e.toFixed(2),'lap',B.lap.toFixed(1),'start',B.ts.toFixed(1),'mm/Hz',(B.c*1000).toFixed(2));if(process.argv[6])console.log(' centre m: real/model',B.V.filter((_,i)=>i%5==0).map(q=>q[0].toFixed(0)+':'+q[1].toFixed(1)+'/'+q[2].toFixed(1)).join(' '))}
else{fs.writeFileSync(path.join(__dirname,'line-'+KN+'.json'),JSON.stringify([...X].map((x,i)=>({x:+x.toFixed(3),y:+Y[i].toFixed(3),v:+v[i].toFixed(3)}))));console.log('saved line-'+KN+'.json')}
