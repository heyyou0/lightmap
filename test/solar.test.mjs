import test from 'node:test';import assert from 'node:assert/strict';
import {solar,bearing,distance,angularDistance,localDate,plan,itinerary,evaluate} from '../src/solar.mjs';import {CATALOG} from '../src/catalog.mjs';
test('equator near vernal equinox noon (altitude ~88 degrees)',()=>{const s=solar(new Date('2026-03-20T12:00:00Z'),0,0);assert.ok(s.alt>85&&s.alt<=90)});
test('Seoul solstices noon angles (summer approx 76, winter 29 degrees)',()=>{assert.ok(Math.abs(solar(localDate('2026-06-21',750),37.55,126.98).alt-75.9)<1);assert.ok(Math.abs(solar(localDate('2026-12-21',750),37.55,126.98).alt-29)<1)});
test('bearing and angle wrap',()=>{assert.equal(bearing([0,0],[1,0]),0);assert.equal(bearing([0,0],[0,1]),90);assert.equal(angularDistance(350,10),20);assert.ok(Math.abs(distance([0,0],[0,1])-111195)<100)});
test('light condition relative to camera direction',()=>{assert.ok(evaluate('front',{az:180,alt:25},0).match);assert.ok(evaluate('side',{az:90,alt:22},0).match);assert.ok(evaluate('silhouette',{az:0,alt:4},0).match);assert.ok(!evaluate('silhouette',{az:180,alt:4},0).match);assert.ok(evaluate('blue',{az:20,alt:-6},100).match)});
test('winter Seoul same time: DDP fits silhouette, Gwanghwamun does not',()=>{let ddp=plan(CATALOG.find(s=>s.id==='ddp'),'2026-12-30','silhouette',840,1110);let gate=plan(CATALOG.find(s=>s.id==='gwanghwamun'),'2026-12-30','silhouette',840,1110);assert.ok(ddp.best);assert.equal(gate.best,null);assert.ok(ddp.best.start>=840&&ddp.best.end<=1110);assert.ok(ddp.samples.slice(ddp.best.start,ddp.best.end+1).every(x=>x.match))});
test('date and KST time boundaries',()=>{assert.equal(localDate('2026-12-30',0).toISOString(),'2026-12-29T15:00:00.000Z');assert.throws(()=>plan(CATALOG[0],'abc','front'));assert.throws(()=>plan(CATALOG[0],'2026-12-30','front',800,700))});
test('itinerary unique places and transfer buffers',()=>{const make=(id,start,end)=>({id,mode:'blue',available:[{start,end,best:{score:99}}]});const route=itinerary([make('a',300,350),make('b',360,450),make('c',360,450)],20,15);assert.equal(route.length,3);assert.equal(new Set(route.map(x=>x.id)).size,3);assert.ok(route.every((x,i)=>i===0||x.start>=route[i-1].end+20))});

test('same-duration route optimization respects actual visit duration and transfer buffers',async()=>{
 const {optimizeVisitWindow}=await import('../src/solar.mjs');
 const fixture=(id,start,end)=>({id,mode:'front',windows:[{start,end,best:{score:90}}]});
 const ps=[fixture('a',300,340),fixture('b',360,400),fixture('short',310,314)];
 const {current,best}=optimizeVisitWindow(ps,250,330,10,15);
 assert.equal(current.path.length,1);assert.equal(best.path.length,2);assert.equal(best.end-best.start,80);
 assert.equal(best.path[1].start>=best.path[0].end+10,true);
 for(const x of best.path){const w=ps.find(p=>p.id===x.id).windows[0];assert.ok(x.start>=w.start&&x.end<=w.end&&x.end-x.start===15);assert.ok(x.start>=best.start&&x.end<=best.end)}
 assert.ok(!best.path.some(x=>x.id==='short'));
});
