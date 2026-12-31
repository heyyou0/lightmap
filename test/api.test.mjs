import test from 'node:test';import assert from 'node:assert/strict';
import {QUESTIONS} from '../src/catalog.mjs';
import {prepareArchive} from '../scripts/prepare-archive.mjs';
const archived=await prepareArchive();
const request=new Request('https://lightmap.test/api/data');
const week='2026-12-27';
test('runtime actual request path, auth, no-key and failed response, cache and changing results',async()=>{
 const original=globalThis.fetch;
 try{
  const fresh=async name=>(await import('../functions/api/data.js?test='+name)).onRequestGet;
  const noKey=await fresh('missing');const pending=await (await noKey({request,env:{}})).json();
  assert.equal(pending.status,'not_configured'); // a genuine build archive may already exist in Actions.
  assert.equal(pending.source,'genrank_api_v2');
  assert.equal(pending.records,archived.records.length);
  const failed=await fresh('unauthorized');globalThis.fetch=async()=>new Response(null,{status:401});
  const error=await(await failed({request,env:{GENRANK_API_KEY:'test-only'}})).json();assert.equal(error.status,'upstream_error');assert.equal(error.error,'UPSTREAM_401');assert.deepEqual(error.answers,pending.answers);
  // Use a test date not present in the measured archive, to require direct dated requests.
  const edition='2099-01-04',calls=[];
  globalThis.fetch=async(url,opts)=>{
   assert.equal(opts.headers.Authorization,'Bearer test-only');calls.push(url);
   if(url.includes('/runs?'))return Response.json({runs:[{status:'completed',week_start:edition,scope:'national',language:'ko'}]});
   const u=new URL(url),slug=u.pathname.split('/')[4];assert.equal(u.searchParams.get('week'),edition);
   return Response.json({question:{slug},week_start:edition,responses:[{model_id:'test-model',week_start:edition,status:'ok',response_text:'남산서울타워 사진',entities:[{name:'남산서울타워',role:'answer'}]}]});
  };
  const handler=await fresh('success');const env={GENRANK_API_KEY:'test-only'};
  const live=await(await handler({request,env})).json();assert.equal(live.status,'live');assert.equal(live.latest,edition);assert.equal(live.received,QUESTIONS.length);assert.equal(live.answers.filter(a=>a.week===edition).length,QUESTIONS.length);assert.equal(calls.length,QUESTIONS.length+1);
  assert.ok(live.sites.find(s=>s.id==='nseoul').evidence.length);assert.equal(live.sites.find(s=>s.id==='banpo').evidence.length,0);
  const cached=await(await handler({request,env})).json();assert.equal(cached.status,'cached');assert.equal(calls.length,QUESTIONS.length+1);
  assert.ok(!JSON.stringify(live).includes('test-only'));
 }finally{globalThis.fetch=original;}
});

test('KV diagnostics distinguish binding, read and write failures while preserving real API data',async()=>{
 const original=globalThis.fetch;const edition='2099-01-04';
 try{
  globalThis.fetch=async(url)=>{
   if(url.includes('/runs?'))return Response.json({runs:[{status:'completed',week_start:edition,scope:'national',language:'ko'}]});
   const slug=new URL(url).pathname.split('/')[4];return Response.json({question:{slug},week_start:edition,responses:[{model_id:'test',week_start:edition,status:'ok',response_text:'경복궁 사진',entities:[{name:'경복궁'}]}]});
  };
  for(const [name,binding,expected] of [
   ['absent',undefined,'unbound'],
   ['invalid','namespace-name','invalid_binding'],
   ['read',{get(){throw Error('read')},put(){throw Error('must not write')}},'read_error'],
   ['write',{get:async()=>null,put(){throw Error('write')}},'write_error'],
   ['ready',{get:async()=>null,put:async()=>{}},'ready']
  ]){
   const handler=(await import('../functions/api/data.js?storage='+name)).onRequestGet;
   const response=await (await handler({request,env:{GENRANK_API_KEY:'test-only',LIGHTMAP_DATA:binding}})).json();
   assert.equal(response.status,'live');assert.equal(response.storageStatus,expected);assert.equal(response.latest,edition);assert.equal(response.records,archived.records.length+QUESTIONS.length);
  }
 }finally{globalThis.fetch=original}
});

