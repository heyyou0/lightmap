import test from 'node:test';import assert from 'node:assert/strict';
import {goalJourney,optimizeGoalJourney,journeyAnswerEvidence} from '../src/journey.mjs';
import {plan} from '../src/solar.mjs';import {CATALOG} from '../src/catalog.mjs';import {travelLeg} from '../src/spatial.mjs';import {summary} from '../src/genrank.mjs';import {readFileSync} from 'node:fs';
const p=(id,mode,start,end)=>({id,mode,windows:[{start,end}]});
test('multiple goals with directional routing, anchors and per-site access',()=>{
 const ps=[p('a','front',20,50),p('b','side',50,90),p('c','blue',90,120)],g=['front','side','blue'],travel=(a,b)=>a===b?0:a==='o'&&b==='a'?10:a==='a'&&b==='b'?10:a==='b'&&b==='c'?5:a==='c'&&b==='d'?10:Infinity;
 const result=goalJourney(ps,g,10,130,travel,{origin:'o',destination:'d',visit:15,access:{b:{start:65,end:90}}});assert.equal(result.count,3);assert.deepEqual(result.path.map(x=>x.start),[20,65,90]);assert.equal(result.finish,115);
 assert.equal(goalJourney(ps,g,10,105,travel,{origin:'o',destination:'d',visit:15}).count,0);
 assert.equal(goalJourney(ps,g,10,130,travel,{origin:'o',destination:'d',visit:15,access:{b:{excluded:true}}}).count,0);
});
test('one location can satisfy two separate goals but never simultaneously',()=>{
 const ps=[p('a','front',10,40),p('a','side',25,55)];const r=goalJourney(ps,['front','side'],10,60,()=>Infinity,{visit:20});assert.equal(r.count,2);assert.deepEqual(r.path.map(x=>x.start),[10,30]);
 const impossible=goalJourney(ps,['front','side'],10,35,()=>0,{visit:20});assert.equal(impossible.count,1);
});
test('same-duration shift maximizes goals, minimum time change',()=>{
 const ps=[p('a','front',100,180),p('b','side',190,240)],g=['front','side'],opt=optimizeGoalJourney(ps,g,100,200,()=>5,{visit:15});assert.equal(opt.current.count,1);assert.equal(opt.best.count,2);assert.equal(opt.best.start,105);assert.equal(opt.best.end,205);
});
test('weekly evidence uses only real connected answer IDs, not missing weeks',()=>{
 const ps=[p('a','front',10,60),p('b','side',30,90)],g=['front','side'],data={answers:[{week:'w1',slug:'q',ids:['a','b']},{week:'w1',slug:'q',ids:['a']},{week:'w1',slug:'q',ids:['x']},{week:'w2',slug:'other',ids:['b']}],measurementWeeks:['w1','w2','w3'],editions:[{week:'w1',questions:[{slug:'q',collected:true}]}]};const r=journeyAnswerEvidence(data,ps,g,10,90,()=>5,{},'q');assert.equal(r.full,1);assert.equal(r.mapped,2);assert.equal(r.editions.find(x=>x.week==='w1').partial,1);assert.equal(r.editions.find(x=>x.week==='w3').collected,0);
});
test('actual data: four different photos in Seoul by shifting 270-minute trip',()=>{
 const data=summary(JSON.parse(readFileSync('data/archive.json','utf8'))),sp=JSON.parse(readFileSync('data/spatial.json','utf8')),goals=['front','side','silhouette','blue'],cities=CATALOG.filter(s=>s.city==='서울'),ids=new Set(data.answers.filter(x=>x.week==='2026-12-27').flatMap(x=>x.ids)),plans=cities.filter(s=>ids.has(s.id)).flatMap(s=>goals.map(g=>plan(s,'2027-01-01',g,0,1439,{profile:sp.profiles[s.id],useShadow:true})));
 const travel=(a,b)=>travelLeg(cities.find(s=>s.id===a),cities.find(s=>s.id===b),'car',10,sp).minutes,opt=optimizeGoalJourney(plans,goals,780,1050,travel,{});assert.equal(opt.current.count,3);assert.equal(opt.best.count,4);assert.equal(opt.best.start,807);assert.equal(opt.best.end,1077);for(const [i,x] of opt.best.path.entries()){assert.ok(plans.find(p=>p.id===x.id&&p.mode===x.mode).windows.some(w=>w.start<=x.start&&w.end>=x.end));if(i)assert.ok(x.start>=opt.best.path[i-1].end+(opt.best.path[i-1].id===x.id?0:travel(opt.best.path[i-1].id,x.id)));}
});

