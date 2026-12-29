// Lines the simulated lap up with the speed trace measured from the 2023 onboard video.
const{laps}=require('./sim-test.js'),fs=require('fs'),path=require('path');
const T=JSON.parse(fs.readFileSync(path.join(__dirname,'onboard-trace.json'))),f=t=>{const u=(t-T.t0)/T.dt,i=Math.max(0,Math.min(T.hz.length-2,u|0));return T.hz[i]+(T.hz[i+1]-T.hz[i])*(u-i)};
for(const pace of[1,.95]){const x=laps(pace,2),R=x.tr,M=R.length;let m=0;R.forEach(r=>m+=r[1]*.001);let B=null;
for(let lap=25;lap<25.8;lap+=.1)for(let ts=177.6;ts<213;ts+=.1){let I=0,e=0,V=[];for(let u=.005;u<1;u+=.01)I+=f(ts+u*lap)*lap*.01;const k=m/I;for(let u=0;u<1;u+=.01){const w=f(ts+u*lap)*k,v=R[u*M|0];e+=(w-v[1])**2;V.push([v[0],w,v[1]])}e=Math.sqrt(e/100);if(!B||e<B.e)B={e,lap,V}}
const r=(i,g)=>(g(...B.V.map(v=>v[i]))*2.237).toFixed(1);console.log('pace',pace,'sim lap',x.laps[1],'real',B.lap.toFixed(1),'| mph sim',r(2,Math.min)+'-'+r(2,Math.max),'real',r(1,Math.min)+'-'+r(1,Math.max),'| typical speed gap',(B.e*2.237).toFixed(1),'mph')}
