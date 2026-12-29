// Turns tools/learned-*.json into the data the sim loads (js/reference.js and the coaching line)
const fs=require('fs'),path=require('path'),J=path.join(__dirname,'..','js');globalThis.window=globalThis;
for(const f of['track.js','raceline.js','physics.js','autopilot.js','coach.js'])(0,eval)(fs.readFileSync(path.join(J,f),'utf8'));
const{Kart,Walls,Progress,KARTS}=KartPhysics,W=new Walls([TRACK.outer,TRACK.inner]),P=new Progress(TRACK.center),L=P.total,dt=.001,C=TRACK.center,OUT={},LINES={};
for(const KN of Object.keys(KARTS)){const Q=JSON.parse(fs.readFileSync(path.join(__dirname,'learned-'+KN+'.json')));
const k=new Kart(KARTS[KN]);k.reset(C[466][0],C[466][1],Math.atan2(C[469][1]-C[466][1],C[469][0]-C[466][0]));k.temp=1;const line=Q.line.map(p=>({x:+p.x.toFixed(3),y:+p.y.toFixed(3),v:+p.v.toFixed(3)})),ap=new Autopilot(line,1,Q.best.g);
let h=null,ls=null,t=0,t0=null,laps=0,tr=[],lap=null,used=0;const smp=(t,s)=>[k.x,k.y,k.yaw,k.speed,t,s,k.steerWheel,k.thr,k.brk].map(v=>+v.toFixed(3));
for(let i=0;i<120000&&lap==null;i++){const u=ap.drive(k,dt);used=Math.max(used,u.brake);k.step(dt,u,W);t+=dt;const q=P.find(k.x,k.y,h);h=q.idx;if(ls!=null&&ls>L*.8&&q.s<L*.2){const over=q.s/Math.max(.1,k.speed);laps++;if(laps==3){lap=t-over-t0;tr.push(smp(lap,L));break}if(laps==2){t0=t-over;tr=[]}}if(laps==2&&(i%25==0||!tr.length)&&(!tr.length||q.s>tr[tr.length-1][5]))tr.push(smp(Math.max(0,t-t0),q.s));ls=q.s}
if(lap==null||k.hits||used)throw new Error(KN+' reference lap failed: '+k.hits+' hits, brake '+used);
tr[0][4]=0;tr[0][5]=0;for(const a of tr)a[2]=+Math.atan2(Math.sin(a[2]),Math.cos(a[2])).toFixed(4);
// average the pedal over about 0.4 s so coaching shows what to do, not the autopilot's small corrections
const th=tr.map((_,i)=>{const w=tr.slice(Math.max(0,i-7),i+8);return+(w.reduce((a,b)=>a+b[7],0)/w.length).toFixed(3)});tr.forEach((a,i)=>a[7]=th[i]);
OUT[KN]={lap:+lap.toFixed(3),gains:Q.best.g.map(v=>+v.toFixed(4)),line,trace:tr};
const n=440,rl=[];for(let i=0;i<n;i++){const s=L*i/n,a=Coach.poseAt({tr},Coach.timeAt({tr},s)),b=tr[Coach.indexAt(tr,s)];rl.push({x:+a.x.toFixed(3),y:+a.y.toFixed(3),v:b[3],th:b[7]})}LINES[KN]=rl;
console.log(KN,'reference',lap.toFixed(3),'brake used: no, mph',(Math.min(...tr.map(a=>a[3]))*2.237).toFixed(1),'-',(Math.max(...tr.map(a=>a[3]))*2.237).toFixed(1),'gas: full',(th.filter(v=>v>.8).length/th.length*100|0)+'%','part',(th.filter(v=>v>=.2&&v<=.8).length/th.length*100|0)+'%','off',(th.filter(v=>v<.2).length/th.length*100|0)+'%')}
fs.writeFileSync(path.join(J,'reference.js'),'// Laps driven in this simulator without the brake by tools/learn-lap.js. trace: x,y,yaw,speed,time,distance,steering,throttle,brake\nwindow.REFERENCES='+JSON.stringify(OUT)+';\n');
const R=RACELINE;fs.writeFileSync(path.join(J,'raceline.js'),'// Coaching lines (path, speed and pedal of each reference lap) and corner positions in metres from the start line\nwindow.RACELINE='+JSON.stringify({line:LINES.standard,lines:LINES,corners:R.corners,trackLength:+L.toFixed(1)})+';\n');
