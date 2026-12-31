import {sync,summary,merge} from '../../src/genrank.mjs';
import pinned from '../../data/archive.generated.mjs';
import {VERSION,QUESTIONS} from '../../src/catalog.mjs';
const TTL=6*60*60*1000;
const RESPONSE_KEY='latest-response-v4',ARCHIVE_KEY='archive';
let pending=null,last=null;
const json=(obj,status=200)=>new Response(JSON.stringify(obj),{status,headers:{'content-type':'application/json; charset=utf-8','cache-control':'no-store','x-content-type-options':'nosniff'}});
const validArchive=a=>a?.schema===1&&a.source==='genrank_api_v2'&&Array.isArray(a.records)&&a.records.every(r=>typeof r.slug==='string'&&typeof r.week==='string'&&Array.isArray(r.responses));
const keyOf=r=>r.slug+':'+r.week;
function reconcile(a,b){
 const records=new Map(a.records.map(r=>[keyOf(r),r]));
 for(const r of b.records){const old=records.get(keyOf(r));if(!old||String(r.fetchedAt||'')>String(old.fetchedAt||''))records.set(keyOf(r),r)}
 const unavailable=new Map([...(a.unavailable||[]),...(b.unavailable||[])].sort((x,y)=>String(x.checkedAt).localeCompare(String(y.checkedAt))).map(x=>[keyOf(x),x]));
 return {...merge({...a,unavailable:[...unavailable.values()]},[...records.values()]),measurementWeeks:[...new Set([...(a.measurementWeeks||[]),...(b.measurementWeeks||[])])].sort()};
}
function storageFields(storageStatus){
 return {storageStatus,storageWarning:['invalid_binding','read_error','write_error','invalid_archive'].includes(storageStatus)};
}
export async function onRequestGet({request,env}){
 const key=env.GENRANK_API_KEY,kv=env.LIGHTMAP_DATA;
 let archive=pinned,storageStatus='unbound',stored=null;
 if(kv!==undefined){
  if(!kv||typeof kv.get!=='function'||typeof kv.put!=='function')storageStatus='invalid_binding';
  else try{
   stored=await kv.get(ARCHIVE_KEY,{type:'json'});
   if(stored===null||stored===undefined)storageStatus='empty';
   else if(validArchive(stored)){archive=reconcile(pinned,stored);storageStatus='ready'}
   else storageStatus='invalid_archive';
  }catch{storageStatus='read_error'}
 }
 if(!key)return json({version:VERSION,status:'not_configured',...storageFields(storageStatus),...summary(archive)});
 const cacheKey=new Request(new URL('/__lightmap_internal_edition_v4',request.url));
 const current=c=>c?.version===VERSION&&Number(c.records)>=archive.records.length&&c.checkedAt>=(Date.parse(pinned.updatedAt)||0)&&Date.now()-c.checkedAt<TTL;
 const canReadKV=storageStatus==='ready'||storageStatus==='empty';
 // A KV cache read failure must not skip in-memory or edge-cache fallbacks.
 const cachedData=c=>({...c,...storageFields(storageStatus==='ready'&&c.storageStatus==='write_error'?'write_error':storageStatus),status:c.status==='live'?'cached':c.status});
 if(canReadKV)try{const cached=await kv.get(RESPONSE_KEY,{type:'json'});if(current(cached))return json(cachedData(cached))}catch{storageStatus='read_error'}
 if(current(last))return json(cachedData(last));
 try{if(typeof caches!=='undefined'){const hit=await caches.default.match(cacheKey);if(hit){const data=await hit.json();if(current(data))return json(cachedData(data))}}}catch{}
 if(!pending)pending=(async()=>{
  try{
   const result=await sync(archive,key,{limit:QUESTIONS.length,refreshLatest:false,latestOnly:true});
   const latest=result.weeks[0],count=result.archive.records.filter(r=>r.week===latest).length;
   const status=count===QUESTIONS.length&&!result.errors.length?(result.received?'live':'cached'):count?'partial':'upstream_error';
   const complete=status==='live'||status==='cached',age=complete?21600:300;
   // Preserve all raw API data. Do not overwrite storage if reading it failed.
   if(storageStatus==='ready'||storageStatus==='empty'){
    try{
     const oldKeys=new Map((stored?.records||[]).map(r=>[keyOf(r),r.fetchedAt]));
     const needsArchive=storageStatus==='empty'||result.archive.records.some(r=>oldKeys.get(keyOf(r))!==r.fetchedAt);
     if(needsArchive)await kv.put(ARCHIVE_KEY,JSON.stringify(result.archive));
     storageStatus='ready';
    }catch{storageStatus='write_error'}
   }
   let data={version:VERSION,status,...storageFields(storageStatus),checkedAt:Date.now(),received:result.received,checkedWeek:latest,latestComplete:count===QUESTIONS.length,covered:result.covered,expected:result.expected,errors:result.errors.map(e=>e.code),...summary(result.archive)};
   if(storageStatus==='ready')try{await kv.put(RESPONSE_KEY,JSON.stringify(data),{expirationTtl:age})}catch{storageStatus='write_error';data={...data,...storageFields(storageStatus)}}
   last=complete?data:{...data,checkedAt:Date.now()-TTL+300000};
   try{if(typeof caches!=='undefined')await caches.default.put(cacheKey,new Response(JSON.stringify(data),{headers:{'cache-control':'public, max-age='+age,'content-type':'application/json'}}))}catch{}
   return data;
  }catch(e){const data={version:VERSION,status:'upstream_error',...storageFields(storageStatus),checkedAt:Date.now(),error:e.message,...summary(archive)};last={...data,checkedAt:Date.now()-TTL+300000};return data;}
 })().finally(()=>pending=null);
 return json(await pending);
}