test('production handler revalidates the latest measured question even if it is already archived',async()=>{
 const original=globalThis.fetch,edition='2099-01-04',calls=[];
 const responses=QUESTIONS.map(q=>({slug:q.slug,week:edition,fetchedAt:'2026-01-01T00:00:00Z',responses:[{model:'old',status:'ok',names:['경복궁'],text:'경복궁 사진',citations:[]}]}));
 const kvStore=new Map([['archive',{schema:1,source:'genrank_api_v2',records:responses}]]);
 const env={GENRANK_API_KEY:'test-only',LIGHTMAP_DATA:{get:async k=>kvStore.get(k)??null,put:async(k,v)=>kvStore.set(k,JSON.parse(v))}};
 try{
  globalThis.fetch=async(url)=>{calls.push(url);if(url.includes('/runs?'))return Response.json({runs:[{status:'completed',week_start:edition,language:'ko',scope:'national'}]});const slug=new URL(url).pathname.split('/')[4];return Response.json({question:{slug},week_start:edition,responses:[{model_id:'new',week_start:edition,status:'ok',response_text:'남산서울타워 사진',entities:[{name:'남산서울타워'}]}]})};
  const handler=(await import('../functions/api/data.js?revalidate')).onRequestGet;
  const first=await(await handler({request,env})).json();assert.equal(first.status,'live');assert.equal(first.received,3);assert.equal(calls.length,4);
  assert.ok(first.answers.filter(x=>x.week===edition).every(x=>x.model==='new'));assert.equal(first.storageStatus,'ready');
  const second=await(await handler({request,env})).json();assert.equal(second.status,'cached');assert.equal(calls.length,4);
 }finally{globalThis.fetch=original}
});

test('new KV namespace initializes despite previously cached unbound response',async()=>{
 const original=globalThis.fetch,originalCaches=globalThis.caches,edition='2099-01-04',calls=[],kvStore=new Map();
 try{
  globalThis.fetch=async url=>{calls.push(url);if(url.includes('/runs?'))return Response.json({runs:[{status:'completed',week_start:edition,language:'ko',scope:'national'}]});const slug=new URL(url).pathname.split('/')[4];return Response.json({question:{slug},week_start:edition,responses:[{model_id:'test',week_start:edition,status:'ok',response_text:'경복궁 사진',entities:[{name:'경복궁'}]}]})};
  let edge=null;
  globalThis.caches={default:{match:async()=>edge?.clone(),put:async(_k,v)=>{edge=v.clone()}}};
  const old=(await import('../functions/api/data.js?new_namespace_old')).onRequestGet;
  const first=await(await old({request,env:{GENRANK_API_KEY:'test-only',LIGHTMAP_DATA:'old-string'}})).json();
  assert.equal(first.storageStatus,'invalid_binding');assert.equal(calls.length,4);
  const fresh=(await import('../functions/api/data.js?new_namespace_fresh')).onRequestGet;
  const env={GENRANK_API_KEY:'test-only',LIGHTMAP_DATA:{get:async k=>kvStore.get(k)??null,put:async(k,v)=>kvStore.set(k,JSON.parse(v))}};
  const saved=await(await fresh({request,env})).json();
  assert.equal(saved.status,'live');assert.equal(saved.storageStatus,'ready');assert.equal(saved.storageWarning,false);assert.equal(calls.length,8);
  assert.ok(kvStore.get('archive').records.length>=archived.records.length);assert.equal(kvStore.get('latest-response-v5').storageStatus,'ready');
  const cached=await(await fresh({request,env})).json();assert.equal(cached.storageStatus,'ready');assert.equal(cached.status,'cached');assert.equal(calls.length,8);
 }finally{globalThis.fetch=original;if(originalCaches===undefined)delete globalThis.caches;else globalThis.caches=originalCaches;}
});