test('bounded and unrestricted alternatives differ, with no change at zero limit',async()=>{
 const {journeyAlternatives}=await import('../src/journey.mjs');
 const ps=[p('a','front',100,180),p('b','side',220,260)],g=['front','side'];
 const r=journeyAlternatives(ps,g,100,200,()=>0,{visit:15,maxShift:30});
 assert.equal(r.current.count,1);assert.equal(r.bounded.count,1);assert.equal(r.unlimited.count,2);assert.equal(r.unlimited.start,135);
 const fixed=journeyAlternatives(ps,g,100,200,()=>0,{visit:15,maxShift:0});assert.deepEqual(fixed.bounded,fixed.current);
 assert.equal(optimizeGoalJourney(ps,g,100,200,()=>0,{visit:15,maxShift:35}).best.count,2);
});
test('weather screening excludes missing or rainy hours and clips windows precisely',async()=>{
 const {forecastWindows}=await import('../src/journey.mjs');
 const plans=[p('a','front',30,180),p('b','side',0,180)];
 const forecast={a:{time:['2027-01-01T00:00','2027-01-01T01:00','2027-01-01T02:00'],cloud_cover:[25,null,60],precipitation:[0,0,0.2]}};
 const result=forecastWindows(plans,forecast,'2027-01-01');
 assert.deepEqual(result,[p('a','front',30,60)]);
});
test('standardized benchmark respects candidate IDs, 30-minute bounds and excludes missing cities',async()=>{
 const {benchmarkJourneys}=await import('../src/journey.mjs');const catalog=[{id:'a',city:'서울'},{id:'b',city:'대전'}];
 const response={answers:[{week:'w',slug:'q',ids:['a']}]};
 const b=benchmarkJourneys(response,catalog,(s,d,g)=>p(s.id,g,480,1100),()=>()=>0,'2027-01-01','w','q');
 assert.equal(b.n,3);assert.equal(b.covered,1);assert.equal(b.cities,2);assert.ok(b.scenarios.every(x=>x.sites===1&&Math.abs(x.boundedShift)<=30&&x.unlimited>=x.bounded&&x.bounded>=x.current));
 assert.equal(benchmarkJourneys(response,catalog,()=>{},()=>{},'2027-01-01','other','q').n,0);
});

test('individual answer vs union vs time shift has a reproducible observed bottleneck and actual paths',async()=>{
 const {explainJourneyCase,journeyAlternatives}=await import('../src/journey.mjs');
 const data=summary(JSON.parse(readFileSync('data/archive.json','utf8'))),sp=JSON.parse(readFileSync('data/spatial.json','utf8')),goals=['front','side','silhouette','blue'],sites=CATALOG.filter(s=>s.city==='서울'),week='2026-12-27';
 const ids=new Set(data.answers.filter(a=>a.week===week).flatMap(a=>a.ids)),plans=sites.filter(s=>ids.has(s.id)).flatMap(s=>goals.map(g=>plan(s,'2027-01-01',g,0,1439,{profile:sp.profiles[s.id],useShadow:true}))),travel=(a,b)=>travelLeg(sites.find(s=>s.id===a),sites.find(s=>s.id===b),'car',10,sp).minutes,options={visit:15,maxShift:30};
 const r=journeyAlternatives(plans,goals,780,1050,travel,options),rows=journeyAnswerEvidence(data,plans,goals,780,1050,travel,options).rows.filter(a=>a.week===week);
 const c=explainJourneyCase(plans,goals,r.current,r.bounded,travel,options,rows);
 assert.equal(c.checkedAnswers,11);assert.equal(c.solo.count,2);assert.equal(c.fixed.count,3);assert.equal(c.recommended.count,4);assert.equal(c.unionGain,1);assert.equal(c.timeGain,1);assert.equal(c.shift,27);
 const blue=c.failures.find(f=>f.goal==='blue');assert.equal(blue.kind,'after-end');assert.ok(blue.earliestFinish>1050);assert.equal(blue.shot.mode,'blue');assert.ok(c.solo.path.every(x=>c.answer.matched.includes(x.id)));
 assert.equal(explainJourneyCase(plans,goals,r.current,r.bounded,travel,options,[]).solo,null);
});
test('diagnostic distinguishes a joint scheduling tradeoff from individually impossible goal',async()=>{
 const {explainJourneyCase}=await import('../src/journey.mjs');
 const ps=[p('a','front',100,115),p('a','side',100,115)],goals=['front','side'],options={visit:15},r=goalJourney(ps,goals,100,115,()=>0,options);
 const c=explainJourneyCase(ps,goals,r,r,()=>0,options,[]);
 assert.equal(c.failures[0].kind,'joint');assert.equal(c.failures[0].individual.start,100);
});
