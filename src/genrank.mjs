import {QUESTIONS, CATALOG, matchSite, GENRANK_ENTITY_SLUGS, genrankEntityURL, GENRANK_CATEGORY} from './catalog.mjs';
const BASE='https://www.genrank.com/api/v2';
const RETRY_404_MS=7*24*60*60*1000;
const recordKey=(slug,week)=>slug+':'+week;
const WEEK=/^\d{4}-\d{2}-\d{2}$/;
const safeText=x=>typeof x==='string'?x.slice(0,16000):'';
const safeURL=x=>{try{const u=new URL(x);return u.protocol==='https:'||u.protocol==='http:'?u.href:null}catch{return null}};
export async function request(path,key,fetcher=fetch){
 if(typeof key!=='string'||!key.trim())throw Error('NOT_CONFIGURED');
 let res;try{res=await fetcher(BASE+path,{headers:{Authorization:'Bearer '+key,Accept:'application/json'},signal:AbortSignal.timeout(15000)});}catch{throw Error('UPSTREAM_NETWORK')}
 if(!res.ok)throw Error('UPSTREAM_'+res.status);
 // A stale run-status response cannot prove that a new edition is complete.
 if(path.startsWith('/runs?')&&res.headers.get('X-GenRank-Stale'))throw Error('STALE_RUN_STATUS');
 try{return await res.json()}catch{throw Error('INVALID_JSON')}
}
export function completedWeeks(raw){
 const items=Array.isArray(raw)?raw:raw?.runs;
 if(!Array.isArray(items))throw Error('INVALID_RUNS');
 return [...new Set(items.filter(x=>x?.status==='completed'&&(!x.scope||x.scope==='national')&&(!x.language||x.language==='ko')&&WEEK.test(x.week_start)).map(x=>x.week_start))].sort().reverse();
}
export function normalizeRecord(raw,q,expected){
 if(!raw?.question||raw.question.slug!==q.slug||raw.week_start!==expected||!WEEK.test(expected)||!Array.isArray(raw.responses)||!raw.responses.length)throw Error('INVALID_EDITION');
 const seen=new Set(),responses=[];
 for(const r of raw.responses){
  if(r.week_start!==expected||typeof r.model_id!=='string'||seen.has(r.model_id)||!['ok','empty','failed'].includes(r.status))throw Error('INVALID_RESPONSE');
  seen.add(r.model_id);
  if(r.status==='ok'&&(!Array.isArray(r.entities)||!safeText(r.response_text)))throw Error('INCOMPLETE_RESPONSE');
  const names=[...new Set((Array.isArray(r.entities)?r.entities:[]).filter(x=>x?.role===undefined||x.role==='answer').map(x=>safeText(x.name)).filter(Boolean))];
  const entityRefs=(Array.isArray(r.entities)?r.entities:[]).filter(x=>x?.role===undefined||x.role==='answer').filter(x=>genrankEntityURL(x.slug)&&safeText(x.name)).map(x=>({name:safeText(x.name),slug:x.slug}));
  responses.push({model:r.model_id,status:r.status,entityRefs,measuredAt:safeText(r.measured_at),names, text:safeText(r.response_text),citations:(Array.isArray(r.citations)?r.citations:[]).map(x=>safeURL(x.url)).filter(Boolean).slice(0,25)});
 }

 return {slug:q.slug,week:expected,methodology:safeText(raw.methodology_version),fetchedAt:new Date().toISOString(),responses};
}
export const merge=(archive,records)=>{const m=new Map((archive?.records||[]).map(r=>[r.slug+':'+r.week,r]));for(const r of records)m.set(r.slug+':'+r.week,r);return {schema:1,source:'genrank_api_v2',updatedAt:new Date().toISOString(),measurementWeeks:archive?.measurementWeeks||[],unavailable:(archive?.unavailable||[]).filter(x=>!m.has(recordKey(x.slug,x.week))),records:[...m.values()].sort((a,b)=>a.week.localeCompare(b.week)||a.slug.localeCompare(b.slug))}};
export async function readWeeks(key,fetcher=fetch){return completedWeeks(await request('/runs?language=ko&scope=national&weeks=26',key,fetcher))}
export async function readRecord(q,week,key,fetcher=fetch){return normalizeRecord(await request('/questions/'+encodeURIComponent(q.slug)+'/results?language=ko&week='+week,key,fetcher),q,week)}
export async function sync(archive,key,{limit=3,refreshLatest=true,latestOnly=false,fetcher=fetch}={}){
 const weeks=await readWeeks(key,fetcher);if(!weeks.length)throw Error('NO_COMPLETED_WEEKS');
 const present=new Set((archive.records||[]).map(r=>r.slug+':'+r.week));
 const unavailable=new Map((archive.unavailable||[]).map(x=>[recordKey(x.slug,x.week),x]));
 const tasks=(latestOnly?weeks.slice(0,1):weeks).flatMap(week=>QUESTIONS.map(q=>({week,q}))).filter(x=>!present.has(recordKey(x.q.slug,x.week))||refreshLatest&&x.week===weeks[0]).filter(x=>{const missed=unavailable.get(recordKey(x.q.slug,x.week));return x.week===weeks[0]||!missed||Date.now()-Date.parse(missed.checkedAt)>=RETRY_404_MS});
 const records=[],errors=[];
 for(const t of tasks.slice(0,limit)){const k=recordKey(t.q.slug,t.week);try{records.push(await readRecord(t.q,t.week,key,fetcher));unavailable.delete(k)}catch(e){errors.push({slug:t.q.slug,week:t.week,code:e.message});if(e.message==='UPSTREAM_404'&&t.week!==weeks[0])unavailable.set(k,{slug:t.q.slug,week:t.week,code:e.message,checkedAt:new Date().toISOString()});if(/UPSTREAM_(401|403|429)/.test(e.message))break;}}
 const updated={...merge({...archive,unavailable:[...unavailable.values()]},records),measurementWeeks:[...new Set([...(archive.measurementWeeks||[]),...weeks])].sort()};
 return {archive:updated,weeks,errors,received:records.length,expected:weeks.length*QUESTIONS.length,covered:updated.records.filter(r=>weeks.includes(r.week)).length};
}
export function summary(archive){
 const records=archive.source==='genrank_api_v2'&&Array.isArray(archive.records)?archive.records:[];
 const latest=records.map(r=>r.week).sort().at(-1)||null;
 const sites=CATALOG.map(s=>{
  const evidence=[],weekly=[],claims=[];
  for(const r of records){
   const q=QUESTIONS.find(q=>q.slug===r.slug);if(!q)continue;
   const ok=r.responses.filter(x=>x.status==='ok'),hit=ok.filter(x=>x.names.some(n=>matchSite(n)===s.id));
   const urlSlug=hit.flatMap(x=>x.entityRefs||[]).find(x=>matchSite(x.name)===s.id)?.slug||GENRANK_ENTITY_SLUGS[s.id],entityUrl=hit.length?genrankEntityURL(urlSlug):null;
   if(hit.length&&r.week===latest)evidence.push({entityUrl,categoryUrl:GENRANK_CATEGORY,id:s.id,slug:r.slug,title:q.title,url:q.url,week:r.week,mentions:hit.length,trials:ok.length,kind:'api_individual_week'});
   weekly.push({entityUrl,categoryUrl:GENRANK_CATEGORY,week:r.week,slug:r.slug,title:q.title,url:q.url,methodology:r.methodology,mentions:hit.length,trials:ok.length});
   for(const h of hit){
    // Only associate a phrase with the entity when aliases and light/time vocabulary occur in the same short passage.
    const passages=h.text.split(/[\n。!?]+/u).map(x=>x.trim()).filter(Boolean);
    const a=passages.find(x=>x.length<=280&&s.aliases.some(n=>x.toLowerCase().includes(n.toLowerCase()))&&/노을|일출|일몰|야경|사진|빛|전망|해 질|해질|석양|조명|sunset|sunrise|night view/i.test(x));
    if(a)claims.push({week:r.week,slug:r.slug,url:q.url,model:h.model,quote:a.slice(0,180),citations:h.citations.slice(0,3)});
   }
  }
  return {id:s.id,evidence,weekly,claims:claims.sort((a,b)=>b.week.localeCompare(a.week))};
 });
 const answers=records.flatMap(r=>r.responses.filter(x=>x.status==='ok').map(x=>({week:r.week,slug:r.slug,model:x.model,methodology:r.methodology,names:x.names,ids:[...new Set(x.names.map(matchSite).filter(Boolean))]})));
 const editions=[...new Set(records.map(r=>r.week))].sort().reverse().map(week=>({week,questions:QUESTIONS.map(q=>{const r=records.find(r=>r.week===week&&r.slug===q.slug);return {slug:q.slug,collected:!!r,ok:r?.responses.filter(x=>x.status==='ok').length??null,empty:r?.responses.filter(x=>x.status==='empty').length??null,failed:r?.responses.filter(x=>x.status==='failed').length??null}})}));
 return {source:'genrank_api_v2',latest,answers,editions,unavailable:archive.unavailable||[],measurementWeeks:[...new Set([...(archive.measurementWeeks||[]),...records.map(r=>r.week)])].sort(),latestFetchedAt:records.filter(r=>r.week===latest).map(r=>r.fetchedAt).sort().at(-1),historyWeeks:new Set(records.map(r=>r.week)).size,records:records.length,sites};
}
