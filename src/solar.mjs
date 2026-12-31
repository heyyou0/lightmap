// NOAA/Meeus solar geometry; azimuth clockwise from true north.
// Geometric altitude (no refraction); optional sampled obstruction profile.
import {shadowAssessment} from "./spatial.mjs";
const R=Math.PI/180,D=180/Math.PI;
export const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
export const norm=x=>(x%360+360)%360;
export const angularDistance=(a,b)=>Math.abs((norm(a-b)+180)%360-180);
export const localDate=(date,minutes=0)=>new Date(Date.parse(date+'T00:00:00+09:00')+minutes*60000);
export const fmt=m=>String(Math.floor(m/60)).padStart(2,'0')+':'+String(m%60).padStart(2,'0');
export function bearing(a,b){
 const f=a[0]*R,g=b[0]*R,l=(b[1]-a[1])*R;
 return norm(Math.atan2(Math.sin(l)*Math.cos(g),Math.cos(f)*Math.sin(g)-Math.sin(f)*Math.cos(g)*Math.cos(l))*D);
}
export function distance(a,b){
 const dLat=(b[0]-a[0])*R,dLon=(b[1]-a[1])*R;
 const h=Math.sin(dLat/2)**2+Math.cos(a[0]*R)*Math.cos(b[0]*R)*Math.sin(dLon/2)**2;
 return 6371008.8*2*Math.asin(Math.sqrt(clamp(h,0,1)));
}
export function solar(date,lat,lon){
 const t=(date.getTime()/86400000+2440587.5-2451545)/36525;
 const L=norm(280.46646+t*(36000.76983+t*0.0003032));
 const M=norm(357.52911+t*(35999.05029-0.0001537*t));
 const e=0.016708634-t*(0.000042037+0.0000001267*t);
 const C=Math.sin(M*R)*(1.914602-t*(0.004817+0.000014*t))+Math.sin(2*M*R)*(0.019993-0.000101*t)+Math.sin(3*M*R)*0.000289;
 const omega=125.04-1934.136*t,lambda=L+C-0.00569-0.00478*Math.sin(omega*R);
 const eps0=23+(26+(21.448-t*(46.815+t*(0.00059-t*0.001813)))/60)/60;
 const eps=eps0+0.00256*Math.cos(omega*R);
 const dec=Math.asin(Math.sin(eps*R)*Math.sin(lambda*R));
 const y=Math.tan(eps*R/2)**2;
 const eq=4*D*(y*Math.sin(2*L*R)-2*e*Math.sin(M*R)+4*e*y*Math.sin(M*R)*Math.cos(2*L*R)-0.5*y*y*Math.sin(4*L*R)-1.25*e*e*Math.sin(2*M*R));
 const utc=date.getUTCHours()*60+date.getUTCMinutes()+date.getUTCSeconds()/60;
 const ha=(norm((utc+eq+4*lon)/4)-180)*R, phi=lat*R;
 const alt=Math.asin(clamp(Math.sin(phi)*Math.sin(dec)+Math.cos(phi)*Math.cos(dec)*Math.cos(ha),-1,1))*D;
 const az=norm(Math.atan2(Math.sin(ha),Math.cos(ha)*Math.sin(phi)-Math.tan(dec)*Math.cos(phi))*D+180);
 return {alt,az};
}
export const MODES={
 front:{label:'선명한 순광',desc:'해가 카메라 뒤쪽에 있고 고도 10–55°',alt:[10,55],delta:[145,180],idealAlt:25,idealDelta:180,icon:'sun'},
 side:{label:'입체적인 측광',desc:'해가 피사체 옆쪽 65–115°에 있고 고도 8–45°',alt:[8,45],delta:[65,115],idealAlt:22,idealDelta:90,icon:'side'},
 silhouette:{label:'일출·노을 역광',desc:'해가 피사체 방향 35° 이내, 고도 -0.8–12°',alt:[-0.8,12],delta:[0,35],idealAlt:4,idealDelta:0,icon:'sunset'},
 blue:{label:'푸른빛 야경',desc:'시민박명 주변의 태양 고도 -8~-4° (조명 미검증)',alt:[-8,-4],delta:null,idealAlt:-6,idealDelta:null,icon:'moon'},
};
export const compassName=a=>['북','북동','동','남동','남','남서','서','북서'][Math.round(norm(a)/45)%8];
export function evaluate(mode,sun,view){
 const m=MODES[mode];if(!m)throw Error('MODE');
 const delta=angularDistance(sun.az,view),match=sun.alt>=m.alt[0]&&sun.alt<=m.alt[1]&&(!m.delta||delta>=m.delta[0]&&delta<=m.delta[1]);
 const da=Math.abs(sun.alt-m.idealAlt)/Math.max(2,(m.alt[1]-m.alt[0])/2);
 const dd=m.delta?Math.abs(delta-m.idealDelta)/Math.max(15,m.delta[1]-m.delta[0]):0;
 return {match,delta,score:Math.round(clamp(100-25*da-35*dd,0,100))};
}
export function plan(site,date,mode,start=0,end=1439,{profile=null,useShadow=false}={}){
 if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||!Number.isFinite(localDate(date).getTime())||!MODES[mode]||start<0||end>1439||start>end)throw Error('INVALID_INPUT');
 const view=Number.isFinite(site.heading)?norm(site.heading):bearing(site.camera,site.target),samples=[],windows=[];
 let window=null;
 for(let minute=0;minute<=1439;minute++){
  const sun=solar(localDate(date,minute),...site.camera),ev=evaluate(mode,sun,view);
  const shadow=shadowAssessment(mode,sun,profile,site),s={minute,...sun,...ev,geometryMatch:ev.match,shadow,match:ev.match&&!(useShadow&&shadow.filter)};samples.push(s);
  if(s.match){if(!window)window={start:minute,end:minute,best:s};window.end=minute;if(s.score>window.best.score)window.best=s;}
  else if(window){if(window.end-window.start>=4)windows.push(window);window=null;}
 }
 if(window&&window.end-window.start>=4)windows.push(window);
 const available=windows.flatMap(w=>{
  const a=Math.max(start,w.start),b=Math.min(end,w.end);
  if(b-a<4)return [];
  return [{start:a,end:b,best:samples.slice(a,b+1).reduce((a,b)=>a.score>=b.score?a:b)}];
 }).sort((a,b)=>b.best.score-a.best.score||a.start-b.start);
 const best=available[0]||null;
 const possible=windows.slice().sort((a,b)=>Math.min(Math.abs(a.start-end),Math.abs(a.end-start))-Math.min(Math.abs(b.start-end),Math.abs(b.end-start)))[0]||null;
 return {id:site.id,mode,date,view,profile,useShadow,geometryMinutes:samples.filter(s=>s.geometryMatch&&s.minute>=start&&s.minute<=end).length,blockedMinutes:samples.filter(s=>s.geometryMatch&&s.shadow.filter&&s.minute>=start&&s.minute<=end).length,distance:site.target?distance(site.camera,site.target):null,available,windows,best,possible,samples};
}
export function itinerary(items,transfer=30,visit=15){
 // Earliest completion DP over unique locations. Transfer may be directional.
 const chosen=items.filter(p=>p.available.length);
 if(chosen.length>20)throw Error("Too many sites for a single-city itinerary");
 const travel=typeof transfer==="function"?transfer:()=>transfer;
 let states=[{end:0,mask:0,path:[],score:0}];
 for(let step=0;step<chosen.length;step++){
  const next=new Map();
  for(const s of states)for(let i=0;i<chosen.length;i++){
   if(s.mask&(1<<i))continue;
   for(const w of chosen[i].available){
    const gap=s.path.length?travel(s.path.at(-1).id,chosen[i].id):0;
    if(!Number.isFinite(gap)||gap<0)continue;
    const start=Math.max(w.start,s.end+gap);
    const end=start+(chosen[i].visit??visit);
    if(end>w.end)continue;
    const entry={...s,end,mask:s.mask|(1<<i),score:s.score+w.best.score,path:[...s.path,{id:chosen[i].id,start,end,mode:chosen[i].mode}]};
    const key=entry.mask+':'+i;
    const prev=next.get(key);
    if(!prev||entry.end<prev.end||entry.end===prev.end&&entry.score>prev.score)next.set(key,entry);
   }
  }
  if(!next.size)break;
  states=[...next.values()];
 }
 return states.sort((a,b)=>b.path.length-a.path.length||b.score-a.score||a.end-b.end)[0]?.path||[];
}

