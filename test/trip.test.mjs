import test from 'node:test';import assert from 'node:assert/strict';
import {fixedTrip,repairTrip,tripConflict,tripAnswerImpact} from '../src/trip.mjs';
import {CATALOG} from '../src/catalog.mjs';import {plan} from '../src/solar.mjs';import {travelLeg} from '../src/spatial.mjs';import {summary} from '../src/genrank.mjs';import {readFileSync} from 'node:fs';
const p=(id,mode,start,end)=>({id,mode,windows:[{start,end}]});
test('locked events are preserved exactly and crossed only with travel time',()=>{
 const anchors=[{id:'b',start:50,end:65,label:'예약'}],ps=[p('a','front',10,40),p('c','side',70,110)],goals=['front','side'],move=(a,b)=>a===b?0:10;
 const r=fixedTrip(ps,goals,0,110,move,{anchors,origin:'a',destination:'c',visit:15});
 assert.equal(r.count,2);assert.deepEqual(r.events.map(x=>[x.kind,x.id,x.start,x.end]),[['shot','a',10,25],['fixed','b',50,65],['shot','c',75,90]]);
});
test('globally optimal subset is propagated across locked gaps, not greedy locally',()=>{
 const ps=[p('a','front',0,10),p('a','side',0,10),p('a','front',20,30)],goals=['front','side'];
 const r=fixedTrip(ps,goals,0,30,()=>0,{visit:10,anchors:[{id:'a',start:10,end:20}]});
 assert.equal(r.count,2);assert.deepEqual(r.path.map(x=>x.mode),['side','front']);
});
test('travel-only conflict is distinct from zero photo opportunities',()=>{
 const o={anchors:[{id:'b',start:10,end:20}],origin:'a',destination:'b',visit:5};
 assert.equal(fixedTrip([],['front'],0,30,()=>15,o),null);
 assert.equal(tripConflict(0,30,()=>15,o).shortage,5);
 assert.equal(fixedTrip([],['front'],0,30,()=>5,o).count,0);
 assert.equal(repairTrip([],['front'],5,30,()=>10,{...o,before:5}).best.before,5);
 assert.throws(()=>fixedTrip([],['front'],0,30,()=>0,{anchors:[{id:'a',start:10,end:22},{id:'b',start:20,end:25}]}),/OVERLAPPING/);
});
test('independent early/late allowance chooses global minimum additional minutes',()=>{
 const ps=[p('a','front',90,110),p('a','side',150,170)],g=['front','side'],opt={visit:15,before:15,after:20,anchors:[{id:'a',start:125,end:140}]};
 const r=repairTrip(ps,g,100,145,()=>0,opt);
 assert.equal(r.current.count,0);assert.equal(r.best.count,2);assert.equal(r.best.before,5);assert.equal(r.best.after,20);assert.equal(r.best.added,25);assert.deepEqual(r.best.events.find(x=>x.kind==='fixed'),{kind:'fixed',id:'a',start:125,end:140,label:'고정 일정'});
 assert.equal(repairTrip(ps,g,100,145,()=>0,{...opt,before:0,after:20}).best.count,1);
});
test('exact repair agrees with exhaustive enumeration of all start/end pairs',()=>{
 let seed=24;const rand=n=>{seed=(seed*1664525+1013904223)>>>0;return seed%n};
 for(let i=0;i<30;i++){
  const goals=['front','side','blue'],ps=['a','b','c'].flatMap(id=>goals.map(g=>{const s=rand(40);return p(id,g,s,s+6+rand(20))})),opts={visit:5,anchors:[{id:'b',start:20,end:25}],before:5,after:6,origin:'a',destination:'c'},move=(a,b)=>a===b?0:(a==='a'&&b==='c'?4:2);
  const got=repairTrip(ps,goals,10,40,move,opts),all=[];
  for(let before=0;before<=5;before++)for(let after=0;after<=6;after++){const r=fixedTrip(ps,goals,10-before,40+after,move,opts);if(r)all.push({count:r.count,cost:before+after});}
  all.sort((a,b)=>b.count-a.count||a.cost-b.cost);
  assert.equal(got.best?.count,all[0]?.count);assert.equal(got.best?.added,all[0]?.cost);
 }
});
test('actual GenRank candidate counterfactual with two locked appointments',()=>{
 const data=summary(JSON.parse(readFileSync('data/archive.json','utf8'))),sp=JSON.parse(readFileSync('data/spatial.json','utf8')),goals=['front','side','silhouette','blue'],week='2026-12-27',cities=CATALOG.filter(s=>s.city==='서울'),all=cities.flatMap(s=>goals.map(g=>plan(s,'2027-01-01',g,0,1439,{profile:sp.profiles[s.id],useShadow:true}))),ids=new Set(data.answers.filter(a=>a.week===week).flatMap(a=>a.ids)),observed=all.filter(p=>ids.has(p.id)),travel=(a,b)=>travelLeg(cities.find(s=>s.id===a),cities.find(s=>s.id===b),'car',10,sp).minutes;
 const options={visit:15,before:0,after:30,anchors:[{id:'gwanghwamun',start:840,end:870,label:'예약'},{id:'ddp',start:930,end:950,label:'필수 방문'}]};
 const r=repairTrip(observed,goals,780,1050,travel,options),e=tripAnswerImpact(data,all,goals,780,1050,travel,options,week);
 assert.equal(e.solos,11);assert.equal(e.best.result.count,2);assert.equal(e.union.count,3);assert.equal(r.current.count,3);assert.equal(r.best.count,4);assert.equal(r.best.added,27);assert.equal(r.best.after,27);assert.equal(r.best.start,780);assert.equal(r.best.end,1077);
 assert.deepEqual(r.best.events.filter(x=>x.kind==='fixed').map(({kind,...rest})=>rest),options.anchors);
 assert.equal(e.questionImpact.find(q=>q.slug==='travel-attractions-best-general-3').without.count,2);
 assert.equal(r.best.path.find(x=>x.mode==='blue').start,1062);
 for(const [i,x] of r.best.events.entries()){if(i)assert.ok(x.start>=r.best.events[i-1].end+(r.best.events[i-1].id===x.id?0:travel(r.best.events[i-1].id,x.id)));if(x.kind==='shot'){assert.ok(ids.has(x.id));assert.ok(observed.find(p=>p.id===x.id&&p.mode===x.mode).windows.some(w=>w.start<=x.start&&w.end>=x.end));}}
 assert.equal(repairTrip(observed,goals,780,1050,travel,{...options,after:26}).best.count,3);
});
