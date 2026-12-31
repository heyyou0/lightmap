import test from 'node:test';import assert from 'node:assert/strict';import {QUESTIONS,matchSite} from '../src/catalog.mjs';import {completedWeeks,normalizeRecord,summary,sync,merge} from '../src/genrank.mjs';
const week='2026-12-27',q=QUESTIONS[0],initial={schema:1,source:'genrank_api_v2',records:[]};
const mk=(slug,w=week)=>({question:{slug},week_start:w,methodology_version:'v7.3',responses:[{model_id:'m1',week_start:w,status:'ok',response_text:'경복궁은 사진 찍기 좋습니다.',entities:[{name:'경복궁',role:'answer'},{name:'경복궁',role:'answer'}],citations:[{url:'https://example.org/'}]},{model_id:'m2',week_start:w,status:'ok',response_text:'첨성대에서 사진을 찍어요.',entities:[{name:'첨성대',role:'answer'}],citations:[]},{model_id:'m3',week_start:w,status:'failed',entities:[],response_text:''}]});
test('alias only exact normalized entity, no substring matching',()=>{assert.equal(matchSite('경복궁'),'gwanghwamun');assert.equal(matchSite('경복궁 사진관'),null);assert.equal(matchSite('N 서울타워'),'nseoul')});
test('archive only stable completed national weeks',()=>assert.deepEqual(completedWeeks({runs:[{week_start:week,status:'completed',scope:'national',language:'ko'},{week_start:'2026-12-20',status:'completed',scope:'regional'},{week_start:'2027-01-03',status:'running'}]}),[week]));
test('normalization rejects dated mismatch and duplicates',()=>{assert.throws(()=>normalizeRecord(mk(q.slug),q,'2026-12-20'));let bad=mk(q.slug);bad.responses.push(bad.responses[0]);assert.throws(()=>normalizeRecord(bad,q,week));const r=normalizeRecord(mk(q.slug),q,week);assert.deepEqual(r.responses[0].names,['경복궁'])});
test('summary derives real response counts, excludes failed and never substitutes fabricated records',()=>{const p=summary(initial);assert.equal(p.source,'genrank_api_v2');assert.equal(p.latest,null);assert.deepEqual(p.answers,[]);assert.ok(p.sites.every(s=>!s.evidence.length));const r=normalizeRecord(mk(q.slug),q,week),out=summary(merge(initial,[r]));assert.equal(out.source,'genrank_api_v2');let a=out.sites.find(s=>s.id==='gwanghwamun');assert.equal(a.evidence[0].mentions,1);assert.equal(a.evidence[0].trials,2);assert.equal(a.claims.length,1);assert.equal(out.answers.length,2);assert.deepEqual(out.answers[0].ids,['gwanghwamun']);assert.equal(out.sites.find(s=>s.id==='nseoul').evidence.length,0)});
test('sync directly loads dated responses using server header, accumulates history',async()=>{const calls=[];const fetcher=async(url,o)=>{calls.push(url);assert.equal(o.headers.Authorization,'Bearer test-only');if(url.includes('/runs?'))return Response.json({runs:[{status:'completed',week_start:week,scope:'national'},{status:'completed',week_start:'2026-12-20',scope:'national'}]});const u=new URL(url),slug=u.pathname.split('/')[4],w=u.searchParams.get('week');return Response.json(mk(slug,w))};const first=await sync(initial,'test-only',{limit:3,fetcher});assert.equal(first.received,3);assert.equal(first.expected,6);const second=await sync(first.archive,'test-only',{limit:3,refreshLatest:false,fetcher});assert.equal(second.covered,6);assert.equal(summary(second.archive).historyWeeks,2);assert.equal(calls.length,8)});
test('API error does not fabricate or overwrite stored response',async()=>{let stored=merge(initial,[normalizeRecord(mk(q.slug),q,week)]);let res=await sync(stored,'test-only',{fetcher:async url=>url.includes('/runs?')?Response.json({runs:[{status:'completed',week_start:week}]}):new Response(null,{status:429})});assert.equal(res.received,0);assert.equal(res.archive.records.length,1);assert.equal(res.errors[0].code,'UPSTREAM_429')});
test('latest-only check does not re-fetch completed final records',async()=>{
 const stored=merge(initial,QUESTIONS.map(q=>normalizeRecord(mk(q.slug),q,week)));const called=[];
 const fetcher=async url=>{called.push(url);return Response.json({runs:[{status:'completed',week_start:week},{status:'completed',week_start:'2026-12-20'}]})};
 const res=await sync(stored,'test-only',{latestOnly:true,refreshLatest:false,fetcher});
 assert.equal(res.received,0);assert.equal(called.length,1);assert.equal(res.archive.records.length,3);assert.deepEqual(res.archive.measurementWeeks,['2026-12-20',week]);
});
test('stale runs are not presented as latest confirmed editions',async()=>{
 await assert.rejects(sync(initial,'test-only',{fetcher:async()=>Response.json({runs:[{status:'completed',week_start:week}]},{headers:{'X-GenRank-Stale':'2026-12-26T00:00:00Z'}})}),/STALE_RUN_STATUS/);
});

