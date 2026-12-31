import test from 'node:test';import assert from 'node:assert/strict';
import {CATALOG} from '../src/catalog.mjs';
import {cameraHeading,streetViewURL,roadViewURL,googleMapURL,destination,directionStyle} from '../src/map.mjs';
import {bearing,distance,plan} from '../src/solar.mjs';
test('roadview opens the exact camera position and correct clockwise heading',()=>{
 for(const s of CATALOG){const u=new URL(streetViewURL(s));assert.equal(u.hostname,'www.google.com');assert.equal(u.searchParams.get('map_action'),'pano');assert.equal(u.searchParams.get('viewpoint'),s.camera.join(','));assert.equal(Number(u.searchParams.get('heading')),Math.round(cameraHeading(s)));assert.ok(roadViewURL(s).endsWith(s.camera.join(',')));assert.equal(new URL(googleMapURL(s)).searchParams.get('query'),s.camera.join(','))}
});
test('published direction data is used without fabricating a target distance',()=>{
 const s=CATALOG.find(s=>s.id==='gamcheon'),p=plan(s,'2026-12-31','front');
 assert.ok(Math.abs(p.view-s.heading)<1e-9);assert.equal(p.distance,null);assert.equal(s.target,null);
 const endpoint=destination(s.camera,p.view,250);assert.ok(Math.abs(bearing(s.camera,endpoint)-p.view)<.001);assert.ok(Math.abs(distance(s.camera,endpoint)-250)<.001);
});
test('light diagram correctly distinguishes front, side, back, blue and night',()=>{
 assert.equal(directionStyle(0,{az:180,alt:20}).kind,'front');assert.equal(directionStyle(0,{az:90,alt:20}).kind,'side');assert.equal(directionStyle(0,{az:0,alt:5}).kind,'back');assert.equal(directionStyle(0,{az:90,alt:-5}).kind,'blue');assert.equal(directionStyle(0,{az:0,alt:-20}).kind,'night');
});

test('directions URL contains original verified coordinates in visit order',async()=>{
 const {directionsURL}=await import('../src/map.mjs');const sites=CATALOG.slice(0,4),p=new URL(directionsURL(sites));
 assert.equal(p.pathname,'/maps/dir/');assert.equal(p.searchParams.get('origin'),sites[0].camera.join(','));assert.equal(p.searchParams.get('destination'),sites[3].camera.join(','));assert.equal(p.searchParams.get('waypoints'),sites.slice(1,3).map(s=>s.camera.join(',')).join('|'));
});
