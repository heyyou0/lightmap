// Snapshot-derived estimates; no user location or live third-party API request.
import {distance} from './solar.mjs';
const circularIndex=(az,step,n)=>Math.round(((az%360+360)%360)/step)%n;
function band(profile,az){
 if(!profile?.angles?.length)return null;
 const i=circularIndex(az,profile.step,profile.angles.length);
 return Number.isFinite(profile.angles[i])?profile.angles[i]:null;
}
// Distinguish an observed obstruction from the absence of a recorded obstruction.
export function obstructionAt(profile,sun){
 const terrain=band(profile?.terrain,sun.az),building=band(profile?.buildings,sun.az);
 const b=profile?.buildings,unknownBuilding=!b?.angles?.length||!!b.unknown?.[circularIndex(sun.az,b.step,b.angles.length)];
 const cutoff=terrain===null&&!(building>0)?null:Math.max(terrain??-Infinity,building>0?building:-Infinity);
 if(cutoff!==null&&sun.alt<=cutoff&&cutoff>-.8)return {state:'blocked',cutoff,terrain,building,reason:building>0&&building>= (terrain??-Infinity)?'건물':'고도면'};
 return {state:terrain===null||unknownBuilding?'unknown':'sampled-clear',cutoff,terrain,building,reason:null};
}
export function shadowAssessment(mode,sun,siteProfiles,site){
 const camera=obstructionAt(siteProfiles?.camera,sun),target=site.target?obstructionAt(siteProfiles?.target,sun):null;
 if(mode==='blue')return {camera,target,state:'not-applicable',filter:false,reference:'박명'};
 const chosen=mode==='silhouette'?camera:target;
 // A known camera shadow is not proof of subject shadow for front/side shots.
 return {camera,target,state:chosen?.state||'unknown',filter:chosen?.state==='blocked',reference:mode==='silhouette'?'카메라':'피사체 기준점'};
}
export function travelLeg(a,b,mode='car',margin=10,spatial={}){
 if(!a||!b||a.city!==b.city)return {minutes:Infinity,source:'unavailable',km:null,base:null,margin};
 if(a.id===b.id)return {minutes:0,source:'same',km:0,base:0,margin:0};
 const m=spatial.routes?.[a.city]?.[mode],i=m?.ids?.indexOf(a.id)??-1,j=m?.ids?.indexOf(b.id)??-1;
 if(i>=0&&j>=0){
  const sec=m.durations?.[i]?.[j],meters=m.distances?.[i]?.[j],snapA=m.snaps?.[i],snapB=m.snaps?.[j];
  if(!Number.isFinite(sec)||!Number.isFinite(meters)||!Number.isFinite(snapA)||!Number.isFinite(snapB)||Math.max(snapA,snapB)>1000)return {minutes:Infinity,source:'unavailable',km:null,base:null,margin};
  const access=Math.ceil((snapA+snapB)/1000/4*60),base=Math.max(1,Math.ceil(sec/60)),km=meters/1000;
  return {minutes:base+access+margin,source:'osrm',km,base,access,margin,snap:Math.max(snapA,snapB),fetchedAt:m.fetchedAt};
 }
 // Explicitly labeled conservative fallback; not a real routed distance.
 const km=distance(a.camera,b.camera)/1000,base=Math.max(1,Math.ceil(km*1.5/(mode==='foot'?4:25)*60));
 return {minutes:base+margin,source:'estimate',km,base,access:0,margin};
}