test('measured empty responses are differentiated from missing measurements',()=>{const raw=mk(q.slug);raw.responses=raw.responses.map(x=>({...x,status:'empty',entities:[],response_text:''}));const out=summary(merge(initial,[normalizeRecord(raw,q,week)]));assert.equal(out.editions[0].questions[0].empty,3);assert.equal(out.editions[0].questions[0].ok,0);assert.equal(out.answers.length,0);assert.equal(out.sites[0].weekly[0].trials,0);assert.equal(out.editions[0].questions[1].collected,false)});

test('old 404 is not a measured zero and is retried only after a cooldown',async()=>{
 const old='2026-10-18',stored=merge(initial,QUESTIONS.map(q=>normalizeRecord(mk(q.slug),q,week)));const calls=[];
 const fetcher=async url=>{calls.push(url);return url.includes('/runs?')?Response.json({runs:[{status:'completed',week_start:week},{status:'completed',week_start:old}]}):new Response(null,{status:404})};
 const first=await sync(stored,'test-only',{limit:3,refreshLatest:false,fetcher});
 assert.equal(first.received,0);assert.equal(first.archive.records.length,3);assert.equal(first.archive.unavailable.length,3);assert.equal(summary(first.archive).unavailable.length,3);
 const second=await sync(first.archive,'test-only',{limit:3,refreshLatest:false,fetcher});assert.equal(calls.length,5);assert.equal(second.errors.length,0);
 const expired={...first.archive,unavailable:first.archive.unavailable.map(x=>({...x,checkedAt:'2020-01-01T00:00:00Z'}))};
 const recovered=await sync(expired,'test-only',{limit:3,refreshLatest:false,fetcher:async url=>{if(url.includes('/runs?'))return Response.json({runs:[{status:'completed',week_start:week},{status:'completed',week_start:old}]});return Response.json(mk(new URL(url).pathname.split('/')[4],old))}});
 assert.equal(recovered.received,3);assert.equal(recovered.archive.records.length,6);assert.equal(recovered.archive.unavailable.length,0);
});

test('entity slugs retained from authenticated result for verified deep links',()=>{
 const q=QUESTIONS[0],w='2026-12-27',record=normalizeRecord({question:{slug:q.slug},week_start:w,responses:[{model_id:'m',week_start:w,status:'ok',response_text:'도담삼봉',entities:[{name:'도담삼봉',slug:'official-dodam',role:'answer'},{name:'경기전',slug:'https://evil.example',role:'answer'}],citations:[]}]},q,w);
 assert.equal(record.responses[0].entityRefs.length,1);const info=summary({source:'genrank_api_v2',records:[record]});assert.equal(info.sites.find(x=>x.id==='dodam').evidence[0].entityUrl,'https://www.genrank.com/ko-kr/e/official-dodam');assert.equal(info.sites.find(x=>x.id==='gyeonggijeon').evidence[0].entityUrl,null);
});
