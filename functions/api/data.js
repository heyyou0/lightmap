import {sync,summary} from '../../src/genrank.mjs';
import pinned from '../../data/archive.json' with {type:'json'};
import {VERSION} from '../../src/catalog.mjs';
const TTL=6*60*60*1000;
let pending=null,last=null;
const json=(obj,status=200)=>new Response(JSON.stringify(obj),{status,headers:{'content-type':'application/json; charset=utf-8','cache-control':'no-store','x-content-type-options':'nosniff'}});
export async function onRequestGet({request,env}){
 const key=env.GENRANK_API_KEY;
 let archive=pinned;
 try{
  if(env.LIGHTMAP_DATA){const a=await env.LIGHTMAP_DATA.get('archive',{type:'json'});if(a?.source==='genrank_api_v2'&&Array.isArray(a.records)){const {merge}=await import('../../src/genrank.mjs');archive={...merge(pinned,a.records),measurementWeeks:[...new Set([...(pinned.measurementWeeks||[]),...(a.measurementWeeks||[])])].sort()}}}
 }catch{return json({version:VERSION,status:'storage_error',...summary(archive)})}
 if(!key)return json({version:VERSION,status:'not_configured',...summary(archive)});
 // Edge cache is a fallback; KV is recommended for a global, persistent archive.
 const cacheKey=new Request(new URL('/__lightmap_internal_edition_v2',request.url));
 try{
  if(env.LIGHTMAP_DATA){const cached=await env.LIGHTMAP_DATA.get('latest-response',{type:'json'});if(cached&&Date.now()-cached.checkedAt<TTL)return json({...cached,status:cached.status==='live'?'cached':cached.status})}
  if(last&&Date.now()-last.checkedAt<TTL)return json({...last,status:last.status==='live'?'cached':last.status});
  if(typeof caches!=='undefined'){const hit=await caches.default.match(cacheKey);if(hit){const data=await hit.json();if(Date.now()-data.checkedAt<TTL)return json({...data,status:data.status==='live'?'cached':data.status})}}
 }catch{}
 if(!pending)pending=(async()=>{
  try{
   const result=await sync(archive,key,{limit:3,refreshLatest:false,latestOnly:true});
   const latest=result.weeks[0],count=result.archive.records.filter(r=>r.week===latest).length;
   const status=count===3&&!result.errors.length?(result.received?'live':'cached'):count?'partial':'upstream_error';
   const data={version:VERSION,status,checkedAt:Date.now(),received:result.received,checkedWeek:latest,latestComplete:count===3,covered:result.covered,expected:result.expected,errors:result.errors.map(e=>e.code),...summary(result.archive)};
   const complete=status==='live'||status==='cached',age=complete?21600:300;
   last=data;if(!complete)last={...data,checkedAt:Date.now()-TTL+300000};
   // Cache persistence is best effort: a write failure must never discard a just-validated response.
   try{if(env.LIGHTMAP_DATA){await env.LIGHTMAP_DATA.put('archive',JSON.stringify(result.archive));await env.LIGHTMAP_DATA.put('latest-response',JSON.stringify(data),{expirationTtl:age})}}catch{}
   try{if(typeof caches!=='undefined')await caches.default.put(cacheKey,new Response(JSON.stringify(data),{headers:{'cache-control':'public, max-age='+age,'content-type':'application/json'}}))}catch{}
   return data;
  }catch(e){const data={version:VERSION,status:'upstream_error',checkedAt:Date.now(),error:e.message,...summary(archive)};last={...data,checkedAt:Date.now()-TTL+300000};return data;}
 })().finally(()=>pending=null);
 return json(await pending);
}
