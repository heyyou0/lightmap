import test from 'node:test';import assert from 'node:assert/strict';
import {scopedEvidence,coverage,windowCoverage,optimizeWindow,weeklySeries} from '../src/insights.mjs';
import {CATALOG} from '../src/catalog.mjs';
import {plan} from '../src/solar.mjs';
const p=(id,start,end)=>({id,windows:[{start,end}]});
test('same-duration shift finds maximum coverage, nearest equal-count window',()=>{
 const plans=[p('a',300,360),p('b',340,390),p('c',800,900)];
 const x=optimizeWindow(plans,250,310);
 assert.equal(x.current.count,1);assert.deepEqual(x.best.ids,['a','b']);assert.equal(x.best.start,284);assert.equal(x.best.end-x.best.start,60);assert.deepEqual(x.gained,['b']);assert.deepEqual(x.lost,[]);
});
test('alternative time does not fabricate an available site from a short intersection',()=>{
 assert.equal(windowCoverage([p('a',300,330)],327,390).count,0);
 assert.equal(windowCoverage([p('a',300,330)],326,390).count,1);
 assert.throws(()=>optimizeWindow([],300,299));
});
test('answer coverage counts one response once even when it mentions several sites',()=>{
 const answers=[{ids:['a','b']},{ids:['a']},{ids:['z']}];
 assert.equal(coverage(['a','b'],answers).count,2);
 const ans=optimizeWindow([p('a',300,340),p('b',900,940)],900,950,answers);
 assert.deepEqual(ans.best.ids,['a']);assert.equal(ans.best.answers,2);
});
test('historical measurements distinguish no mention and not collected',()=>{
 const series=weeklySeries([{week:'2026-12-13',slug:'q',mentions:0,trials:6},{week:'2026-12-27',slug:'q',mentions:3,trials:6}],'q',['2026-12-13','2026-12-20','2026-12-27']);
 assert.equal(series[0].rate,.5);assert.equal(series[1].rate,null);assert.equal(series[2].rate,0);
});
test('question scope uses only matching question/edition and leaves public estimates out of answer count',()=>{
 const d={source:'genrank_api_v2',latest:'2026-12-27',sites:[{id:'a',claims:[],weekly:[{week:'2026-12-27',slug:'x',mentions:1,trials:6},{week:'2026-12-27',slug:'y',mentions:3,trials:6}]}],answers:[{week:'2026-12-20',slug:'x',ids:['a']},{week:'2026-12-27',slug:'y',ids:['a']},{week:'2026-12-27',slug:'x',ids:['a']}]};
 const x=scopedEvidence(d,'x');assert.equal(x.answers.length,1);assert.equal(x.sites.get('a').evidence.length,1);
 assert.deepEqual(scopedEvidence({latest:d.latest,sites:d.sites},'all').answers,[]);
});
test('winter Seoul example: actual geometry changes available candidates 1 → 3',()=>{
 const ps=CATALOG.filter(s=>['gwanghwamun','nseoul','banpo','ddp'].includes(s.id)).map(s=>plan(s,'2026-12-31','front',840,990)),x=optimizeWindow(ps,840,990);
 assert.equal(x.current.count,1);assert.equal(x.best.count,3);assert.equal(x.shift,-126);assert.deepEqual(x.gained,['nseoul','banpo']);
});
test('all verified photo locations have finite solar calculations',()=>{
 assert.equal(CATALOG.length,27);assert.equal(new Set(CATALOG.map(s=>s.id)).size,27);
 CATALOG.forEach(s=>{assert.ok(s.camera.every(Number.isFinite)&&(s.target?.every(Number.isFinite)||Number.isFinite(s.heading)));assert.ok(Number.isFinite(plan(s,'2026-12-31','front').view));assert.ok(s.photo.url.startsWith('https://commons.wikimedia.org/wiki/File:'))});
});

test('weekly counterfactual measures only region-connected real answers and separates missing',async()=>{
 const {weeklyOpportunities,answerImpact}=await import('../src/insights.mjs');
 const data={measurementWeeks:['2026-12-13','2026-12-20','2026-12-27'],editions:[{week:'2026-12-27',questions:[{slug:'q',collected:true}]},{week:'2026-12-13',questions:[{slug:'q',collected:true}]}],answers:[{week:'2026-12-27',slug:'q',ids:['a','b']},{week:'2026-12-27',slug:'q',ids:['b']},{week:'2026-12-27',slug:'q',ids:['outside']},{week:'2026-12-13',slug:'q',ids:['a']}]};
 const rows=weeklyOpportunities(data,[{id:'a',best:{}},{id:'b',best:null}],'q');
 assert.deepEqual(rows.map(x=>[x.week,x.feasible,x.mapped,x.rate]),[['2026-12-27',1,2,.5],['2026-12-20',0,0,null],['2026-12-13',1,1,1]]);
 assert.equal(answerImpact(data.answers,['a','b'],['a']).filter(x=>!x.possible.length).length,1);
});
