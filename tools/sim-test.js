// Headless checks: node tools/sim-test.js   Exits with an error if any check fails.
const fs=require('fs'),path=require('path'),J=path.join(__dirname,'..','js');globalThis.window=globalThis;
for(const f of["track.js","raceline.js","reference.js","physics.js","autopilot.js"])(0,eval)(fs.readFileSync(path.join(J,f),'utf8'));
const{Kart,Walls,Progress,KARTS}=KartPhysics,W=new Walls([TRACK.outer,TRACK.inner]),P=new Progress(TRACK.center),dt=1/1000;
function laps(pace,n,kn='standard',opt={}){const R=opt.ref||REFERENCES[kn],k=new Kart({...KARTS[kn],...opt.par}),c=TRACK.center;k.reset(c[466][0],c[466][1],Math.atan2(c[469][1]-c[466][1],c[469][0]-c[466][0]));k.temp=1;const ap=new Autopilot(R.line,pace,R.gains,opt.brake);let h=null,ls=null,t0=null,t=0,out=[],mx=0,mn=99,mg=0,brk=0,tr=[];
 while(out.length<n&&t<n*60){k.step(dt,ap.drive(k,dt),W);if(!isFinite(k.x+k.vx+k.r))return{nan:t};t+=dt;const q=P.find(k.x,k.y,h);h=q.idx;if(ls>P.total*.8&&q.s<P.total*.2){const tc=t-q.s/k.speed;if(t0!=null)out.push(+(tc-t0).toFixed(2));t0=tc}ls=q.s;if(t0!=null){mx=Math.max(mx,k.speed);mn=Math.min(mn,k.speed);mg=Math.max(mg,Math.abs(k.ayf)/9.81);if(k.brk>.02)brk+=dt;if(out.length==1)tr.push([q.s,k.speed])}}
 return{laps:out,hits:k.hits,topMph:+(mx*2.237).toFixed(1),minMph:+(mn*2.237).toFixed(1),latG:+mg.toFixed(2),brakeSec:+(brk/Math.max(1,out.length)).toFixed(2),tr}}
function straight(inp,v0,stop){const k=new Kart();k.vx=k.speed=v0;k.wl=k.wr=v0/k.p.rw;let t=0;while(t<20&&!stop(k)){k.step(dt,inp,null);t+=dt}return t}
module.exports={laps,straight};
if(require.main===module){let bad=0;const ok=(n,v,a,b)=>{const g=v>=a&&v<=b;if(!g)bad++;console.log(g?'pass':'FAIL',n,typeof v==='number'?+v.toFixed(3):v,'(want '+a+' to '+b+')')},GO={steer:0,throttle:1,brake:0},OFF={steer:0,throttle:0,brake:0};
 console.log('Against the real kart (tools/onboard-trace.json)');
 ok('launch to 5.9 m/s, s',straight(GO,0,k=>k.speed>5.9),2.6,3.5);ok('pull at 7-8 m/s, m/s2',1/straight(GO,7,k=>k.speed>8),.85,1.25);ok('gas off at 10-8 m/s, m/s2',2/straight(OFF,10,k=>k.speed<8),1.1,1.9);
 const r=new Kart();for(let i=0;i<5000;i++)r.step(dt,{steer:.5,throttle:0,brake:0},null);ok('drift at rest, m',Math.hypot(r.x,r.y),0,.01);
 const q=new Kart();q.vx=6;q.wl=q.wr=6/q.p.rw;for(let i=0;i<500;i++)q.step(dt,{steer:.4,throttle:.6,brake:0},null);ok('steer right turns right, rad',q.yaw,.2,2);ok('column pushes back, Nm',q.colTorque,-40,-.5);
 const s=new Kart();s.vx=6;s.wl=s.wr=6/s.p.rw;for(let i=0;i<300;i++)s.step(dt,{steer:0,throttle:1,brake:.5},null);for(let i=0;i<300;i++)s.step(dt,GO,null);ok('both pedals cuts power, throttle',s.thr,0,.05);
 for(const[kn,a,b]of[['standard',23.4,25],['fast',22.2,23.4]]){for(const p of[.9,.97,1]){const x=laps(p,4,kn);console.log(' ',kn,'pace',p,x.laps.join(' '),'hits',x.hits,'mph',x.minMph+'-'+x.topMph,'g',x.latG);if(p===1){ok(kn+' lap, no brake, s',Math.max(...x.laps),a,b);ok(kn+' brake used, s',x.brakeSec,0,0)}ok(kn+' barrier hits',x.hits,0,0)}}
 console.log(bad?bad+' FAILED':'all passed');process.exit(bad?1:0)}
