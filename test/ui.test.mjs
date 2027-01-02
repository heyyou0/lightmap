import test from 'node:test';import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';import {execFileSync} from 'node:child_process';import {runInNewContext} from 'node:vm';
import {summary,merge,normalizeRecord} from '../src/genrank.mjs';import {QUESTIONS,CATALOG,VERSION} from '../src/catalog.mjs';
// Executes the actual bundled JS with an instrumented DOM and canvas stub. This is
// a behavioral integration smoke test, not a headless browser or layout screenshot.
execFileSync(process.execPath,['scripts/build.mjs'],{stdio:'ignore',env:{...process.env,LIGHTMAP_URL:'https://lightmap.pages.dev'}});
const html=readFileSync('dist/index.html','utf8'),script=html.match(/<script>([\s\S]*)<\/script>/)[1],week='2026-12-27';
const archive={schema:1,source:'genrank_api_v2',records:[]};
const reference={version:VERSION,status:'not_configured',...summary(archive)};
const ctx2d=new Proxy({}, {get:()=>()=>{},set:()=>true});
class FixedDate extends Date{constructor(...args){super(...(args.length?args:['2026-12-31T03:00:00Z']))}}
async function setup(response=reference,page=html,search="",forecastMock=null){
 const registry=new Map(),listeners=new Map(),storage=new Map(),errors=[];
 class Element{
  constructor(id='',attrs=''){this.id=id;this.attrs=attrs;this.value=attrs.match(/value="([^"]*)"/)?.[1]||'';this.disabled=/\bdisabled\b/.test(attrs);this.checked=/\bchecked\b/.test(attrs);this.textContent='';this.className='';this.style={};this.handlers={};this.children=[];this._html='';}
  set innerHTML(value){this._html=value;for(const id of this.children)registry.delete(id);this.children=[];for(const m of value.matchAll(/<[^>]+\bid="([^"]+)"[^>]*>/g)){registry.set(m[1],new Element(m[1],m[0]));this.children.push(m[1]);}}
  get innerHTML(){return this._html}
  addEventListener(type,fn){this.handlers[type]=fn} dispatchEvent(e){this.handlers[e.type]?.(e)} scrollIntoView(){} getContext(){return ctx2d} click(){this.onclick?.()}
 }
 for(const m of page.split('<script>')[0].matchAll(/<[^>]+\bid="([^"]+)"[^>]*>/g))registry.set(m[1],new Element(m[1],m[0]));
 const document={getElementById:id=>registry.get(id)||null,addEventListener:(event,fn)=>listeners.set(event,fn),createElement:()=>new Element()};
 const state={document,Date:FixedDate,Intl,URL,URLSearchParams,Blob,Event,AbortSignal,console,devicePixelRatio:1,location:{protocol:'https:',search,origin:'https://lightmap-6t4.pages.dev'},history:{replaceState(){}},localStorage:{getItem:k=>storage.get(k)||null,setItem:(k,v)=>storage.set(k,v)},setTimeout,clearTimeout,fetch:async u=>{if(String(u)==='/api/data')return typeof response==='function'?await response(u):Response.json(response);if(forecastMock&&String(u).startsWith('https://api.open-meteo.com/'))return Response.json(forecastMock(new URL(u)));return new Response(null,{status:503})}};
 const element=id=>{const e=registry.get(id);assert.ok(e,'Missing element: '+id);return e};
 const clickData=dataset=>listeners.get('click')({target:{closest:()=>({dataset})},preventDefault(){}}),submit=()=>element('searchForm').handlers.submit({preventDefault(){}});
 runInNewContext(page.match(/<script>([\s\S]*)<\/script>/)[1],state,{timeout:5000});
 await new Promise(r=>setImmediate(r));
 return {element,clickData,submit,storage,errors};
}
// Synthetic API-shaped payloads only in test code, never shipped in archive.
const measured=(names,w=week,qi=0)=>normalizeRecord({question:{slug:QUESTIONS[qi].slug},week_start:w,responses:names.map((name,i)=>({model_id:'test'+i,week_start:w,status:'ok',response_text:name+' 사진',entities:[{name,role:'answer'}],citations:[]}))},QUESTIONS[qi],w);
const payload=(records)=>({version:VERSION,status:'live',...summary(merge(archive,records))});
test('UI no key: no recommendation, fabricated count or schedule',async()=>{
 const {element:e}=await setup();
 assert.match(e('status').textContent,/미설정/);assert.match(e('resultSub').textContent,/실제 API 응답/);
 assert.doesNotMatch(e('results').innerHTML,/card-result/);assert.doesNotMatch(e('optimization').innerHTML,/data-apply-start/);
});
test('UI actual-schema fixture, apply shift, save auto route, filter question and regions, validate invalid input',async()=>{
 const {element:e,clickData,submit,storage}=await setup(payload([measured(['동대문디자인플라자','경복궁','남산서울타워','반포대교','성산일출봉'])]));
 e('shadowToggle').checked=false;e('shadowToggle').handlers.change();
 assert.match(e('status').textContent,/직접 수집 완료/);assert.match(e('resultSub').textContent,/1곳 \/ 관측 후보 4곳/);
 assert.match(e('optimization').innerHTML,/11:54–14:24/);assert.match(e('optimization').innerHTML,/\+2/);
 clickData({applyStart:'714',applyEnd:'864'});assert.equal(e('start').value,'11:54');assert.equal(e('end').value,'14:24');assert.match(e('resultSub').textContent,/3곳/);
 e('autoPlan').onclick();assert.match(e('autoSuggestion').innerHTML,/방문 순서/);e('saveAuto').onclick();assert.ok(JSON.parse(storage.get('lightmap-shots-v1')).length>0);e('makePlan').onclick();assert.match(e('schedule').innerHTML,/달력 파일 저장/);
 e('city').value='제주';e('city').handlers.change();assert.match(e('results').innerHTML,/성산일출봉/);assert.doesNotMatch(e('results').innerHTML,/남산서울타워/);
 e('question').value=QUESTIONS[1].slug;e('question').handlers.change();assert.match(e('optimization').innerHTML,/관측된 촬영 지점이 없습니다/);
 e('end').value='01:00';submit();assert.match(e('fieldError').textContent,/확인/);
});
test('UI API response renders actual answer count, weekly no-mention and map action',async()=>{
 const raw={question:{slug:QUESTIONS[0].slug},week_start:week,methodology_version:'v7.3',responses:[{model_id:'m1',week_start:week,status:'ok',response_text:'경복궁에서 사진',entities:[{name:'경복궁',role:'answer'}],citations:[]},{model_id:'m2',week_start:week,status:'ok',response_text:'남산서울타워 전망',entities:[{name:'남산서울타워'}],citations:[]}]};
 const r=normalizeRecord(raw,QUESTIONS[0],week),data=summary({...merge(archive,[r]),measurementWeeks:['2026-12-20',week]});
 const {element:e,clickData}=await setup({version:VERSION,status:'live',...data});
 assert.match(e('status').textContent,/직접 수집 완료/);assert.match(e('finding').innerHTML,/실제 AI 답변 2건 중/);
 assert.match(e('guide').innerHTML,/측정 주별 실제 언급 기록/);assert.match(e('guide').innerHTML,/미수집/);
 e('loadMap').onclick();assert.match(e('mapPanel').innerHTML,/openstreetmap.org\/export\/embed/);
 clickData({select:'banpo'});assert.match(e('guide').innerHTML,/0\/2건/);assert.doesNotMatch(e('guide').innerHTML,/id="saveShot"/);
});
test('question deep link has its preset question and independent site route loads correct city',async()=>{
 const {element:e}=await setup(reference,readFileSync('dist/questions/'+QUESTIONS[1].slug+'/index.html','utf8'));assert.equal(e('question').value,QUESTIONS[1].slug);
 const p=await setup(reference,readFileSync('dist/places/seongsan/index.html','utf8'));assert.equal(p.element('city').value,'제주');assert.match(p.element('guide').innerHTML,/성산일출봉/);
});

test('new API responses and historical selection change displayed recommendations',async()=>{
 const latest=measured(['남산서울타워','좌표 미확인 장소']),old=measured(['경복궁'],'2026-12-20');
 const {element:e}=await setup(payload([latest,old]));
 assert.match(e('results').innerHTML,/남산서울타워/);assert.doesNotMatch(e('results').innerHTML,/광화문/);
 assert.match(e('apiEvidence').innerHTML,/좌표 미확인 장소/);
 e('measurementWeek').value='2026-12-20';e('measurementWeek').handlers.change();
 assert.match(e('results').innerHTML,/광화문/);assert.doesNotMatch(e('results').innerHTML,/남산서울타워/);
 assert.match(e('resultSub').textContent,/2026-12-20/);
});

test('all photo files are bundled with origin-relative paths and real public metadata',()=>{
 const pages=['dist/index.html',...CATALOG.map(s=>'dist/places/'+s.id+'/index.html'),...QUESTIONS.map(q=>'dist/questions/'+q.slug+'/index.html')];
 for(const path of pages){
  const page=readFileSync(path,'utf8');
  assert.doesNotMatch(page,/https:\/\/lightmap\.pages\.dev/);
  assert.match(page,/property="og:image" content="https:\/\/lightmap-6t4\.pages\.dev\/assets\/[^"]+\.jpg"/);
  assert.match(page,/rel="canonical" href="https:\/\/lightmap-6t4\.pages\.dev\//);
  for(const s of CATALOG)assert.ok(page.includes('/assets/'+s.id+'.jpg'));
  for(const m of page.split('<script>')[0].matchAll(/<img[^>]+src="([^"]+)"/g))assert.match(m[1],/^\/assets\/[a-z]+\.jpg$/);
 }
 for(const s of CATALOG){const b=readFileSync('dist/assets/'+s.id+'.jpg');assert.equal(b[0],255);assert.equal(b[1],216)}
 assert.match(readFileSync('dist/sitemap.xml','utf8'),/https:\/\/lightmap-6t4\.pages\.dev/);
 assert.match(readFileSync('preview.html','utf8'),/src="data:image\/jpeg;base64,/);
});
test('unavailable historical question is not a zero or a rendering failure',async()=>{
 const r=measured(['경복궁'],'2026-12-20');
 const a=merge(archive,[r]);a.unavailable=[{week:'2026-12-20',slug:QUESTIONS[1].slug}];a.measurementWeeks=['2026-12-20'];
 const {element:e}=await setup({version:VERSION,status:'cached',...summary(a)});
 assert.match(e('apiEvidence').innerHTML,/API 미제공/);
});
test('map-first layout has correct menu order and selected point opens real roadview links',async()=>{
 const {element:e,clickData}=await setup(payload([measured(['롯데월드타워','북촌 한옥마을','경복궁'])]));
 assert.ok(html.indexOf('id="planSection"')<html.indexOf('id="resultSection"')&&html.indexOf('id="dataSection"')<html.indexOf('id="savedSection"'));
 assert.match(e('results').innerHTML,/data-map-select="lotte"/);
 clickData({mapSelect:'lotte'});assert.match(e('mapPreview').innerHTML,/롯데월드타워/);assert.match(e('mapPreview').innerHTML,/map_action=pano/);assert.match(e('mapPreview').innerHTML,/link\/roadview/);assert.match(e('guide').innerHTML,/공개 사진의 방향 근거/);assert.match(e('guide').innerHTML,/lightPreview/);
});

test('new decision panel uses actual answer evidence, route, weekly filtering and recent plan',async()=>{
 const r=measured(['동대문디자인플라자','경복궁','남산서울타워','반포대교','롯데월드타워']),old=measured(['경복궁'],'2026-12-20');
 const {element:e,clickData,storage}=await setup(payload([r,old]));
 assert.match(e('routeInsight').innerHTML,/실제 답변 사례/);assert.match(e('routeInsight').innerHTML,/같은 체류 시간/);
 assert.match(e('routeInsight').innerHTML,/전체 경로 지도/);assert.match(e('weeklyOpportunity').innerHTML,/과거 AI 답변/);
 e('saveBestRoute').onclick();assert.ok(JSON.parse(storage.get('lightmap-shots-v1')).length>0);assert.match(e('schedule').innerHTML,/달력 파일 저장/);
 clickData({week:'2026-12-20'});assert.equal(e('measurementWeek').value,'2026-12-20');assert.match(e('resultSub').textContent,/2026-12-20/);
 clickData({preset:'sunset'});assert.equal(e('date').value,'2027-01-01');assert.match(e('resultTitle').textContent,/노을/);assert.ok(storage.get('lightmap-recent-plan-v1'));
 e('restorePlan').onclick();assert.match(e('resultTitle').textContent,/노을/);
});

test('road mode margin, measured shadow comparison and newly linked city work in bundled UI',async()=>{
 const {element:e,clickData}=await setup(payload([measured(['광화문','남산서울타워','롯데월드타워','도담삼봉'])]));
 assert.match(e('routeInsight').innerHTML,/추가 여유/);assert.match(e('routeInsight').innerHTML,/OSRM\/FOSSGIS/);
 e('routeTransport').value='foot';e('routeTransport').onchange();assert.match(e('routeInsight').innerHTML,/도보 도로망 시간/);
 e('routeBuffer').value='0';e('routeBuffer').handlers.change();assert.match(e('routeInsight').innerHTML,/추가 여유 0분/);
 e('city').value='단양';e('city').handlers.change();clickData({mode:'silhouette'});
 assert.match(e('results').innerHTML,/도담삼봉/);assert.match(e('shadowEvidence').innerHTML,/지형·건물 차폐 근사/);
 e('shadowToggle').checked=false;e('shadowToggle').handlers.change();assert.match(e('shadowEvidence').innerHTML,/차폐 반영 꺼짐/);
});

test('goal journey uses real measured candidates, supports goal selection and saves each shot mode',async()=>{
 const real=summary(JSON.parse(readFileSync('data/archive.json','utf8'))),{element:e,clickData,submit,storage}=await setup({version:VERSION,status:'cached',...real});
 e('date').value='2027-01-01';e('start').value='13:00';e('end').value='17:30';clickData({goal:'blue'});submit();
 assert.match(e('journeyResult').innerHTML,/13:27–17:57/);assert.match(e('journeyResult').innerHTML,/4가지 빛/);assert.match(e('journeyEvidence').innerHTML,/161건|161<|\/161건/);assert.match(e('journeyFinding').innerHTML,/0\/11개 실제 AI 답변/);
 e('applyJourney').onclick();assert.equal(e('start').value,'13:27');assert.equal(e('end').value,'17:57');
 e('saveJourney').onclick();const shots=JSON.parse(storage.get('lightmap-shots-v1'));assert.equal(shots.length,4);assert.equal(new Set(shots.map(x=>x.mode)).size,4);
 assert.match(e('journeyShareURL').value,/goals=front%2Cside%2Csilhouette%2Cblue/);
 e('journeyOrigin').value='gwanghwamun';e('journeyOrigin').handlers.change();assert.match(e('journeyResult').innerHTML,/출발 및 도착/);
 e('journeyVisit').value='60';e('journeyVisit').handlers.change();assert.match(e('journeyResult').innerHTML,/목표당 60분/);
});
test('new region and category static pages have unique canonical and localized actual content',async()=>{
 const page=readFileSync('dist/regions/busan/index.html','utf8');assert.match(page,/<title>부산 촬영 여정/);assert.match(page,/rel="canonical" href="https:\/\/lightmap-6t4.pages.dev\/regions\/busan\//);assert.match(page,/부산 촬영 지점/);assert.match(page,/GenRank 관광 명소 분류/);
 const {element:e}=await setup(reference,page);assert.equal(e('city').value,'부산');
 const category=readFileSync('dist/categories/tourist-attractions/index.html','utf8');assert.match(category,/<title>관광 명소 촬영 일정 분석/);assert.match(category,/https:\/\/www.genrank.com\/ko-kr\/c\/places-travel-attractions/);
 const sitemap=readFileSync('dist/sitemap.xml','utf8');assert.equal((sitemap.match(/<loc>/g)||[]).length,45);
});

test('shared conditions load on fresh navigation including shift constraint',async()=>{
 const real=summary(JSON.parse(readFileSync('data/archive.json','utf8'))),search='?city='+encodeURIComponent('서울')+'&date=2027-01-01&start=13%3A00&end=17%3A30&goals=front%2Cside%2Csilhouette%2Cblue&week=2026-12-27&transport=car&margin=10&shift=30&visit=15';
 const {element:e}=await setup({version:VERSION,status:'cached',...real},html,search);
 assert.equal(e('start').value,'13:00');assert.equal(e('end').value,'17:30');assert.equal(e('journeyShift').value,'30');
 assert.match(e('journeyResult').innerHTML,/13:27–17:57/);assert.match(e('journeyResult').innerHTML,/여행 시간표/);assert.match(e('journeyEvidence').innerHTML,/동일 후보 · 시간 최적화/);
 e('journeyShift').value='0';e('journeyShift').handlers.change();assert.match(e('journeyResult').innerHTML,/허용 범위를 넘기면 4개/);
 e('journeyShift').value='30';e('journeyShift').handlers.change();e('saveJourney').onclick();
 assert.match(e('returnPlan').innerHTML,/예보 확인 · 대체 여정/);assert.match(e('journeyShareURL').value,/shift=30/);
 assert.match(e('benchmarkResults').innerHTML,/30분 이내/);
});

test('saved journey rechecks forecast and computes weather-screened alternative without changing storage',async()=>{
 const real=summary(JSON.parse(readFileSync('data/archive.json','utf8'))),search='?city='+encodeURIComponent('서울')+'&date=2027-01-01&start=13%3A00&end=17%3A30&goals=front%2Cside%2Csilhouette%2Cblue&week=2026-12-27&shift=30';
 const forecast=u=>u.searchParams.get('latitude').split(',').map(()=>({hourly:{time:Array.from({length:24},(_,h)=>'2027-01-01T'+String(h).padStart(2,'0')+':00'),cloud_cover:Array(24).fill(20),precipitation:Array(24).fill(0)}}));
 const {element:e,storage}=await setup({version:VERSION,status:'cached',...real},html,search,forecast);
 e('saveJourney').onclick();const old=storage.get('lightmap-saved-journey-v1');await e('weatherSaved').onclick();
 assert.match(e('savedWeather').innerHTML,/기존 여정 4\/4개/);assert.match(e('savedWeather').innerHTML,/대체 여정 · 4\/4 목표/);assert.equal(storage.get('lightmap-saved-journey-v1'),old);
});

test('actual case provides a concrete named answer, path and early missing-goal reason next to result',async()=>{
 const real=summary(JSON.parse(readFileSync('data/archive.json','utf8'))),search='?city='+encodeURIComponent('서울')+'&date=2027-01-01&start=13%3A00&end=17%3A30&goals=front%2Cside%2Csilhouette%2Cblue&week=2026-12-27&shift=30';
 const {element:e}=await setup({version:VERSION,status:'cached',...real},html,search);
 assert.match(e('journeyFinding').innerHTML,/현재 종료 17:30까지 단독 촬영도 불가/);
 assert.match(e('journeyFinding').innerHTML,/변경 후 동대문디자인플라자 17:42–17:57/);
 assert.match(e('journeyEvidence').innerHTML,/실제 답변 한 건에서 시작한 비교/);
 assert.match(e('journeyEvidence').innerHTML,/출처: GenRank.com 질문/);assert.match(e('journeyEvidence').innerHTML,/후보 결합 효과 \+1개 · 시간 조정 효과 \+1개/);
 assert.match(e('planSummary').textContent,/서울 · 2027-01-01 · 13:00–17:30 · 4가지 빛/);
});
test('HTTP failure and malformed data preserve measured archive, provide retry, then recover with valid response',async()=>{
 const real=summary(JSON.parse(readFileSync('data/archive.json','utf8')));let attempts=0;
 const {element:e}=await setup(()=>++attempts===1?new Response(null,{status:503}):attempts===2?Response.json({version:VERSION,source:'genrank_api_v2',sites:[]}):Response.json({version:VERSION,status:'cached',...real}));
 assert.match(e('heroApiState').textContent,/서버 응답을 확인하지 못했습니다/);assert.match(e('heroApiDetail').textContent,/마지막 확인 자료로 계산/);assert.match(e('journeyResult').innerHTML,/촬영 순서/);assert.equal(e('retryApi').hidden,false);
 await e('retryApi').onclick();assert.match(e('heroApiState').textContent,/서버 응답을 확인하지 못했습니다/);
 await e('retryApi').onclick();assert.match(e('heroApiState').textContent,/완료 주 보존 응답/);assert.equal(e('retryApi').hidden,true);
});
test('genuine empty successful response removes stale recommendations and shows a clear empty state',async()=>{
 const {element:e}=await setup({version:VERSION,status:'live',...summary(archive)});
 assert.match(e('heroApiDetail').textContent,/정상 AI 답변이 없어/);assert.match(e('journeyResult').innerHTML,/현재 조건의 촬영 후보가 없습니다/);assert.doesNotMatch(e('results').innerHTML,/card-result/);
 assert.doesNotMatch(e('journeyResult').innerHTML,/saveJourney/);
});

test('fixed trip sample preserves two reservations, actual model evidence, minimal added time and share/save',async()=>{
 const data=summary(JSON.parse(readFileSync('data/archive.json','utf8'))),{element:e,clickData,storage}=await setup({version:VERSION,status:'live',...data});
 clickData({preset:'trip'});
 assert.equal(e('tripMode').checked,true);
 assert.equal(e('tripPlace1').value,'gwanghwamun');assert.equal(e('tripPlace2').value,'ddp');
 assert.match(e('journeyResult').innerHTML,/27분/);assert.match(e('journeyResult').innerHTML,/고정 일정 2\/2개 유지/);
 assert.match(e('journeyResult').innerHTML,/모든 촬영 목표 달성 가능/);assert.match(e('journeyEvidence').innerHTML,/개별 답변 최선/);
 assert.match(e('journeyResult').innerHTML,/야경 예쁜 명소/);assert.match(e('journeyResult').innerHTML,/3 → 2개 목표/);
 e('saveTrip').onclick();const saved=JSON.parse(storage.get('lightmap-fixed-trip-v1'));assert.equal(saved.events.filter(x=>x.kind==='fixed').length,2);assert.equal(saved.count,4);
 assert.match(e('tripShareURL').value,/trip=1/);assert.match(e('tripShareURL').value,/anchors=/);
 e('applyTrip').onclick();assert.equal(e('start').value,'13:00');assert.equal(e('end').value,'17:57');assert.equal(e('tripAfter').value,'0');
});
test('fixed travel plan validates overlap and never leaks old route recommendations',async()=>{
 const data=summary(JSON.parse(readFileSync('data/archive.json','utf8'))),{element:e,clickData,submit}=await setup({version:VERSION,status:'live',...data});
 clickData({preset:'trip'});
 e('tripStart2').value='14:15';e('tripEnd2').value='14:45';submit();
 assert.match(e('journeyResult').innerHTML,/고정 일정이 겹칩니다/);assert.doesNotMatch(e('journeyResult').innerHTML,/id="saveTrip"/);assert.equal(e('routeInsight').hidden,true);
});

test('quick start sets actual input conditions and invalid timing keeps the last result',async()=>{
 const real=summary(JSON.parse(readFileSync('data/archive.json','utf8'))),{element:e}=await setup({version:VERSION,status:'cached',...real});
 e('quickCity').value='서울';e('quickDate').value='2027-01-01';e('quickFrom').value='13:00';e('quickTo').value='17:30';
 e('quickStartForm').handlers.submit({preventDefault(){}});
 assert.equal(e('city').value,'서울');assert.equal(e('start').value,'13:00');assert.equal(e('end').value,'17:30');assert.equal(e('tripMode').checked,false);
 assert.match(e('planSummary').textContent,/4가지 빛/);assert.match(e('journeyResult').innerHTML,/13:27–17:57/);
 assert.match(e('journeySourceBar').innerHTML,/국내 관광 명소 추천해 줘/);assert.match(e('journeySourceBar').innerHTML,/2026-12-27/);
 const before=e('journeyResult').innerHTML;
 e('quickTo').value='12:00';e('quickStartForm').handlers.submit({preventDefault(){}});
 assert.match(e('quickError').textContent,/확인/);assert.equal(e('journeyResult').innerHTML,before);
});

test('static directory, evidence case and all 45 independent page metadata are crawlable',()=>{
 const pages=JSON.parse(readFileSync('dist/pages.json','utf8'));
 assert.equal(pages.length,45);
 const directory=readFileSync('dist/explore/index.html','utf8');
 for(const s of CATALOG)assert.ok(directory.includes('/places/'+s.id+'/'));
 for(const q of QUESTIONS)assert.ok(directory.includes('/questions/'+q.slug+'/'));
 const fixed=readFileSync('dist/examples/fixed-trip/index.html','utf8');
 for(const s of ['2/4','3/4','4/4','+27분','고정 일정 2/2개 유지','2026-12-27'])assert.ok(fixed.includes(s),s);
 assert.doesNotMatch(fixed,/<script>/);
 assert.match(fixed,/https:\/\/www.genrank.com\/ko-kr\/q\//);
 const htmlTitles=new Set(),htmlDescriptions=new Set();
 for(const record of pages){
  const path=record.path;
  const page=readFileSync('dist'+path+'index.html','utf8');
  const title=page.match(/<title>(.*?)<\/title>/)[1];
  const description=page.match(/name="description" content="([^"]+)"/)[1];
  const image=page.match(/property="og:image" content="https:\/\/[^/]+(\/assets\/[^"]+)"/)[1];
  htmlTitles.add(title);htmlDescriptions.add(description);assert.ok(readFileSync('dist'+image).length>1000);
  assert.match(page,/rel="canonical"/);
 }
 assert.equal(htmlTitles.size,pages.length);assert.equal(htmlDescriptions.size,pages.length);
});
