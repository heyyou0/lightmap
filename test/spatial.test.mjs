import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';
import {travelLeg,obstructionAt,shadowAssessment} from '../src/spatial.mjs';
import {plan,itinerary,optimizeVisitWindow} from '../src/solar.mjs';
import {CATALOG,matchSite} from '../src/catalog.mjs';
const spatial=JSON.parse(fs.readFileSync('data/spatial.json'));
const site=id=>CATALOG.find(s=>s.id===id);
test('real measured road-network matrix differentiates car and walking, includes per-leg access and margin',()=>{
 const a=site('gwanghwamun'),b=site('lotte'),c=travelLeg(a,b,'car',10,spatial),w=travelLeg(a,b,'foot',10,spatial);
 assert.equal(c.source,'osrm');assert.equal(w.source,'osrm');assert.ok(c.base<w.base);assert.ok(c.km>13);assert.equal(c.minutes,c.base+c.access+10);assert.equal(travelLeg(a,b,'car',20,spatial).minutes,c.minutes+10);
 assert.equal(travelLeg(site('udo'),site('seongsan'),'car',10,spatial).minutes,Infinity);
});
test('routing no connection is not silently replaced by short distance estimate',()=>{
 const a=site('gwanghwamun'),b=site('lotte');
 const bad={routes:{서울:{car:{ids:[a.id,b.id],durations:[[0,null],[null,0]],distances:[[0,null],[null,0]],snaps:[0,0]}}}};
 assert.equal(travelLeg(a,b,'car',0,bad).minutes,Infinity);
 assert.equal(travelLeg(a,b,'car',0,{}).source,'estimate');
});
test('no cap at 7, asymmetric pairwise durations and impossible leg respected',()=>{
 const items=Array.from({length:9},(_,i)=>({id:String(i),mode:'blue',windows:[{start:i*30,end:i*30+20,best:{score:90}}],available:[{start:i*30,end:i*30+20,best:{score:90}}]}));
 const f=(a,b)=>Number(b)>Number(a)?10:Infinity;
 const route=itinerary(items,f,15);assert.equal(route.length,9);assert.ok(route.every((x,i)=>i===0||x.start>=route[i-1].end+f(route[i-1].id,x.id)));
 assert.equal(optimizeVisitWindow(items,0,260,f,15).current.path.length,9);
});
test('obstruction is different from missing data; no zero-height pseudo-building at negative sun altitude',()=>{
 const terrain={step:90,angles:[-0.8,5,0,5]},buildings={step:90,angles:[0,20,0,0],unknown:[false,false,true,false]};
 assert.equal(obstructionAt({terrain,buildings},{az:90,alt:10}).state,'blocked');
 assert.equal(obstructionAt({terrain,buildings},{az:180,alt:15}).state,'unknown');
 assert.equal(obstructionAt({terrain,buildings},{az:0,alt:-.3}).state,'sampled-clear');
 assert.equal(obstructionAt(null,{az:10,alt:10}).state,'unknown');
 assert.equal(shadowAssessment('front',{az:90,alt:10},{camera:{terrain,buildings}},{target:null}).filter,false);
 assert.equal(shadowAssessment('blue',{az:90,alt:-6},{camera:{terrain,buildings}},{}).filter,false);
});
test('actual sampled terrain + structure profile changes sunset windows while keeping geometry-only comparison',()=>{
 const profile=spatial.profiles.dodam,s=site('dodam'),d='2026-12-31';
 assert.equal(profile.camera.terrain.elevations.length,96);assert.equal(profile.camera.buildings.angles.length,36);
 const base=plan(s,d,'silhouette',0,1439,{profile,useShadow:false}),adjusted=plan(s,d,'silhouette',0,1439,{profile,useShadow:true});
 assert.ok(adjusted.blockedMinutes>0);assert.equal(base.geometryMinutes,adjusted.geometryMinutes);
 assert.ok(adjusted.samples.filter(x=>x.match).length<base.samples.filter(x=>x.match).length);
 assert.ok(adjusted.samples.every(x=>!x.match||!x.shadow.filter));
});
test('all nine new verified locations map exact response aliases and have real spatial provenance',()=>{
 for(const id of ['seokchon','cheonggye','dodam','hwaseong','gyeonggijeon','anmok','suncheon','seoulforest','udo']){
  const s=site(id);assert.equal(matchSite(s.entity),id);assert.ok(s.photo.licenseUrl.startsWith('https://creativecommons.org/'));assert.equal(spatial.profiles[id].camera.terrain.elevations.length,96);assert.ok(spatial.profiles[id].camera.buildings.fetchedAt);
 }
 assert.ok(spatial.generatedAt);assert.equal(spatial.profiles.lotte,undefined);assert.equal(spatial.profiles.busantower,undefined);
});