// Search every possible start minute at the same duration for an actually
// schedulable single-city itinerary (under user's fixed transfer buffer).
// A candidate which fits for 5 minutes is not necessarily a 15-minute visit.
export function optimizeVisitWindow(plans,start,end,transfer=30,visit=15){
 if(!Number.isInteger(start)||!Number.isInteger(end)||start<0||end>1439||end-start<4||!(typeof transfer==="function"||Number.isInteger(transfer)&&transfer>=0)||!Number.isInteger(visit)||visit<1)throw Error('INVALID_VISIT_WINDOW');
 const duration=end-start;
 const routesAt=t=>itinerary(plans.map(p=>({...p,available:p.windows.flatMap(w=>{
  const a=Math.max(w.start,t),b=Math.min(w.end,t+duration);
  return b-a>=visit?[{start:a,end:b,best:w.best}]:[];
 })})),transfer,visit);
 const current={start,end,path:routesAt(start)};
 let best=current;
 for(let t=0;t+duration<=1439;t++){
  if(t===start)continue;
  const countBound=plans.filter(p=>p.windows.some(w=>Math.min(w.end,t+duration)-Math.max(w.start,t)>=visit)).length;
  if(countBound<best.path.length||countBound===best.path.length&&Math.abs(t-start)>=Math.abs(best.start-start))continue;
  const path=routesAt(t);
  if(path.length>best.path.length||path.length===best.path.length&&Math.abs(t-start)<Math.abs(best.start-start))best={start:t,end:t+duration,path};
 }
 return {current,best,shift:best.start-start};
}
