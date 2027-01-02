(()=>{
 const $=id=>document.getElementById(id), esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const money=x=>Math.round(x*10)/10, dateParts=Object.fromEntries(new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Seoul',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date()).map(p=>[p.type,p.value])), today=[dateParts.year,dateParts.month,dateParts.day].join('-');
 let anchorCount=1,fixedSaved=null;try{fixedSaved=JSON.parse(localStorage.getItem('lightmap-fixed-trip-v1')||'null')}catch{}
 let data=BOOT.data, status=BOOT.status, region=BOOT.region||'서울', mode='front', question=BOOT.question||'all', selected=BOOT.selected||null, selectedWeek='latest', scoped=null, plans=[], saved=[], weatherSeq=0,refreshing=false,latestPlan=null,activeMinute=null,routeBuffer=10,transport='car',useShadow=true,shiftLimit=30,savedJourney=null,weatherPlanSeq=0,goalModes=['front','side','silhouette'];
 try{saved=JSON.parse(localStorage.getItem('lightmap-shots-v1')||'[]');if(!Array.isArray(saved))saved=[];saved=saved.filter(x=>CATALOG.some(s=>s.id===x.id)&&MODES[x.mode]&&/^\d{4}-\d{2}-\d{2}$/.test(x.date)&&Number.isInteger(x.start)&&Number.isInteger(x.end)&&x.start>=0&&x.end<=1439&&x.end>x.start).slice(0,24)}catch{saved=[]}
 try{latestPlan=JSON.parse(localStorage.getItem('lightmap-recent-plan-v1')||'null');savedJourney=JSON.parse(localStorage.getItem('lightmap-saved-journey-v1')||'null')}catch{}
 const num=t=>{const [h,m]=t.split(':').map(Number);return h*60+m;};
 const hourKST=Number(new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Seoul',hour:'2-digit',hourCycle:'h23'}).format(new Date()));$('date').value=hourKST>=17?dateOffset(1):today;$('city').value=region;$('question').value=question;
 const href=(path)=>location.protocol==='file:'?'#detailSection':'/' + path;
 const site=id=>CATALOG.find(s=>s.id===id), week=()=>selectedWeek==='latest'?data.latest:selectedWeek, evid=id=>scoped?.sites.get(id)||{evidence:[],claims:[],weekly:[]};
 function remember(input){try{latestPlan={...journeyParams(input),region,mode,question,week:selectedWeek,useShadow,transport,routeBuffer,shiftLimit};localStorage.setItem('lightmap-recent-plan-v1',JSON.stringify(latestPlan));$('restorePlan').hidden=false;drawRecentReturn()}catch{}}
 function restoreRecent(x=latestPlan){quickDirty=false;if(!x||![...new Set(CATALOG.map(s=>s.city)),'전체'].includes(x.region)||!MODES[x.mode]||!/^\d{4}-\d{2}-\d{2}$/.test(x.date)||!Number.isInteger(x.start)||!Number.isInteger(x.end)||x.start<0||x.end>1439||x.end-x.start<5)return;
  $('city').value=x.region;$('date').value=x.date;$('start').value=fmt(x.start);$('end').value=fmt(x.end);mode=x.mode;useShadow=x.useShadow!==false;$('shadowToggle').checked=useShadow;transport=x.transport==='foot'?'foot':'car';routeBuffer=marginValue(x.routeBuffer,10);$('buffer').value=String(routeBuffer);$('scheduleTransport').value=transport;$('question').value=QUESTIONS.some(q=>q.slug===x.question)?x.question:'all';$('measurementWeek').value=data.editions?.some(e=>e.week===x.week)?x.week:'latest';restoreJourney(x);makeModes();update({journeyScroll:true,rememberPlan:true});
 }
 function drawRecentReturn(){const x=latestPlan,ok=x&&typeof x.region==='string'&&typeof x.date==='string'&&Number.isInteger(x.start)&&Number.isInteger(x.end);$('recentReturn').hidden=!ok;if(ok)$('recentReturnText').textContent='최근 계획 · '+x.region+' '+x.date+' '+fmt(x.start)+'–'+fmt(x.end);}
 if(latestPlan)$('restorePlan').hidden=false;$('restorePlan').onclick=()=>restoreRecent();$('heroRestore').onclick=()=>restoreRecent();drawRecentReturn();
 $('openPlan').onclick=()=>{$('planDetails').open=true;};
 function dateOffset(days){const d=localDate(today,720+days*1440);return new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Seoul',year:'numeric',month:'2-digit',day:'2-digit'}).format(d)}
 function applyPreset(kind){quickDirty=false;if(kind==='trip'){applyTripExample();return;}setTripMode(false);if(kind==='tomorrow')kind='sunset';$('planDetails').open=false;if(kind==='four'){$('city').value='서울';$('date').value=today;$('start').value='13:00';$('end').value='17:30';$('question').value='all';$('measurementWeek').value='latest';transport='car';routeBuffer=10;useShadow=true;$('shadowToggle').checked=true;shiftLimit=30;$('journeyShift').value='30';goalModes=['front','side','silhouette','blue'];region='서울';fillJourneyLocations();for(const id of ['journeyOrigin','journeyDestination','accessPlace','journeyExclude'])$(id).value='';$('journeyVisit').value='15';makeGoals();makeModes();update({journeyScroll:true,rememberPlan:true});return;}const kst=localDate(today,720),day=new Date(kst.getTime()+9*3600000).getUTCDay(),delta=kind==='weekend'?(6-day+7)%7:kind==='sunset'?1:0;
  $('date').value=dateOffset(delta);$('start').value=kind==='sunset'?'15:00':'14:00';$('end').value=kind==='sunset'?'19:30':'16:30';mode=kind==='sunset'?'silhouette':'front';goalModes=kind==='sunset'?['side','silhouette','blue']:['front','side','silhouette'];makeGoals();makeModes();update({journeyScroll:true,rememberPlan:true});
 }
 function setWeeks(){const options=(data.editions||[]).map(e=>'<option value="'+esc(e.week)+'">'+esc(e.week)+' · '+e.questions.filter(q=>q.collected).length+'/'+QUESTIONS.length+'질문</option>');if(selectedWeek!=='latest'&&!data.editions?.some(e=>e.week===selectedWeek))selectedWeek='latest';$('measurementWeek').innerHTML='<option value="latest">최신 수집 주'+(data.latest?' ('+esc(data.latest)+')':'')+'</option>'+options.join('');$('measurementWeek').value=selectedWeek;}
 function drawEvidence(){
  const edition=(data.editions||[]).find(e=>e.week===week()),rows=scoped.answers,names=[...new Set(rows.flatMap(a=>a.names||[]))],linked=names.filter(n=>matchSite(n)),linkedSites=new Set(linked.map(matchSite));
  $('apiEvidence').innerHTML=edition?'<p class="small">선택 측정 주 '+esc(edition.week)+' · 정상 답변 '+rows.length+'건 (선택 질문 전체 지역)</p><p class="small">추출 장소명 '+names.length+'개 중 '+linked.length+'개 이름이 등록 장소 '+linkedSites.size+'곳에 연결됨 · '+(names.length-linked.length)+'개 이름은 좌표 미연결로 최적화에서 제외</p>'+edition.questions.filter(q=>question==='all'||question===q.slug).map(q=>'<div class="evidence-item"><span><a href="'+esc(QUESTIONS.find(x=>x.slug===q.slug).url)+'" target="_blank" rel="noopener">'+esc(QUESTIONS.find(x=>x.slug===q.slug).title)+'</a></span><b>'+(q.collected?'정상 '+q.ok+' · 빈 응답 '+q.empty+' · 실패 '+q.failed:(data.unavailable||[]).some(x=>x.week===edition.week&&x.slug===q.slug)?'API 미제공':'미수집')+'</b></div>').join('')+'<details><summary>실제 답변별 추출 장소 · 좌표 연결 여부</summary>'+rows.map(a=>'<div class="evidence-item answer-evidence"><span>'+esc(a.model)+' · '+esc(QUESTIONS.find(q=>q.slug===a.slug)?.title)+'<br><small>'+esc((a.names||[]).map(n=>n+(matchSite(n)?' [연결]':' [좌표 미연결]')).join(' · ')||'추출 장소 없음')+'</small></span><a href="'+esc(QUESTIONS.find(q=>q.slug===a.slug)?.url)+'" target="_blank" rel="noopener">원문</a></div>').join('')+'</details>':'<p class="empty">실제 API 응답이 아직 없습니다. 수집이 완료되면 측정 주, 질문별 정상 응답과 추출된 장소를 표시합니다.</p>';
 }

 const spatial=BOOT.spatial||{}, sitePlan=(s,date,m,start,end)=>plan(s,date,m,start,end,{profile:spatial.profiles?.[s.id],useShadow});
 const leg=(a,b,m=transport,margin=routeBuffer)=>travelLeg(site(a),site(b),m,margin,spatial);
 const transferFor=(m=transport,margin=routeBuffer)=>{const cache=new Map();return (a,b)=>{const key=a+'|'+b;if(!cache.has(key))cache.set(key,leg(a,b,m,margin).minutes);return cache.get(key)}};
 const marginValue=(value,otherwise=10)=>value!==''&&Number.isFinite(Number(value))?Math.max(0,Math.min(120,Math.round(Number(value)))):otherwise;
 const routeHint=(a,b,m=transport,margin=routeBuffer)=>{const r=leg(a,b,m,margin);return r.source==='same'?'같은 촬영 지점 · 이동 없음':r.source==='osrm'?'도로망 '+r.km.toFixed(1)+'km · 이동 '+r.base+'분'+(r.access?' + 접근 '+r.access+'분':'')+' + 여유 '+r.margin+'분 = '+r.minutes+'분':r.source==='estimate'?'직선 '+r.km.toFixed(1)+'km · 추정 이동 '+r.base+'분 + 여유 '+r.margin+'분 = '+r.minutes+'분 (경로 미확인)':'연결 불가'};
 const routeRows=(path,m=transport,margin=routeBuffer)=>path.map((x,i)=>'<div class="route-row"><span>'+fmt(x.start)+'–'+fmt(x.end)+'</span><b>'+esc(site(x.id).name)+'<br><small>'+esc(MODES[x.mode]?.label||'')+'</small>'+(i?'<br><small>'+esc(routeHint(path[i-1].id,x.id,m,margin))+'</small>':'')+'</b><a href="'+esc(i&&path[i-1].id!==x.id?directionsURL([site(path[i-1].id),site(x.id)],m):kakao(site(x.id)))+'" target="_blank" rel="noopener">길찾기</a></div>').join('');
 const routeSource=()=>'<p class="small">도로망 시간은 <a href="https://routing.openstreetmap.de/" target="_blank" rel="noopener">OSRM/FOSSGIS</a> · <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">© OpenStreetMap contributors</a> ('+esc(spatial.generatedAt?.slice(0,10)||'미수집')+' 보존 자료). 실시간 교통·주차·입장·대기 미반영; 경로 미확인은 직선거리 기반 추정입니다. <a href="https://www.openstreetmap.org/fixthemap" target="_blank" rel="noopener">지도 오류 제보</a></p>';
 const shadowLabel=p=>p.mode==='blue'?'박명 · 직사광 필터 없음':p.best?.best.shadow.state==='unknown'?'차폐 미확인 · 추정':p.best?.best.shadow.state==='sampled-clear'?'표본 내 차폐 미검출':p.blockedMinutes?'확인된 차폐 '+p.blockedMinutes+'분':'기하학적 추정';
 const currentSites=()=>CATALOG.filter(s=>region==='전체'||s.city===region);
 const observed=s=>evid(s.id).evidence.length>0;
 const firstSource=s=>evid(s.id).evidence[0];
 const statusText={slow:'원본 확인이 지연되고 있습니다',client_error:'서버 응답을 확인하지 못했습니다',loading:'GenRank 서버 연결 확인 중…',live:'GenRank API 직접 수집 완료',cached:'GenRank 완료 주 보존 응답',partial:'GenRank API 일부 수집 (후보 누락 가능)',not_configured:'API 키 미설정',upstream_error:'API 갱신 실패 · 마지막 확인 자료',storage_error:'서버 저장 오류 · 마지막 확인 자료',preview:'오프라인 검토',pinned:'API 보존본 · 현재 서버 확인 전',awaiting:'API 수집 대기'};
 const errorHint=()=>{const codes=[data.error,...(data.errors||[])].map(c=>typeof c==='string'?c:c?.code).filter(Boolean);return codes.some(c=>/401|403/.test(c))?' · 인증 설정 확인':codes.some(c=>/429/.test(c))?' · API 호출 한도 도달':codes.some(c=>/NETWORK|STALE|5[0-9][0-9]/.test(c))?' · 원본 서버 연결/갱신 확인':codes.length?' · 일부 응답 검증 실패':'';};
 const renderStatus=()=>{const has=data.source==='genrank_api_v2'&&data.records>0;$('status').className='status '+(['not_configured','upstream_error','storage_error','partial','preview','awaiting','client_error','slow'].includes(status)?'bad':'');$('status').textContent=(statusText[status]||status)+' · '+(has?'API 측정 '+data.latest+' · '+data.historyWeeks+'주 / 질문-주 '+data.records+'건'+(data.checkedWeek&&data.checkedWeek!==data.latest?' · 최신 완료 주 '+data.checkedWeek+' 미수집':''):'실측 자료 없음 · 추천 결과 제공 대기')+errorHint();$('dataStatus').textContent=$('status').textContent;const labels={ready:'KV 저장 연결 정상',empty:'KV 연결됨 · 보존본 초기 저장 대기',unbound:'KV 미연결 · GitHub 보존본과 서버 임시 캐시 사용',invalid_binding:'LIGHTMAP_DATA가 KV 네임스페이스 바인딩이 아닙니다. 배포 설정 확인 필요',invalid_archive:'KV 저장 자료 형식 오류 · GitHub 보존본 사용',read_error:'KV 읽기 실패 · GitHub 보존본과 서버 임시 캐시 사용',write_error:'KV 쓰기 실패 · 확인된 API 자료와 GitHub 보존본 유지'};$('storageStatus').textContent=labels[data.storageStatus]||(data.storageWarning?'KV 저장 연결 오류':'저장 연결 확인 중');$('storageStatus').className='small storage-status '+(data.storageWarning?'storage-alert':'');drawConnectionProof();
  const banner=$('apiStrip'),heading=$('heroApiState'),detail=$('heroApiDetail'),retry=$('retryApi');
  const empty=!data.answers.length&&['live','cached'].includes(status),bad=empty||['not_configured','upstream_error','storage_error','partial','client_error','slow','awaiting','preview'].includes(status);
  banner.className='api-strip '+(bad?'api-warning':status==='loading'||status==='pinned'?'api-pending':'api-ok');
  heading.textContent=empty?'정상 AI 답변 없음 · 촬영 추천 대기':statusText[status]||'서버 자료 확인 중';
  const base=has?'최근 확인 자료: '+data.latest+' · '+data.historyWeeks+'주 · 정상 응답 '+data.answers.length+'건':'확인된 API 자료 없음';
  if(status==='slow')detail.textContent=base+' · 확인 작업은 계속됩니다. '+(has?'마지막 확인 자료로 계획을 계속 계산할 수 있어요.':'임의의 추천은 표시하지 않아요.');
  else if(['client_error','upstream_error','storage_error','not_configured','partial'].includes(status))detail.textContent=base+' · '+(has?'마지막 확인 자료로 계산합니다.':'실제 응답을 받으면 추천합니다.')+errorHint();
  else if(status==='loading')detail.textContent=base+' · 서버의 최신 완료 주를 확인하고 있습니다.';
  else if(!data.answers.length)detail.textContent=base+' · 정상 AI 답변이 없어 촬영 후보를 만들 수 없습니다.';
  else detail.textContent=base+' · '+(status==='loading'||status==='pinned'?'서버 최신 데이터 확인 중':'출처: GenRank.com');
  retry.hidden=!bad||status==='slow';retry.disabled=refreshing;
 };
 const sourceLabel=e=>e?'실제 해당 주 응답 '+e.mentions+'/'+e.trials+' · 측정 '+e.week:'해당 자료 관측 미확인';
 const kakao=s=>'https://map.kakao.com/link/to/'+encodeURIComponent(s.name+' 촬영지')+','+s.camera.join(',');
 const links=e=>e?'<span class="source-record"><span>출처: GenRank.com</span> <a class="source-link" target="_blank" rel="noopener" href="'+esc(e.url)+'">'+esc(e.title||QUESTIONS.find(q=>q.slug===e.slug)?.title||'질문 원문')+'</a>'+(e.entityUrl?' · <a class="source-link" target="_blank" rel="noopener" href="'+esc(e.entityUrl)+'">'+esc(site(e.id)?.entity||site(e.id)?.name||'해당 명소')+' (GenRank 명소)</a>':'')+'</span>':'';
 function drawJourneySources(){
  const groups=QUESTIONS.filter(q=>question==='all'||question===q.slug),rows=scoped.answers||[];
  $('journeySourceBar').innerHTML='<span>출처: GenRank.com · '+esc(week()||'미수집')+' · 전체 지역 정상 답변</span>'+groups.map(q=>'<a class="source-link" href="'+esc(q.url)+'" target="_blank" rel="noopener">'+esc(q.title)+' <small>('+((data.editions||[]).find(e=>e.week===week())?.questions.find(x=>x.slug===q.slug)?.collected?rows.filter(a=>a.slug===q.slug).length+'건':'미수집')+')</small></a>').join('')+'<a href="'+esc(GENRANK_CATEGORY)+'" target="_blank" rel="noopener">관광 명소 분류</a>';
 }
 let quickDirty=false;
 function syncQuick(input){if(quickDirty)return;$('quickCity').value=region==='전체'?'서울':region;$('quickDate').value=input.date;$('quickFrom').value=fmt(input.start);$('quickTo').value=fmt(input.end);}
 function submitQuick(e){
  e.preventDefault();const city=$('quickCity').value,date=$('quickDate').value,start=$('quickFrom').value,end=$('quickTo').value;
  if(!REGIONS.some(r=>r.city===city)||!/^\d{4}-\d{2}-\d{2}$/.test(date)||!Number.isFinite(localDate(date).getTime())||!/^([01]\d|2[0-3]):[0-5]\d$/.test(start)||!/^([01]\d|2[0-3]):[0-5]\d$/.test(end)||num(end)-num(start)<5){$('quickError').textContent='여행 날짜와 시간을 확인하세요. 종료는 시작보다 5분 이상 뒤여야 합니다.';return;}
  quickDirty=false;$('quickError').textContent='';$('city').value=city;$('date').value=date;$('start').value=start;$('end').value=end;
  // A new quick plan uses declared defaults, not hidden settings from a past trip.
  $('question').value='all';$('measurementWeek').value='latest';transport='car';routeBuffer=10;useShadow=true;$('shadowToggle').checked=true;mode='front';
  restoreJourney({goalModes:['front','side','silhouette','blue'],shiftLimit:30,origin:'',destination:'',visit:15,accessPlace:'',accessStart:'00:00',accessEnd:'23:59',excluded:'',tripMode:false,tripAnchors:[],tripBefore:0,tripAfter:0});
  $('planDetails').open=false;makeModes();update({journeyScroll:true,rememberPlan:true});
 }
 const mapLinks=(s,view=cameraHeading(s))=>'<div class="road-links"><a class="secondary" target="_blank" rel="noopener" href="'+esc(roadViewURL(s))+'">카카오 로드뷰</a><a class="secondary" target="_blank" rel="noopener" href="'+esc(streetViewURL(s,view))+'">Google 스트리트뷰</a><a class="source-link" target="_blank" rel="noopener" href="'+esc(googleMapURL(s))+'">지도에서 위치 확인</a></div>';
 let map=null,pins=null,rays=null,mapScope='',mapBounds=[],markerById=new Map();
 function fitMap(){
  if(!map||!mapBounds.length)return;
  if(mapBounds.length===1)map.setView(mapBounds[0],15);
  else map.fitBounds(mapBounds,{padding:[40,40],maxZoom:15,animate:false});
 }
 function drawMapRays(s,p,sun){
  $('mapLightTime').textContent=sun?'표시 시각 '+fmt(sun.minute)+(sun.alt< -8?' · 태양 지평선 아래':''):'';
  if(!map||!rays)return;rays.clearLayers();if(!s||!p)return;
  const endpoint=s.target||destination(s.camera,p.view,250);
  const length=Math.max(120,Math.min(450,p.distance||250));
  if(s.target)L.circleMarker(s.target,{radius:5,color:'#2f5b48',weight:2,fillColor:'#fff',fillOpacity:1}).bindTooltip('피사체 기준점').addTo(rays);
  L.polyline([s.camera,endpoint],{color:'#285e44',weight:4,opacity:.9,interactive:false}).addTo(rays);
  if(sun&&sun.alt>=-8){const point=destination(s.camera,sun.az,length);L.polyline([s.camera,point],{color:'#d99b31',weight:3,dashArray:'6 7',interactive:false}).addTo(rays);L.circleMarker(point,{radius:7,color:'#9d671c',fillColor:'#f7c65f',fillOpacity:1,weight:1}).bindTooltip('태양이 있는 방향 (거리 의미 없음)').addTo(rays)}
 }
 function markMapSelection(){for(const [id,m] of markerById){const node=m.getElement?.();if(node)node.classList.toggle("pin-selected",id===selected)}}
 function drawMapPreview(){
  markMapSelection();
  const p=plans.find(x=>x.id===selected),s=p&&site(p.id);$('mapCount').textContent=plans.length+'곳';
  if(!s){$('mapPreview').innerHTML='<p class="small">현재 필터에서 연결된 촬영 장소가 없습니다.</p>';drawMapRays(null,null,null);return}
  const chosen=p.samples[activeMinute]||p.best?.best||p.possible?.best||p.samples[720];
  $('mapPreview').innerHTML='<div class="map-preview-head"><div><span class="small">'+esc(s.city)+' · '+(p.best?'현재 일정에 가능':p.possible?'다른 시간에 가능':'오늘 조건 없음')+'</span><h3>'+esc(s.name)+'</h3><p class="small">'+esc(s.point)+' · '+compassName(p.view)+'쪽 '+Math.round(p.view)+'°</p></div><button type="button" class="secondary" id="focusMap">촬영 위치 확대</button></div>'+mapLinks(s,p.view)+'<p class="small">로드뷰는 제공사의 가장 가까운 기록 위치를 엽니다. 실내·산책로 등은 영상이 없을 수 있습니다.</p><a class="primary" data-select="'+esc(s.id)+'" href="'+href('places/'+s.id+'/')+'">이 장소 촬영 가이드</a>';
  $('focusMap').onclick=()=>{if(map){map.setView(s.camera,16,{animate:false});drawMapRays(s,p,p.samples[activeMinute]||chosen)}};
  drawMapRays(s,p,chosen);
 }
 function selectMap(id){
  if(!plans.some(p=>p.id===id))return;selected=id;activeMinute=null;drawDetail();drawMapPreview();
  if(map){const s=site(id);map.panTo(s.camera,{animate:false});}
 }
 function drawExplore(){
  const el=$('exploreMap'),notice=$('mapNotice');
  if(typeof L==='undefined'){
   notice.textContent='지도를 불러올 수 없습니다. 촬영 장소 목록과 외부 지도는 사용할 수 있습니다.';drawMapPreview();return;
  }
  try{
   if(!map){
    map=L.map(el,{scrollWheelZoom:false,zoomControl:true,attributionControl:true}).setView([36.4,127.8],7);
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:19,attribution:'&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap contributors</a>'}).on('tileerror',()=>{notice.textContent='일부 지도 타일을 불러오지 못했습니다. 외부 지도를 사용할 수 있습니다.';notice.className='map-notice tile-warning'}).on('load',()=>{if(notice.className!=='map-notice tile-warning'){notice.textContent='';notice.className='map-notice hidden'}}).addTo(map);
    pins=L.layerGroup().addTo(map);rays=L.layerGroup().addTo(map);$('resetMap').onclick=fitMap;
    map.attributionControl.setPrefix(false);notice.textContent='';notice.className='map-notice hidden';
   }
   pins.clearLayers();mapBounds=[];markerById.clear();
   plans.forEach((p,i)=>{const s=site(p.id);mapBounds.push(s.camera);
    const icon=L.divIcon({className:'map-pin-wrap',html:'<span class="map-pin '+(p.best?'':'pin-other')+'">'+(i+1)+'</span>',iconSize:[32,32],iconAnchor:[16,16]});
    const marker=L.marker(s.camera,{icon,title:s.name,alt:s.name,keyboard:true,riseOnHover:true}).bindTooltip(esc(s.name),{direction:'top',offset:[0,-12]}).on('click',()=>selectMap(s.id)).addTo(pins);markerById.set(s.id,marker);
   });
   const scope=region+'|'+plans.map(x=>x.id).sort().join(',');
   if(scope!==mapScope){mapScope=scope;fitMap();if(!mapBounds.length)map.setView([36.4,127.8],7,{animate:false});}
   drawMapPreview();
  }catch{notice.textContent='지도 연결에 문제가 있습니다. 장소 목록의 외부 지도를 이용해 주세요.';notice.className='map-notice tile-warning';drawMapPreview()}
 }
 function makeGoals(){
  $('goals').innerHTML=Object.keys(MODES).map(k=>'<button type="button" class="mode goal-mode" data-goal="'+k+'" aria-pressed="'+goalModes.includes(k)+'"><span class="mode-icon" aria-hidden="true">'+({front:'☀',side:'◐',silhouette:'◒',blue:'☾'}[k])+'</span><span class="mode-text"><strong>'+esc(({front:'선명한 건축·풍경',side:'입체적인 풍경',silhouette:'노을 실루엣',blue:'푸른 야경'})[k])+'</strong><small>'+esc(MODES[k].label)+'</small></span></button>').join('');
 }
 let journeyCity='',journeyPlansKey='',journeyPlansCache=[];
 function fillJourneyLocations(){if(journeyCity===region)return;journeyCity=region;const options=region==='전체'?[]:currentSites();for(const [id,label] of [['journeyOrigin','첫 촬영지'],['journeyDestination','마지막 촬영지'],['accessPlace','없음'],['journeyExclude','없음'],...Array.from({length:4},(_,i)=>['tripPlace'+(i+1),'장소 선택'])]){const el=$(id),old=el.value;el.innerHTML='<option value="">'+label+'</option>'+options.map(s=>'<option value="'+esc(s.id)+'">'+esc(s.name)+'</option>').join('');el.value=options.some(s=>s.id===old)?old:'';}}
 function journeyOptions(){const valid=id=>currentSites().some(s=>s.id===id)&&region!=='전체'?id:'',visit=Math.max(5,Math.min(120,Math.round(Number($('journeyVisit').value)||15))),origin=valid($('journeyOrigin').value),destination=valid($('journeyDestination').value),access={},limited=valid($('accessPlace').value),excluded=valid($('journeyExclude').value),a=num($('accessStart').value),b=num($('accessEnd').value);if(limited){if(!Number.isInteger(a)||!Number.isInteger(b)||a<0||b>1439||a>=b)return null;access[limited]={start:a,end:b};}if(excluded)access[excluded]={...access[excluded],excluded:true};return {visit,origin,destination,access,maxShift:shiftLimit};}
 function journeyParams(input){return {goalModes:[...goalModes],shiftLimit,origin:$('journeyOrigin').value,destination:$('journeyDestination').value,visit:$('journeyVisit').value,accessPlace:$('accessPlace').value,accessStart:$('accessStart').value,accessEnd:$('accessEnd').value,excluded:$('journeyExclude').value,tripMode:$('tripMode').checked,tripAnchors:readAnchors(),tripBefore:flexValue($('tripBefore').value),tripAfter:flexValue($('tripAfter').value),...input};}
 function restoreJourney(x){shiftLimit=[0,30,60,120,1439].includes(Number(x.shiftLimit))?Number(x.shiftLimit):30;$('journeyShift').value=String(shiftLimit);if(Array.isArray(x.goalModes)&&x.goalModes.some(k=>MODES[k]))goalModes=[...new Set(x.goalModes.filter(k=>MODES[k]))];region=$('city').value;fillJourneyLocations();for(const [id,key] of [['journeyOrigin','origin'],['journeyDestination','destination'],['journeyVisit','visit'],['accessPlace','accessPlace'],['accessStart','accessStart'],['accessEnd','accessEnd'],['journeyExclude','excluded']])if(x[key]!=null)$(id).value=x[key];$('journeyTransport').value=transport;$('journeyMargin').value=String(routeBuffer);restoreTripControls(x);makeGoals();}
 function journeyShare(input){const p=journeyParams(input),params=new URLSearchParams({city:region,date:input.date,start:fmt(input.start),end:fmt(input.end),goals:goalModes.join(','),question,week:week()||'latest',transport,shift:String(shiftLimit),margin:String(routeBuffer),shadow:useShadow?'1':'0',origin:p.origin||'',destination:p.destination||'',visit:p.visit||'15',accessPlace:p.accessPlace||'',accessStart:p.accessStart||'00:00',accessEnd:p.accessEnd||'23:59',excluded:p.excluded||''});if(p.tripMode){params.set('trip','1');params.set('anchors',JSON.stringify(p.tripAnchors));params.set('before',p.tripBefore);params.set('after',p.tripAfter);}return (location.protocol==='file:'||!location.origin||location.origin==='null'?'https://lightmap-6t4.pages.dev':location.origin)+'/?'+params.toString()+'#journeySection';}
 let importedQuery='';
 function importShare(){
  const raw=location.search||'',q=new URLSearchParams(raw);if(raw===importedQuery||!q.has('goals'))return false;
  const city=q.get('city'),date=q.get('date'),start=q.get('start'),end=q.get('end'),goals=q.get('goals').split(',').filter(g=>Object.hasOwn(MODES,g));
  if(!CATALOG.some(s=>s.city===city)||!goals.length||!/^\d{4}-\d{2}-\d{2}$/.test(date||'')||!Number.isFinite(localDate(date).getTime())||!/^([01]\d|2[0-3]):[0-5]\d$/.test(start||'')||!/^([01]\d|2[0-3]):[0-5]\d$/.test(end||'')||num(end)-num(start)<5)return false;
  importedQuery=raw;$('city').value=city;$('date').value=date;$('start').value=start;$('end').value=end;$('question').value=QUESTIONS.some(x=>x.slug===q.get('question'))?q.get('question'):'all';$('measurementWeek').value=(data.editions||[]).some(e=>e.week===q.get('week'))?q.get('week'):'latest';
  transport=q.get('transport')==='foot'?'foot':'car';routeBuffer=marginValue(q.get('margin')??10);useShadow=q.get('shadow')!=='0';$('shadowToggle').checked=useShadow;
  restoreJourney({goalModes:goals,shiftLimit:q.get('shift')??30,origin:q.get('origin'),destination:q.get('destination'),visit:q.get('visit'),accessPlace:q.get('accessPlace'),accessStart:q.get('accessStart'),accessEnd:q.get('accessEnd'),excluded:q.get('excluded'),tripMode:q.get('trip')==='1',tripAnchors:parseAnchors(q.get('anchors')),tripBefore:q.get('before'),tripAfter:q.get('after')});return true;
 }
 const anchorLabels=['필수 방문','예약','식사','휴식'];
 const flexValue=x=>[0,15,30,60,120].includes(Number(x))?Number(x):0;
 function parseAnchors(raw){try{const value=JSON.parse(raw||'[]');return Array.isArray(value)?value.slice(0,4):[]}catch{return []}}
 function readAnchors(){
  return Array.from({length:anchorCount},(_,i)=>{const n=i+1;return {id:$('tripPlace'+n).value,start:num($('tripStart'+n).value),end:num($('tripEnd'+n).value),label:anchorLabels.includes($('tripKind'+n).value)?$('tripKind'+n).value:anchorLabels[0]}}).filter(a=>a.id);
 }
 function setTripMode(on){
  $('tripMode').checked=on;$('tripControls').hidden=!on;$('legacyShiftControls').hidden=on;$('journeyShift').disabled=on;
  for(let i=1;i<=4;i++)$('tripRow'+i).hidden=i>anchorCount;$('tripAdd').disabled=anchorCount>=4;
 }
 function restoreTripControls(x){
  const valid=Array.isArray(x.tripAnchors)?x.tripAnchors.filter(a=>a&&typeof a==='object'&&CATALOG.some(s=>s.city===region&&s.id===a.id)&&Number.isInteger(a.start)&&Number.isInteger(a.end)&&a.start>=0&&a.end<=1439&&a.start<a.end).slice(0,4):[];
  anchorCount=Math.max(1,valid.length);
  for(let i=1;i<=4;i++){const a=valid[i-1];$('tripPlace'+i).value=a?.id||'';$('tripStart'+i).value=a?fmt(a.start):'14:00';$('tripEnd'+i).value=a?fmt(a.end):'14:30';$('tripKind'+i).value=anchorLabels.includes(a?.label)?a.label:anchorLabels[0];}
  $('tripBefore').value=String(flexValue(x.tripBefore));$('tripAfter').value=String(flexValue(x.tripAfter));setTripMode(x.tripMode===true);
 }
 function removeAnchor(n){
  if(n<1||n>anchorCount)return;
  for(let i=n;i<anchorCount;i++)for(const k of ['tripPlace','tripStart','tripEnd','tripKind'])$(k+i).value=$(k+(i+1)).value;
  $('tripPlace'+anchorCount).value='';$('tripStart'+anchorCount).value='14:00';$('tripEnd'+anchorCount).value='14:30';$('tripKind'+anchorCount).value=anchorLabels[0];anchorCount=Math.max(1,anchorCount-1);setTripMode(true);
 }
 function initTripControls(){
  setTripMode(false);$('tripBefore').value='0';$('tripAfter').value='0';
  $('tripMode').addEventListener('change',()=>{setTripMode($('tripMode').checked);update({keep:true,rememberPlan:true})});
  $('tripAdd').onclick=()=>{if(anchorCount<4){anchorCount++;setTripMode(true);}};
  for(const id of ['tripBefore','tripAfter',...Array.from({length:4},(_,i)=>['tripPlace','tripStart','tripEnd','tripKind'].map(k=>k+(i+1))).flat()])$(id).addEventListener('change',()=>update({keep:true,rememberPlan:true}));
 }
 function applyTripExample(){
  $('city').value='서울';region='서울';fillJourneyLocations();$('date').value='2027-01-01';$('start').value='13:00';$('end').value='17:30';
  $('question').value='all';$('measurementWeek').value=(data.editions||[]).some(e=>e.week==='2026-12-27')?'2026-12-27':'latest';
  transport='car';routeBuffer=10;useShadow=true;$('shadowToggle').checked=true;$('journeyVisit').value='15';for(const id of ['journeyOrigin','journeyDestination','accessPlace','journeyExclude'])$(id).value='';
  goalModes=['front','side','silhouette','blue'];shiftLimit=30;mode='front';
  restoreTripControls({tripMode:true,tripBefore:0,tripAfter:30,tripAnchors:[{id:'gwanghwamun',start:840,end:870,label:'예약'},{id:'ddp',start:930,end:950,label:'필수 방문'}]});
  $('planDetails').open=false;makeGoals();makeModes();update({journeyScroll:true,rememberPlan:true});
 }
 const tripSourceLink=a=>'<a class="source-link" href="'+esc(QUESTIONS.find(q=>q.slug===a.slug)?.url||QUESTIONS[0].url)+'" target="_blank" rel="noopener">GenRank.com · '+esc(QUESTIONS.find(q=>q.slug===a.slug)?.title||a.slug)+'</a>';
 function tripAgenda(r,options,withLinks=true){
  let last=r.start,prev=options.origin,shotNo=0;
  const html=[];
  if(prev)html.push('<div class="trip-boundary"><time>'+fmt(last)+'</time><span>출발 · '+esc(site(prev).name)+'</span></div>');
  else html.push('<div class="trip-boundary"><time>'+fmt(last)+'</time><span>여행 시작 · 출발 위치 미지정</span></div>');
  for(const x of r.events){
   const s=site(x.id),travel=prev?leg(prev,x.id).minutes:0;
   if(travel>0)html.push('<div class="trip-gap"><time>'+fmt(last)+'–'+fmt(last+travel)+'</time><span>'+esc(routeHint(prev,x.id))+'</span>'+ (withLinks?'<a href="'+esc(directionsURL([site(prev),s],transport))+'" target="_blank" rel="noopener">길찾기</a>':'')+'</div>');
   if(x.start>last+travel)html.push('<div class="trip-gap trip-wait"><time>'+fmt(last+travel)+'–'+fmt(x.start)+'</time><span>여유 '+(x.start-last-travel)+'분</span></div>');
   if(x.kind==='fixed')html.push('<article class="trip-event trip-fixed"><div class="trip-event-time"><time>'+fmt(x.start)+'</time><span>'+fmt(x.end)+'</span></div><div><span class="trip-tag">고정 · '+esc(x.label)+'</span><h4>'+esc(s.name)+'</h4><p class="small">입력한 일정 보존 · 촬영 시간으로 사용하지 않음</p></div>'+ (withLinks?'<a href="'+esc(kakao(s))+'" target="_blank" rel="noopener">위치</a>':'')+'</article>');
   else{shotNo++;const evidence=firstSource(s);html.push('<article class="trip-event trip-shot"><div class="trip-event-time"><time>'+fmt(x.start)+'</time><span>'+fmt(x.end)+'</span></div><img loading="lazy" src="'+esc(s.photo.src)+'" alt="'+esc(s.name)+' 공개 사진"><div><span class="trip-tag shot-tag" style="--shot-color:'+lightColors[x.mode]+'">촬영 '+shotNo+' · '+esc(MODES[x.mode].label)+'</span><h4>'+esc(s.name)+'</h4><p class="small">'+esc(sourceLabel(evidence))+' · '+links(evidence)+'</p>'+(withLinks?'<a data-journey-site="'+esc(x.id)+'" data-journey-mode="'+esc(x.mode)+'" href="'+href('places/'+x.id+'/')+'">촬영 가이드</a>':'')+'</div></article>');}
   last=x.end;prev=x.id;
  }
  if(options.destination&&r.finish>last){html.push('<div class="trip-gap"><time>'+fmt(last)+'–'+fmt(r.finish)+'</time><span>'+esc(routeHint(prev,options.destination))+'</span>'+(withLinks&&prev?'<a href="'+esc(directionsURL([site(prev),site(options.destination)],transport))+'" target="_blank" rel="noopener">길찾기</a>':'')+'</div>');}
  if(r.end>r.finish)html.push('<div class="trip-gap trip-wait"><time>'+fmt(r.finish)+'–'+fmt(r.end)+'</time><span>남은 여유 '+(r.end-r.finish)+'분</span></div>');
  html.push('<div class="trip-boundary"><time>'+fmt(r.end)+'</time><span>여행 종료'+(options.destination?' · '+esc(site(options.destination).name):' · 도착 위치 미지정')+'</span></div>');
  return html.join('');
 }
 function drawFixedTrip(input,base,observedPlans,transfer){
  const el=$('journeyResult'),proof=$('journeyEvidence'),options={...base,anchors:readAnchors(),before:flexValue($('tripBefore').value),after:flexValue($('tripAfter').value)};
  proof.innerHTML='';
  const heading='<div class="trip-result-head"><div><span class="small">'+esc(region)+' · '+esc(input.date)+' · 측정 '+esc(week()||'미수집')+'</span><h3>고정 일정 사이, 사진 자동 계획</h3></div><span class="trip-lock">'+options.anchors.length+'개 고정</span></div>';
  let r;
  try{if(options.anchors.some(a=>!site(a.id)||site(a.id).city!==region))throw Error('INVALID_ANCHOR');r=repairTrip(observedPlans,goalModes,input.start,input.end,transfer,options)}
  catch(e){el.innerHTML=heading+'<div class="journey-empty"><h4>고정 일정의 시간을 확인하세요</h4><p>'+(e.message==='OVERLAPPING_ANCHORS'?'입력한 고정 일정이 겹칩니다. 시작·종료 시간을 조정해야 합니다.':'고정 일정의 장소 및 시작·종료 시간을 확인하세요.')+'</p><button type="button" class="secondary" data-open-plan>조건 수정</button></div>';return;}
  if(!r.best){
   const c=tripConflict(input.start,input.end,transfer,{...options,anchors:r.anchors});
   el.innerHTML=heading+'<div class="journey-empty"><h4>촬영 없이도 고정 일정을 지킬 수 없습니다</h4><p>'+(c?.kind==='unreachable'?'등록 도로망에서 연결되지 않는 구간이 있습니다.':c?'다음 일정 '+fmt(c.deadline)+'까지 필요한 이동·시간이 '+c.shortage+'분 부족합니다.':'설정한 일정이나 여행 시간이 허용 범위를 벗어납니다.')+'</p><p>예약은 자동으로 이동하지 않습니다. 입력한 조건 또는 출발·종료 허용 범위를 확인하세요.</p><button type="button" class="secondary" data-open-plan>조건 수정</button></div>';return;
  }
  if(!observedPlans.length){el.innerHTML=heading+'<div class="journey-empty"><h4>실제 API에서 연결된 촬영 후보가 없습니다</h4><p>예약 시간은 보존되지만 현재 측정 주·질문에 관측된 장소 없이 사진을 추천하지 않습니다.</p><button type="button" class="secondary" data-open-plan>조건 변경</button><a class="source-link" href="#dataSection">API 자료 확인</a></div>';return;}
  const best=r.best,current=r.current,impact=tripAnswerImpact(data,journeyPlansCache,goalModes,input.start,input.end,transfer,options,week(),question);
  const shift=best.added?[(best.before?'출발 '+best.before+'분 앞당김':''),(best.after?'종료 '+best.after+'분 늦춤':'')].filter(Boolean).join(' · '):'여행 시간 그대로';
  const score=(x,title,cls='')=>'<div class="trip-score '+cls+'"><span>'+title+'</span><strong>'+(x?x.count:'—')+'<small> / '+goalModes.length+' 목표</small></strong><p>'+(x?fmt(x.start)+'–'+fmt(x.end):'고정 일정 도착 불가')+'</p></div>';
  const routeIds=[options.origin,...best.events.map(x=>x.id),options.destination].filter(Boolean).filter((id,i,a)=>!i||a[i-1]!==id);
  const routeURL=routeIds.length>1?'<a class="secondary" href="'+esc(directionsURL(routeIds.map(site),transport))+'" target="_blank" rel="noopener">전체 방문 경로 지도</a>':'';
  const reasons=(current?.missing||goalModes).map(g=>{
   const fixed=fixedTrip(observedPlans,[g],input.start,input.end,transfer,options),without=fixedTrip(observedPlans,[g],input.start,input.end,transfer,{...options,anchors:[]}),shot=best.path.find(s=>s.mode===g);
   return '<li><b>'+esc(MODES[g].label)+'</b> · '+(!current?'원래 고정 일정 도착 불가':fixed?.count?'다른 목표와 이동·시간이 충돌 (단독 가능)':without?.count?'고정 일정 또는 그 이동과 충돌':'원래 여행 시간·장소 제약에서 촬영 불가')+(shot?' · <strong>'+esc(site(shot.id).name)+' '+fmt(shot.start)+'–'+fmt(shot.end)+'</strong> 확보':' · 허용 범위에서도 미달성')+'</li>';
  }).join('');
  const bestSolo=impact.best;
  const qImpact=impact.questionImpact.map(q=>'<li>'+tripSourceLink(q)+'를 제외하면 같은 고정 일정에서 '+impact.union.count+' → '+q.without.count+'개 목표. '+esc(q.without.missing.filter(g=>!impact.union.missing.includes(g)).map(g=>MODES[g].label).join(' · '))+' 미달성. <span class="small">후보 집합만 제거한 재계산</span></li>').join('');
  const answerProof=bestSolo?'<div class="trip-evidence"><div class="discovery-head"><span>실제 GenRank 답변의 기여</span><a href="#journeyEvidence">검증 근거</a></div><h4>답변을 합쳐 '+(impact.union.count-bestSolo.result.count)+'개, 허용 시간 변경으로 '+(current?best.count-current.count:best.count)+'개 목표 '+(current?'추가':'확보')+'</h4><p>'+impact.solos+'개 연결 실제 답변 중 최선 '+bestSolo.result.count+'/'+goalModes.length+' → 결합 '+impact.union.count+'/'+goalModes.length+' → 최적 '+best.count+'/'+goalModes.length+'. 고정 일정은 동일합니다.</p>'+(qImpact?'<ul>'+qImpact+'</ul>':'')+'<small>측정 '+esc(week())+' · '+tripSourceLink(bestSolo)+'</small></div>':'<p class="small">이 조건의 원래 고정 일정을 충족한 연결 답변이 없거나 정상 측정 자료가 없습니다.</p>';
  $('heroJourney').textContent=region+' · 고정 '+options.anchors.length+'개 · '+best.count+'/'+goalModes.length+'개 목표 · 여정 보기';
  el.innerHTML=heading+'<div class="trip-compare">'+score(current,'원래 여행 시간')+score(best,'최소 변경 최적해','trip-optimal')+'</div><div class="trip-verdict"><b>'+(best.count===goalModes.length?'모든 촬영 목표 달성 가능':best.count+'개 목표 달성 가능')+'</b><span>'+esc(shift)+' · 고정 일정 '+options.anchors.length+'/'+options.anchors.length+'개 유지</span></div>'+(best.added?'<p class="trip-change">추가 체류 총 <b>'+best.added+'분</b>. 허용 범위에서 목표 '+best.count+'개를 만족시키는 최소 추가 시간입니다. 예약·필수 방문은 이동하지 않았습니다.</p>':'')+(best.missing.length?'<p class="goal-warning">미달성: '+esc(best.missing.map(g=>MODES[g].label).join(' · '))+'</p>':'')+answerProof+'<div class="route-actions" id="tripActions">'+(best.added?'<button class="primary" type="button" id="applyTrip">최적 시간 적용</button>':'')+'<button class="'+(best.added?'secondary':'primary')+'" type="button" id="saveTrip">전체 계획 저장</button><button class="secondary" type="button" id="calendarTrip">달력 파일</button><button class="secondary" type="button" id="shareTrip">조건 공유</button>'+routeURL+'<a class="source-link" href="#savedSection">내 일정 보기</a></div><div id="tripShareArea" hidden><label for="tripShareURL">이 입력 조건을 다시 여는 주소</label><input id="tripShareURL" readonly value="'+esc(journeyShare(input))+'"></div>'+'<div class="result-next"><a class="secondary" href="#tripAgenda">전체 시간표 보기</a></div>'+(reasons?'<details class="trip-reason"><summary>왜 원래 시간에는 놓쳤을까?</summary><ul>'+reasons+'</ul></details>':'')+timelineHTML({...best,path:best.events},options)+'<div class="trip-agenda-header" id="tripAgenda"><h4>추천 여행 시간표</h4><span class="small">'+(transport==='foot'?'도보':'자동차')+' · 촬영 '+options.visit+'분 · 구간 여유 '+routeBuffer+'분</span></div><div class="trip-agenda">'+tripAgenda(best,options)+'</div>'+(best.added&&current?'<details class="trip-reason"><summary>원래 시간 그대로의 일정 ('+current.count+'개 목표)</summary><div class="trip-agenda">'+tripAgenda(current,options,false)+'</div></details>':'')+'<p class="small">정해진 위치·고정 시간·허용된 시작/종료 범위 및 분 단위 빛 조건에서 계산된 최적해입니다. 구간 이동은 정적 도로망 추정이며 날씨·실제 예약·개방·실시간 교통은 확인하세요.</p>'+routeSource();
  drawJourneyMap({...best,path:best.events},options);
  if(best.added)$('applyTrip').onclick=()=>{$('start').value=fmt(best.start);$('end').value=fmt(best.end);$('tripBefore').value='0';$('tripAfter').value='0';update({journeyScroll:true,rememberPlan:true})};
  $('saveTrip').onclick=()=>{const x={...journeyParams(input),region,mode,question,week:week(),useShadow,transport,routeBuffer,chosenStart:best.start,chosenEnd:best.end,events:best.events,sourceWeek:week(),count:best.count};try{localStorage.setItem('lightmap-fixed-trip-v1',JSON.stringify(x));fixedSaved=x;drawFixedSaved();$('saveTrip').textContent='전체 계획 저장 완료'}catch{$('saveTrip').textContent='저장 실패 · 기기 저장소 확인'}};
  $('calendarTrip').onclick=()=>exportCalendar(best.events,input.date);
  $('shareTrip').onclick=()=>{$('tripShareArea').hidden=false;const field=$('tripShareURL');field.select?.();if(typeof navigator!=='undefined'&&navigator.clipboard?.writeText)navigator.clipboard.writeText(field.value).then(()=>{$('shareTrip').textContent='주소 복사됨'}).catch(()=>{});};
  const weekRows=impact.weeks.map(w=>'<div class="trip-week"><button class="week-date" data-week="'+esc(w.week)+'" '+(!w.collected?'disabled':'')+'>'+esc(w.week)+'</button><span>'+(w.collected?w.connected+'곳 · '+w.normal+'개 응답':'미수집')+'</span><b>'+(w.result?w.result.count+'/'+goalModes.length:w.connected?'시간 제약 불가':'—')+'</b></div>').join('');
  const stageList=(x,slug)=>x.path.length?'<ol>'+x.path.map(p=>'<li><span class="case-time">'+fmt(p.start)+'–'+fmt(p.end)+'</span><div><a href="'+href('places/'+p.id+'/')+'">'+esc(site(p.id).name)+'</a><small>'+esc(MODES[p.mode].label)+' · '+links(slug?evid(p.id).evidence.find(e=>e.slug===slug):firstSource(site(p.id)))+'</small></div></li>').join('')+'</ol>':'<p class="small">촬영 구간 없음</p>';
  const detailCompare=bestSolo?'<details class="trip-reason"><summary>실제 최선 모델과 단계별 촬영 장소·시각</summary><div class="case-stages"><article class="case-stage"><h4>개별 답변 최선</h4><p class="small">'+esc(bestSolo.model)+' · '+tripSourceLink(bestSolo)+'</p>'+stageList(bestSolo.result,bestSolo.slug)+'</article><article class="case-stage"><h4>실제 후보 결합</h4>'+stageList(impact.union)+'</article><article class="case-stage"><h4>허용 시간 최적화</h4>'+stageList(best)+'</article></div><p class="small">단계별 고정 일정 '+options.anchors.length+'개는 동일합니다. 촬영만 비교합니다.</p></details>':'';
  const ansRows=impact.answers.map(a=>'<div class="evidence-item"><span>'+esc(a.model)+' · '+tripSourceLink(a)+'<br><small>'+esc(a.matched.map(id=>site(id).name).join(' · '))+'</small></span><b>'+(a.result?a.result.count+'/'+goalModes.length:'시간 제약 불가')+'</b></div>').join('');
  proof.innerHTML='<h3>같은 예약에서 실제 AI 답변별 결과 비교</h3><p class="small">측정 '+esc(week())+' · 방문일 '+esc(input.date)+' · 같은 고정 일정, 동일 이동·촬영 시간. 원래 여행 시간을 기준으로 비교합니다.</p>'+answerProof+(bestSolo?'<div class="trip-compare">'+score(bestSolo.result,'개별 답변 최선')+score(impact.union,'답변 결합')+score(best,'시간 최적화','trip-optimal')+'</div>':'')+detailCompare+'<details><summary>실제 연결 답변별 달성 목표 및 원문</summary>'+ansRows+'</details><h4>동일한 여행 계획을 과거 측정 주에 적용</h4><p class="small">방문일·예약·여행 시간은 고정. 각 주의 실제 추천 후보만 바꿉니다. 주별 응답 수 차이·미수집을 구분하며 실제 여행 결과 비교가 아닙니다.</p>'+weekRows;
 }
 function drawFixedSaved(){
  const el=$('fixedSaved'),x=fixedSaved;
  const valid=x&&x.tripMode===true&&Array.isArray(x.events)&&x.events.length&&x.events.every(p=>p&&site(p.id)&&Number.isInteger(p.start)&&Number.isInteger(p.end)&&p.start>=0&&p.end<=1439&&p.start<p.end&&(p.kind==='fixed'&&anchorLabels.includes(p.label)||p.kind==='shot'&&MODES[p.mode]));
  $('savedCount').textContent=saved.length+(valid?1:0);
  if(!valid){el.innerHTML='';return}
  el.innerHTML='<div class="return-plan-header"><div><p class="small">저장한 고정 일정 계획</p><h3>'+esc(x.region)+' · '+esc(x.date)+'</h3><p>'+fmt(x.chosenStart)+'–'+fmt(x.chosenEnd)+' · 촬영 '+x.count+'개 · 고정 일정 '+x.events.filter(p=>p.kind==='fixed').length+'개 · 측정 '+esc(x.sourceWeek)+'</p></div><div class="return-actions"><button type="button" class="primary" id="reopenFixedTrip">계획 다시 열기</button><button type="button" class="secondary" id="fixedSavedCalendar">달력 파일</button></div></div><p class="small">다시 열면 저장한 측정 주와 입력 조건으로 재계산합니다. 예약은 그대로 유지하며 최신 데이터는 측정 주를 변경해 확인할 수 있습니다.</p>';
  $('reopenFixedTrip').onclick=()=>restoreRecent(x);$('fixedSavedCalendar').onclick=()=>exportCalendar(x.events,x.date);
 }

 const lightColors={front:'#D8AD55',side:'#A88748',silhouette:'#CE7950',blue:'#526D99'};
 let journeyMap=null;
 function timelineHTML(r,options){
  if(!r.path.length)return '';
  const span=r.end-r.start,pct=m=>Math.max(0,Math.min(100,100*(m-r.start)/span)),items=[];
  let prev=options.origin,last=r.start;
  for(const [i,x] of r.path.entries()){
   const gap=prev?leg(prev,x.id).minutes:0,move=Math.max(0,Math.min(x.start-last,Number.isFinite(gap)?gap:0));
   if(move>0)items.push({type:'move',start:last,end:last+move,caption:'이동·여유 '+move+'분'});
   if(x.start>last+move)items.push({type:'wait',start:last+move,end:x.start,caption:'대기 '+(x.start-last-move)+'분'});
   items.push({type:x.kind==='fixed'?'fixed':x.mode,start:x.start,end:x.end,caption:site(x.id).name+' · '+(x.kind==='fixed'?'고정 '+x.label:MODES[x.mode].label),number:i+1});prev=x.id;last=x.end;
  }
  if(options.destination&&r.finish>last)items.push({type:'move',start:last,end:r.finish,caption:'도착지 이동·여유 '+(r.finish-last)+'분'});
  if(r.end>r.finish)items.push({type:'wait',start:r.finish,end:r.end,caption:'남은 시간 '+(r.end-r.finish)+'분'});
  const ticks=[r.start,...[1,2,3].map(i=>Math.round(r.start+span*i/4)),r.end];
  const colors={...lightColors,fixed:'#98733D',move:'#71877C',wait:'#E6E6DD'};
  return '<div class="journey-visual"><div class="journey-timeline"><h4>여행 시간표</h4><div class="journey-axis">'+ticks.map(t=>'<span>'+fmt(t)+'</span>').join('')+'</div><div class="journey-track" role="img" aria-label="'+esc(items.map(z=>fmt(z.start)+'–'+fmt(z.end)+' '+z.caption).join(' · '))+'">'+items.map(z=>'<span title="'+esc(fmt(z.start)+'–'+fmt(z.end)+' '+z.caption)+'" class="time-segment '+z.type+'" style="left:'+pct(z.start)+'%;width:'+(pct(z.end)-pct(z.start))+'%;background:'+colors[z.type]+'">'+(z.number||'')+'</span>').join('')+'</div><div class="timeline-key"><span><i style="background:#71877C"></i>이동·여유</span><span><i style="background:#E6E6DD"></i>대기·잔여</span>'+(r.path.some(x=>x.kind==='fixed')?'<span><i style="background:#98733D"></i>고정 일정</span>':'')+goalModes.map(g=>'<span><i style="background:'+lightColors[g]+'"></i>'+esc(MODES[g].label)+'</span>').join('')+'</div></div><div class="journey-map-shell"><div id="journeyMap" aria-label="촬영 순서 지도"></div><p id="journeyMapNotice" class="small" role="status" hidden></p><p class="small">번호: 방문 순서 · 점선: 지점 연결 (도로 상세 경로 아님)</p><div class="route-pin-list">'+r.path.map((x,i)=>'<span><i style="background:'+(x.kind==='fixed'?'#98733D':lightColors[x.mode])+'">'+(i+1)+'</i>'+esc(site(x.id).name)+(x.kind==='fixed'?' (고정)':'')+'</span>').join('')+'</div></div></div>';
 }
 function drawJourneyMap(r,options){
  if(journeyMap){try{journeyMap.remove()}catch{}journeyMap=null;}
  const el=$('journeyMap');if(!el||!r.path.length)return;
  if(typeof L==='undefined'){el.innerHTML='<p class="small">지도를 불러올 수 없습니다. 아래 촬영 순서 및 길찾기를 이용하세요.</p>';return;}
  try{
   journeyMap=L.map(el,{scrollWheelZoom:false,zoomControl:true,attributionControl:true});
   const notice=$('journeyMapNotice');L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:19,attribution:'&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>'}).on('tileerror',()=>{if(notice){notice.hidden=false;notice.textContent='지도 배경 일부를 불러올 수 없습니다. 위치 순서와 외부 길찾기는 계속 이용할 수 있습니다.'}}).addTo(journeyMap);
   const pts=[options.origin,...r.path.map(x=>x.id),options.destination].filter(Boolean).map(id=>site(id).camera);
   if(pts.length>1)L.polyline(pts,{color:'#315C48',weight:3,dashArray:'6 7',opacity:.9}).addTo(journeyMap);
   const grouped=new Map();r.path.forEach((x,i)=>{const arr=grouped.get(x.id)||[];arr.push({x,i});grouped.set(x.id,arr)});
   for(const [id,arr] of grouped){const label=arr.map(z=>z.i+1).join('·'),s=site(id),icon=L.divIcon({className:'journey-map-marker',html:'<span style="background:'+(arr[0].x.kind==='fixed'?'#98733D':lightColors[arr[0].x.mode])+'">'+label+'</span>',iconSize:[36,36],iconAnchor:[18,18]});L.marker(s.camera,{icon,title:s.name+' '+label}).addTo(journeyMap).bindPopup(esc(s.name)+' · '+arr.map(z=>fmt(z.x.start)+' '+esc(z.x.kind==='fixed'?'고정 '+z.x.label:MODES[z.x.mode].label)).join(' / '));}
   for(const [id,label] of [[options.origin,'출발'],[options.destination,'도착']])if(id&&!grouped.has(id))L.circleMarker(site(id).camera,{radius:7,color:'#29483A',fillOpacity:.9}).addTo(journeyMap).bindTooltip(label+' '+site(id).name);
   if(pts.every(v=>v[0]===pts[0][0]&&v[1]===pts[0][1]))journeyMap.setView(pts[0],15);else journeyMap.fitBounds(pts,{padding:[28,28],maxZoom:15,animate:false});
  }catch{el.innerHTML='<p class="small">지도 연결 실패 · 아래 길찾기에서 실제 위치를 확인하세요.</p>'}
 }
 function drawJourney(input){
  if(journeyMap){try{journeyMap.remove()}catch{}journeyMap=null;}const el=$('journeyResult'),proof=$('journeyEvidence');$('heroJourney').textContent='여행 지역과 목표를 선택해 여정 확인';fillJourneyLocations();$('journeyTransport').value=transport;$('journeyMargin').value=String(routeBuffer);
  const options=journeyOptions();if(!options||region==='전체'||!goalModes.length){el.innerHTML='<p class="empty">'+(!options?'방문 가능 시작·종료 시간을 확인하세요.':region==='전체'?'한 도시를 선택하면 촬영 순서를 계산합니다.':'촬영 목표를 하나 이상 선택하세요.')+'</p>';proof.innerHTML='';return;}
  const candidates=currentSites(),key=region+'|'+input.date+'|'+useShadow+'|'+goalModes.join(',');
  if(journeyPlansKey!==key){journeyPlansKey=key;journeyPlansCache=candidates.flatMap(s=>goalModes.map(g=>sitePlan(s,input.date,g,0,1439)));}
  const observedPlans=journeyPlansCache.filter(p=>observed(site(p.id))),transfer=transferFor();
  if($('tripMode').checked){drawFixedTrip(input,options,observedPlans,transfer);return;}
  if(!observedPlans.length){el.innerHTML='<div class="empty journey-empty"><h3>현재 조건의 촬영 후보가 없습니다</h3><p>'+(!data.answers.length?'정상 GenRank 답변이 아직 없습니다. 임의 추천을 표시하지 않습니다.':'이 지역·질문·측정 주에서 좌표가 연결된 실제 추천 장소가 없습니다.')+'</p><button type="button" class="secondary" data-open-plan>여행 조건 바꾸기</button><a class="source-link" href="#dataSection">API 자료 확인</a></div>';proof.innerHTML='';return;}
  const {current,bounded:best,unlimited}=journeyAlternatives(observedPlans,goalModes,input.start,input.end,transfer,options),shift=best.start-current.start,changed=best.count>current.count;
  const summaryFor=r=>'<div class="journey-score"><strong>'+r.count+'<small> / '+goalModes.length+'개 목표</small></strong><span>'+fmt(r.start)+'–'+fmt(r.end)+'</span></div><div class="goal-segments">'+goalModes.map(g=>'<span class="'+(r.missing.includes(g)?'unmet':'met')+'">'+esc(MODES[g].label)+'</span>').join('')+'</div>';
  const pathHTML=r=>r.path.map((x,i)=>{const s=site(x.id),prev=i?r.path[i-1].id:options.origin,source=firstSource(s);return '<article class="journey-stop"><div class="stop-number">'+(i+1)+'</div><img loading="lazy" src="'+esc(s.photo.src)+'" alt="'+esc(s.name)+' 공개 과거 사진"><div><time>'+fmt(x.start)+'–'+fmt(x.end)+'</time><h4>'+esc(s.name)+'</h4><span class="shot-mode">'+esc(MODES[x.mode].label)+'</span>'+(prev&&prev!==x.id?'<p class="small">'+esc(routeHint(prev,x.id))+'</p>':'')+'<p class="small">'+esc(sourceLabel(source))+' · '+links(source)+'</p><div class="stop-links"><a data-journey-site="'+esc(x.id)+'" data-journey-mode="'+esc(x.mode)+'" href="'+href('places/'+x.id+'/')+'">촬영 가이드</a><a href="'+esc(prev&&prev!==x.id?directionsURL([site(prev),s],transport):kakao(s))+'" target="_blank" rel="noopener">길찾기</a></div></div></article>'}).join('');
  const routeLink=r=>{const ids=[options.origin,...r.path.map(x=>x.id),options.destination].filter(Boolean).filter((x,i,a)=>i===0||x!==a[i-1]);return ids.length>1?'<a class="secondary" href="'+esc(directionsURL(ids.map(site),transport))+'" target="_blank" rel="noopener">전체 경로 지도</a>':'';};
  const tail=r=>options.destination&&r.path.length?'<p class="small">마지막 촬영 후 '+esc(site(options.destination).name)+' · '+esc(routeHint(r.path.at(-1).id,options.destination))+' · '+fmt(r.finish)+' 도착 예상</p>':'';
  const missing=r=>r.missing.length?'<p class="goal-warning">미달성: '+esc(r.missing.map(g=>MODES[g].label).join(', '))+' · 시간 또는 이동 조건을 조정해 보세요.</p>':'<p class="goal-success">선택한 촬영 목표를 모두 달성할 수 있는 예상 일정입니다.</p>';
  const actual=changed?best:current,limitText=shiftLimit===1439?'하루 전체':shiftLimit===0?'시간 고정':'앞뒤 '+shiftLimit+'분';$('heroJourney').textContent='현재 계획 · '+region+' · '+fmt(input.start)+'–'+fmt(input.end)+' · '+current.count+'/'+goalModes.length+'개 목표'+(changed?' → '+best.count+'개 가능':'')+' · 여정 보기';
  el.innerHTML='<div class="journey-header"><div><span class="small">'+esc(region)+' · '+esc(input.date)+' · 측정 '+esc(week())+'</span><h3>'+actual.count+'가지 빛을 한 번의 여행에</h3></div><span class="journey-duration">'+(input.end-input.start)+'분 체류</span></div><div class="journey-compare journey-alternatives"><div><h4>시간 고정</h4>'+summaryFor(current)+'</div><div class="journey-best"><h4>'+esc(limitText)+' · 추천</h4>'+summaryFor(actual)+'</div><div class="journey-unlimited"><h4>제한 없이 비교</h4>'+summaryFor(unlimited)+'<span class="small">'+(unlimited.start!==current.start?'시작 '+Math.abs(unlimited.start-current.start)+'분 '+(unlimited.start<current.start?'앞당김':'늦춤'):'현재 시간 유지')+'</span></div></div>'+missing(actual)+(unlimited.count>actual.count?'<p class="small limit-note">허용 범위를 넘기면 '+unlimited.count+'개 목표도 가능하나 추천에는 반영하지 않습니다. <a href="#journeyShift" data-open-plan>시간 변경 범위 조정</a></p>':'')+'<div id="journeyFinding" class="journey-finding"></div>'+timelineHTML(actual,options)+(changed?'<p class="shift-explain">체류 시간을 늘리지 않고 시작을 '+Math.abs(shift)+'분 '+(shift<0?'앞당기면':'늦추면')+' '+(best.count-current.count)+'개 목표를 추가할 수 있습니다.</p><button type="button" class="primary" id="applyJourney">추천 시간 적용</button><details><summary>내가 정한 시간의 일정 '+current.count+'개 보기</summary>'+pathHTML(current)+'</details>':'')+'<h4 class="journey-path-heading">'+(changed?'추천 시간의 촬영 순서':'촬영 순서')+'</h4>'+(actual.path.length?'<div class="route-actions"><button class="primary" type="button" id="saveJourney">이 여정 저장</button><button class="secondary" type="button" id="journeyCalendar">달력에 담기</button>'+routeLink(actual)+'<button type="button" class="secondary" id="shareJourney">조건 공유</button><a class="source-link" href="#savedSection">내 일정 보기</a></div><div id="journeyShare" hidden><label for="journeyShareURL">입력 조건과 비교 결과를 다시 열 수 있는 주소</label><input id="journeyShareURL" readonly value="'+esc(journeyShare(input))+'"></div>'+pathHTML(actual)+tail(actual):'<p class="empty">지정 조건으로 촬영할 수 있는 목표가 없습니다.</p>')+'<p class="small">목표당 '+options.visit+'분 촬영 · '+(transport==='foot'?'도보':'자동차')+' · 구간 여유 '+routeBuffer+'분 · 동일 목표는 한 번, 한 지점의 다른 빛은 별개 촬영으로 계산. 출발 및 도착 위치를 지정하면 이동도 포함합니다.</p>'+routeSource();
  drawJourneyMap(actual,options);if(changed)$('applyJourney').onclick=()=>{$('start').value=fmt(best.start);$('end').value=fmt(best.end);update({rememberPlan:true,journeyScroll:true})};
  if(actual.path.length){$('saveJourney').onclick=()=>{const ok=saveRoute(actual.path,input.date,null,options.visit);$('saveJourney').textContent=ok?'여정 저장 완료':'저장 실패 · 최대 24개 확인';if(ok){savedJourney={...journeyParams({...input,start:actual.start,end:actual.end}),region,mode,question,week:week(),useShadow,transport,routeBuffer,path:actual.path};try{localStorage.setItem('lightmap-saved-journey-v1',JSON.stringify(savedJourney))}catch{}drawReturnPlan();$('scheduleGroup').value=input.date+'|'+region;$('buffer').value=String(routeBuffer);$('scheduleTransport').value=transport;}};$('journeyCalendar').onclick=()=>exportCalendar(actual.path,input.date);$('shareJourney').onclick=()=>{$('journeyShare').hidden=false;const field=$('journeyShareURL');field.select?.();if(typeof navigator!=='undefined'&&navigator.clipboard?.writeText)navigator.clipboard.writeText(field.value).then(()=>{$('shareJourney').textContent='주소 복사됨'}).catch(()=>{});};}
  const evidence=journeyAnswerEvidence(data,journeyPlansCache,goalModes,input.start,input.end,transfer,options,question),selected=evidence.editions.find(e=>e.week===week()),examples=evidence.rows.filter(r=>r.week===week()&&r.count<goalModes.length).slice(0,3),total=evidence.mapped;
  const single=evidence.rows.filter(r=>r.week===week()),singleBest=single.length?Math.max(...single.map(r=>r.count)):null;
  const discovery=explainJourneyCase(observedPlans,goalModes,current,actual,transfer,options,single),sourceFor=id=>firstSource(site(id)),shorthand=shot=>esc(site(shot.id).name)+' '+fmt(shot.start)+'–'+fmt(shot.end);
  const why=f=>{const label=esc(MODES[f.goal].label),shot=f.shot?'<span class="reason-recovered"> 변경 후 '+shorthand(f.shot)+' 촬영 가능.</span>':'';
   if(f.kind==='after-end')return '<b>'+label+'</b> · 현재 종료 '+fmt(current.end)+'까지 단독 촬영도 불가. '+shorthand(f.earliest)+'에 촬영하고 '+fmt(f.earliestFinish)+'까지 이동·촬영을 마쳐야 합니다.'+shot;
   if(f.kind==='joint')return '<b>'+label+'</b> · '+shorthand(f.individual)+'에 단독 촬영은 가능하지만 현재 최대 목표 일정에는 미포함입니다.'+shot;
   return '<b>'+label+'</b> · 현재 시작 이후에도 개별 촬영·방문 제약을 충족하지 못했습니다.'+shot;
  };
  const answerLabel=discovery.answer?esc(discovery.answer.model)+' · '+esc(QUESTIONS.find(q=>q.slug===discovery.answer.slug)?.title||''):'연결된 답변 없음';
  const answerLink=discovery.answer?'<a class="source-link" href="'+esc(QUESTIONS.find(q=>q.slug===discovery.answer.slug)?.url)+'" target="_blank" rel="noopener">출처: GenRank.com 질문 · '+esc(QUESTIONS.find(q=>q.slug===discovery.answer.slug)?.title)+'</a>':'';
  const recovered=discovery.recovered.map(g=>MODES[g].label).join(' · ');
  if(selected?.mapped)$('journeyFinding').innerHTML='<div class="discovery-head"><span>이번 여행에서 발견한 사실</span><a href="#journeyEvidence">답변·시간 근거 보기</a></div><h4>'+(discovery.timeGain?'체류 시간 그대로 '+discovery.timeGain+'개 목표 추가':discovery.unionGain?'답변들을 합쳐 '+discovery.unionGain+'개 목표 추가':'현재 조건에서 '+current.count+'/'+goalModes.length+'개 목표 가능')+'</h4><p><b>'+selected.full+'/'+selected.mapped+'개 실제 AI 답변</b>이 지금 시간에 모든 목표를 충족합니다. 개별 답변 중 최선 '+(singleBest??'—')+'/'+goalModes.length+' → 후보 결합 '+current.count+'/'+goalModes.length+' → 시간 최적화 '+actual.count+'/'+goalModes.length+'.</p>'+(discovery.failures.length?'<div class="reason-line">'+why(discovery.failures[0])+'</div>':'')+'<small>같은 여행 조건 · 측정 '+esc(week())+' · '+answerLink+'</small>';
  const stage=(heading,r,meta,link)=>'<article class="case-stage"><div class="case-stage-head"><h4>'+heading+'</h4><b>'+r.count+'/'+goalModes.length+'</b></div><p class="small">'+meta+'</p><ol>'+r.path.map(x=>'<li><span class="case-time">'+fmt(x.start)+'–'+fmt(x.end)+'</span><div><a href="'+href('places/'+x.id+'/')+'">'+esc(site(x.id).name)+'</a><small>'+esc(MODES[x.mode].label)+' · '+links(sourceFor(x.id))+'</small></div></li>').join('')+'</ol>'+(r.missing.length?'<p class="case-missed">미포함: '+esc(r.missing.map(g=>MODES[g].label).join(' · '))+'</p>':'<p class="case-ok">모든 목표 충족</p>')+link+'</article>';
  const concrete=discovery.solo?'<section class="discovery-case"><h3>실제 답변 한 건에서 시작한 비교</h3><p class="small">'+esc(input.date)+' · '+esc(region)+' · 측정 '+esc(week())+' · 자동차/도보, 촬영 및 방문 제약은 동일 · 선택 주 연결 답변 '+discovery.checkedAnswers+'건 중 최선(동점은 모델·질문 이름 순)</p><div class="case-stages">'+stage('개별 AI 답변',discovery.solo,answerLabel+' · 관측 후보 '+discovery.answer.matched.length+'곳',answerLink)+stage('후보 결합 · 같은 시간',current,'동일 '+fmt(current.start)+'–'+fmt(current.end)+' · '+new Set(observedPlans.map(p=>p.id)).size+'곳','')+stage('후보 동일 · 시간 조정',actual,fmt(actual.start)+'–'+fmt(actual.end)+' · '+(actual.start!==current.start?'시작 '+Math.abs(discovery.shift)+'분 '+(discovery.shift<0?'앞당김':'늦춤'):'변경 없음'),'')+'</div>'+(discovery.failures.length?'<h4>원래 시간에서 놓치는 목표</h4><ul class="case-reasons">'+discovery.failures.map(f=>'<li>'+why(f)+'</li>').join('')+'</ul>':'')+'<p class="small">후보 결합 효과 '+(discovery.unionGain>=0?'+':'')+discovery.unionGain+'개 · 시간 조정 효과 '+(discovery.timeGain>=0?'+':'')+discovery.timeGain+'개. 계산된 예상 일정으로 실제 방문 성공률이나 답변 자체의 오류율은 아닙니다.</p></section>':'';
  const row=r=>'<div class="journey-week"><button class="week-date" data-week="'+esc(r.week)+'" '+(r.collected?'':'disabled')+'>'+esc(r.week)+'</button><div class="journey-week-bar" aria-label="'+r.full+'개 전체 달성, '+r.partial+'개 일부, '+r.none+'개 불가능">'+(r.mapped?'<i class="full" style="width:'+100*r.full/r.mapped+'%"></i><i class="partial" style="width:'+100*r.partial/r.mapped+'%"></i><i class="none" style="width:'+100*r.none/r.mapped+'%"></i>':'<span>'+(!r.collected?'미수집':'연결 답변 없음')+'</span>')+'</div><b>'+(r.mapped?r.full+'/'+r.mapped:'—')+'</b></div>';
  const comparable=singleBest===null?'':'<div class="evidence-comparison"><div><span>개별 답변 중 최선</span><b>'+singleBest+'/'+goalModes.length+'</b></div><div><span>후보 합치기 · 시간 고정</span><b>'+current.count+'/'+goalModes.length+'</b></div><div><span>동일 후보 · 시간 최적화</span><b>'+actual.count+'/'+goalModes.length+'</b></div></div><p class="small">개별 답변과 결합 후보에는 동일한 방문일·원래 시간·이동·촬영 제약을 적용합니다. 마지막 단계만 같은 후보로 허용 범위 내 시간 이동을 허용합니다. 모델별 답변 품질이나 실제 촬영 성공률 비교가 아닙니다.</p>';
  proof.innerHTML='<h3>AI 답변만 따랐어도 촬영 목표를 달성할까?</h3>'+comparable+concrete+ '<p class="small">'+esc(region)+' · '+esc(input.date)+' '+fmt(input.start)+'–'+fmt(input.end)+' · 동일한 목표 '+goalModes.length+'개, 이동·출발/도착 조건을 고정해 실제 답변별로 재계산.</p>'+(total?'<div class="evidence-lead"><strong>'+evidence.full+'/'+total+'건</strong><span>수집된 '+evidence.editions.filter(r=>r.mapped).length+'주 중 지역 연결 답변에서 모든 촬영 목표를 달성할 수 있었습니다. '+evidence.none+'건은 한 가지 목표도 충족하지 못했습니다.</span></div>':'<p class="empty">좌표 연결 답변이 없어 아직 비교할 수 없습니다.</p>')+(selected?.mapped?'<p>선택 주 '+esc(selected.week)+': 전체 달성 '+selected.full+'건 · 일부 달성 '+selected.partial+'건 · 미달성 '+selected.none+'건 / '+selected.mapped+'건</p>':'')+'<div class="journey-legend"><span><i class="full"></i>전체 달성</span><span><i class="partial"></i>일부 달성</span><span><i class="none"></i>달성 없음</span></div>'+evidence.editions.slice(0,6).map(row).join('')+(evidence.editions.length>6?'<details><summary>이전 측정 주 더 보기</summary>'+evidence.editions.slice(6).map(row).join('')+'</details>':'')+(examples.length?'<details><summary>선택 주의 실제 답변 사례</summary>'+examples.map(a=>'<p><b>'+esc(a.model)+'</b> · '+esc(a.week)+' · '+a.count+'/'+goalModes.length+'개 목표<br><small>언급된 연결 지점: '+esc(a.matched.map(id=>site(id).name).join(', '))+' · 미달성: '+esc(a.missing.map(g=>MODES[g].label).join(', '))+'</small> · <a href="'+esc(QUESTIONS.find(q=>q.slug===a.slug).url)+'" target="_blank" rel="noopener">GenRank 질문 원문</a></p>').join('')+'</details>':'')+'<p class="small">분모는 해당 지역에 연결된 정상 모델·질문·측정 주별 답변입니다. 검토한 촬영 지점만 평가하며, 실제 촬영 성공률이나 AI 응답 전체의 오류율이 아닙니다. 미수집은 0으로 계산하지 않습니다.</p><p class="small">출처: '+QUESTIONS.filter(q=>question==='all'||q.slug===question).map(q=>'<a href="'+esc(q.url)+'" target="_blank" rel="noopener">'+esc(q.title)+'</a>').join(' · ')+'</p>';
 }
 function makeModes(){$('modes').innerHTML=Object.entries(MODES).map(([k,m])=>'<button type="button" data-mode="'+k+'" class="mode" aria-pressed="'+(mode===k)+'"><span class="mode-icon" aria-hidden="true">'+({front:'☀',side:'◐',silhouette:'◒',blue:'☾'}[k])+'</span>'+'<span class="mode-text"><strong>'+esc(m.label)+'</strong><small>'+({front:'해를 등지고',side:'옆에서 드는 빛',silhouette:'해를 바라보며',blue:'해 뜨기 전·진 뒤'}[k])+'</small></span></button>').join('')}
 function readInputs(){
  const date=$('date').value,start=num($('start').value),end=num($('end').value);if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||!Number.isFinite(localDate(date).getTime())||!Number.isInteger(start)||!Number.isInteger(end)||start<0||end>1439||end-start<5){$('fieldError').textContent='날짜와 시작·종료 시간을 확인하세요. 최소 5분 이상 설정해야 합니다. 기존 계산 결과는 변경하지 않았습니다.';$('planDetails').open=true;return null}
  $('fieldError').textContent='';region=$('city').value;question=$('question').value;selectedWeek=$('measurementWeek').value||'latest';return {date,start,end};
 }
 function update({scroll=false,journeyScroll=false,keep=false,rememberPlan=false}={}){
  const input=readInputs();if(!input)return;fillJourneyLocations();activeMinute=null;$('planSummary').textContent=region+' · '+input.date+' · '+fmt(input.start)+'–'+fmt(input.end)+' · '+goalModes.length+'가지 빛'+($('tripMode').checked?' · 고정 일정 '+readAnchors().length+'개':'');
  scoped=scopedEvidence(data,question,week());syncQuick(input);drawEvidence();drawJourneySources();drawJourney(input);if(rememberPlan)remember(input);
  const allPlans=currentSites().map(s=>sitePlan(s,input.date,mode,input.start,input.end));
  plans=allPlans.filter(p=>observed(site(p.id))).sort((a,b)=>Number(!!b.best&&observed(site(b.id)))-Number(!!a.best&&observed(site(a.id)))||Number(!!b.best)-Number(!!a.best)||(b.best?.best.score||0)-(a.best?.best.score||0));
  const shown=plans.filter(p=>observed(site(p.id))),eligible=shown.filter(p=>p.best);
  $('resultTitle').textContent=region+' · '+MODES[mode].label;
  $('resultSub').textContent=shown.length?input.date+' '+fmt(input.start)+'–'+fmt(input.end)+' · '+eligible.length+'곳 / 관측 후보 '+shown.length+'곳에서 빛 조건 일치 · 측정 '+week():(data.records?'이 질문·측정 주·지역에서 연결된 촬영 후보 없음':'실제 API 응답을 받은 뒤 추천 결과를 계산합니다.');
  $('results').innerHTML=plans.length?plans.map((p,i)=>{
   const s=site(p.id),e=firstSource(s),b=p.best,active=!!e&&!!b;
   return '<article class="card-result '+(active?'':'inactive')+'"><div class="card-photo"><img loading="lazy" alt="'+esc(s.name)+' 공개 촬영 사례" src="'+esc(s.photo.src)+'"><span class="location-tag">'+(i+1)+' · '+esc(s.city)+'</span></div><div class="card-body"><span class="match-tag '+(active?'':'no')+'">'+(e?b?'현재 시간에 가능':p.possible?'다른 시간에 가능':'오늘 조건 없음':'API 관측 미확인')+'</span><h3>'+esc(s.name)+'</h3><div class="time-big">'+(b?fmt(b.start)+'–'+fmt(b.end):p.possible?fmt(p.possible.start)+'–'+fmt(p.possible.end):'적합 시간 없음')+'</div><p class="small">'+(b?'추천 시각 '+fmt(b.best.minute)+' · ':p.possible?'현재 시간대 밖 · ':'오늘 해당 빛 조건 없음 · ')+compassName(p.view)+'쪽 '+Math.round(p.view)+'°</p><p class="small shadow-inline">'+esc(shadowLabel(p))+'</p><div class="small card-source">'+esc(sourceLabel(e))+' · '+links(e)+'</div><div class="card-foot"><button type="button" class="secondary map-pick" data-map-select="'+esc(s.id)+'">지도에서 보기</button><a class="secondary" data-select="'+esc(s.id)+'" href="'+href('places/'+s.id+'/')+'">촬영 가이드</a></div></div></article>';
  }).join(''):'<p class="empty">'+(data.records?'실제 답변에 언급된 장소 중 이 지역에서 촬영 좌표가 연결된 지점이 없습니다.':'API 수집 전에는 임의의 명소·언급 수·추천 결과를 표시하지 않습니다.')+'</p>';
  const answerRows=scoped.answers,mapped=new Set(shown.map(p=>p.id)),ok=new Set(eligible.map(p=>p.id));
  const matched=answerRows.filter(a=>a.ids.some(id=>mapped.has(id))),feasible=matched.filter(a=>a.ids.some(id=>ok.has(id)));
  $('finding').innerHTML=shown.length?'<div class="finding-head"><div><h3>내 시간에 찍을 수 있는 곳</h3><p class="small">실제 AI 추천 명소 × 공개 촬영 위치</p></div><div class="finding-count"><strong>'+eligible.length+'</strong><span> / '+shown.length+'곳</span></div></div><div class="comparison-bar"><div class="bar-track" role="img" aria-label="관측 후보 '+shown.length+'곳 중 '+eligible.length+'곳 적합"><div class="bar-fill" style="width:'+(shown.length?100*eligible.length/shown.length:0)+'%"></div></div></div>'+(matched.length?'<p><b>동일 측정 주 실제 AI 답변 '+matched.length+'건 중 '+feasible.length+'건</b>에서 적합한 촬영 지점이 하나 이상 언급됐습니다.</p><p class="small">검토된 지점이 언급된 정상 답변만 분모로 집계 · 질문별 응답 단위 · 지도 전체나 실제 촬영 성공률이 아님.</p>':'<p class="small">답변 단위의 비교는 API 원본 응답과 이 지역·질문에 해당하는 장소가 확보되면 표시됩니다.</p>'):'<h3>AI 추천과 실제 촬영 시간 비교</h3><p class="small">촬영 좌표가 연결된 실제 정상 답변이 있어야 비교를 제공합니다.</p>';
  if($('tripMode').checked){$('optimization').innerHTML='<p class="small">개별 장소의 빛 조건만 보는 탐색입니다. 예약·이동을 포함한 전체 계획은 <a class="source-link" href="#journeySection">내 촬영 여정</a>에서 확인하세요.</p>';$('routeInsight').innerHTML='';$('routeInsight').hidden=true;}else{drawOptimization(input,shown,answerRows);drawRouteInsight(input,shown);}drawWeeklyOpportunity(allPlans,input);
  if(!keep||!selected||!plans.some(p=>p.id===selected)&&selected!==BOOT.selected)selected=eligible[0]?.id||plans[0]?.id||null;
  drawDetail();drawExplore();renderStatus();drawSaved();if(journeyScroll)$('journeySection').scrollIntoView({behavior:'smooth',block:'start'});else if(scroll)$('resultSection').scrollIntoView({behavior:'smooth',block:'start'});
 }
 function drawOptimization(input,shown,answers){
  const el=$('optimization'),q=QUESTIONS.find(q=>q.slug===question);
  if(!shown.length){el.innerHTML='<div class="insight-title"><h3>추천 시간 재설계</h3></div><p class="empty">'+(data.records?'이 질문·지역 조합에서 관측된 촬영 지점이 없습니다. 다른 질문이나 지역을 선택하세요.':'실제 API 응답 수집 전에는 시간 최적화를 제공하지 않습니다.')+'</p>';return}
  const opt=optimizeWindow(shown,input.start,input.end,answers),{current,best,shift,gained,lost}=opt;
  const diff=best.count-current.count,answerDiff=best.answers-current.answers;
  const answerBreakdown=QUESTIONS.filter(q=>question==='all'||q.slug===question).map(q=>{const rows=answers.filter(a=>a.slug===q.slug);return {q,total:rows.length,now:coverage(current.ids,rows).count,then:coverage(best.ids,rows).count}});
  const moved=Math.abs(shift),shiftText=(moved>=60?Math.floor(moved/60)+'시간 ':'')+(moved%60?moved%60+'분':'');
  const pos=x=>x/1439*100, segment=(a,b,cls)=>'<span class="'+cls+'" style="left:'+pos(a)+'%;width:'+Math.max(.35,pos(b)-pos(a))+'%"></span>';
  const chart=shown.map(p=>'<div class="day-row"><a data-select="'+esc(p.id)+'" href="'+href('places/'+p.id+'/')+'">'+esc(site(p.id).name)+'</a><div class="day-track" aria-label="'+esc(site(p.id).name)+' 하루 조건 일치: '+(p.windows.map(w=>fmt(w.start)+'–'+fmt(w.end)).join(', ')||'없음')+'">'+p.windows.map(w=>segment(w.start,w.end,'light-seg')).join('')+segment(input.start,input.end,'current-seg')+(shift?segment(best.start,best.end,'suggest-seg'):'')+'</div><span class="day-state">'+(current.ids.includes(p.id)?'가능':best.ids.includes(p.id)?'새로 가능':'불일치')+'</span></div>').join('');
  const modeChoices=Object.keys(MODES).filter(m=>m!==mode).map(m=>({mode:m,ids:shown.filter(p=>sitePlan(site(p.id),input.date,m,input.start,input.end).best).map(p=>p.id)})).sort((a,b)=>b.ids.length-a.ids.length);
  const alt=modeChoices[0],canShift=shift&&(diff>0||answerDiff>0);
  el.innerHTML='<div class="insight-top"><div><h3>같은 여행 시간, 더 많은 촬영 기회</h3><p class="small">'+esc(q?.title||'세 질문')+' · '+('실제 API 응답과 공개 사진 위치 · '+esc(week()))+' · '+esc(input.date)+'</p></div></div>'+
   '<div class="shift-comparison"><div><span class="small">지금 선택</span><strong>'+fmt(input.start)+'–'+fmt(input.end)+'</strong><b>'+current.count+'곳</b></div><div><span class="small">'+(canShift?'빛을 위한 시간 이동':'현재 시간대 유지')+'</span><strong>'+fmt(best.start)+'–'+fmt(best.end)+'</strong><b>'+best.count+'곳'+(diff>0?'<span> +'+diff+'</span>':'')+'</b></div></div>'+
   (canShift?'<p><strong>'+shiftText+(shift<0?' 앞당기면':' 늦추면')+'</strong> 같은 체류 시간에 '+(gained.length?esc(gained.map(x=>site(x).name).join(', '))+' 촬영 조건이 새로 맞습니다.':'더 많은 AI 답변에서 적합 지점을 찾을 수 있습니다.')+(lost.length?' 기존에 가능했던 '+esc(lost.map(x=>site(x).name).join(', '))+'는 제외됩니다.':'')+'</p><button class="primary" data-apply-start="'+best.start+'" data-apply-end="'+best.end+'">이 시간대로 변경</button>':'<p class="small">현재 날짜·사진 유형에서 동일 길이의 시간대를 전 분 단위로 비교한 결과, 더 나은 후보 수를 만드는 이동은 없습니다.</p>')+
   (alt.ids.length>current.count?'<div class="alt-mode"><span>시간을 바꾸기 어렵다면 <b>'+esc(MODES[alt.mode].label)+'</b>로 바꾸면 '+alt.ids.length+'곳이 가능해요.</span><button class="secondary" data-mode="'+alt.mode+'">사진 유형 변경</button></div>':'')+
   '<details class="analysis-details"><summary>하루 빛 시간표와 답변별 근거</summary><div class="day-chart"><div class="day-key"><span><i class="key-light"></i>빛 조건</span><span><i class="key-current"></i>내 시간</span>'+(canShift?'<span><i class="key-shift"></i>새 시간</span>':'')+'</div><div class="day-axis"><span></span><div><span>00시</span><span>06시</span><span>12시</span><span>18시</span><span>24시</span></div><span></span></div>'+chart+'</div><p class="small">각 장소에서 최소 5개의 연속 1분 관측이 맞는지 비교합니다. 후보 수는 한 번의 여행에 모두 방문할 수 있다는 뜻이 아닙니다. 날씨·현장 시야는 별도입니다.</p>'+
   (answers.length?'<div class="answer-impact"><b>조건이 맞는 지점이 포함된 실제 AI 답변</b><div class="answer-grid"><span>질문</span><span>내 시간</span><span>변경 후</span>'+answerBreakdown.map(x=>'<a href="'+esc(x.q.url)+'" target="_blank" rel="noopener">'+esc(x.q.title)+'</a><b>'+(x.total?x.now+'/'+x.total:'미수집')+'</b><b>'+(x.total?x.then+'/'+x.total:'미수집')+'</b>').join('')+'</div><p class="small">각 질문의 선택 측정 주 정상 응답 전체를 분모로 계산. 여러 적합 지점을 언급해도 답변 한 건으로 집계합니다.</p></div>':'')+
   '</details>'+
   (region!=='전체'&&current.count?'<button class="secondary auto-plan" id="autoPlan">선택 시간 내 촬영 일정 제안</button><div id="autoSuggestion"></div>':'');
  const auto=$('autoPlan');if(auto)auto.onclick=()=>{const box=$('autoSuggestion'),route=itinerary(shown.filter(p=>p.best),transferFor(),15);box.innerHTML=route.length?'<div class="route-preview"><h4>빛 조건으로 구성한 방문 순서</h4>'+routeRows(route)+'<p class="small">촬영 15분 + '+(transport==='foot'?'도보':'자동차')+' 이동시간·추가 여유 '+routeBuffer+'분.</p>'+routeSource()+'<button class="primary" id="saveAuto">이 일정 담기</button></div>':'<p class="empty">15분 촬영할 수 있는 구간이 없어요. 시간이나 사진 유형을 변경해 보세요.</p>';if(route.length)$('saveAuto').onclick=()=>{const ok=saveRoute(route,input.date,mode);$('saveAuto').textContent=ok?'일정에 저장됨':'저장 실패 · 최대 24개 확인';if(ok)$('savedSection').scrollIntoView({behavior:'smooth'});};};

 }
 function drawConnectionProof(){
  const el=$('connectionProof'),checked=data.checkedAt?new Date(data.checkedAt).toLocaleString('ko-KR',{timeZone:'Asia/Seoul'}):null;
  el.innerHTML='<details><summary>서버 API 호출 및 보존 기록</summary><p class="small">출처: <a href="https://www.genrank.com/data/api" target="_blank" rel="noopener">GenRank.com 공식 API</a> · '+(checked?'서버 확인 '+esc(checked)+' (KST)':'현재 서버 확인 전')+'</p><p class="small">최신 완료 측정 주 '+esc(data.checkedWeek||data.latest||'미확인')+' · '+(Number.isInteger(data.received)?'최근 원본 응답 수신 '+data.received+'개 질문':'현재 요청 수신 기록 없음')+' · '+(data.latestFetchedAt?'보존 응답 수집 '+esc(new Date(data.latestFetchedAt).toLocaleString('ko-KR',{timeZone:'Asia/Seoul'}))+' (KST)':'보존 응답 없음')+'</p><p class="small">GET /api/v2/runs · GET /api/v2/questions/{slug}/results?language=ko&amp;week=YYYY-MM-DD</p><p class="small">6시간 서버 캐시 사용. 완료 주 API 원본 재검증 실패 시 마지막 확인 자료와 오류를 구분합니다.</p><a class="source-link" href="/api/data" target="_blank" rel="noopener">현재 서버 JSON 응답 확인</a></details>';
 }
 function drawWeeklyOpportunity(allPlans,input){
  const el=$('weeklyOpportunity'),series=weeklyOpportunities(data,allPlans,question),focus=series.find(x=>x.week===week());
  if(!data.records){el.innerHTML='';return}
  const measured=series.filter(x=>x.mapped>0),title=region+' · '+MODES[mode].label;
  const current=focus&&focus.mapped>0?focus:null;
  const row=x=>'<div class="week-op-row"><button type="button" data-week="'+esc(x.week)+'" class="week-date '+(week()===x.week?'active':'')+'" '+(x.collected?'':'disabled')+'>'+esc(x.week)+'</button><div class="week-op-track" aria-label="'+(x.rate===null?'비교 불가':Math.round(x.rate*100)+'%')+'">'+(x.rate===null?'<span class="week-missing">'+(x.collected?'지역 연결 답변 없음':'미수집')+'</span>':'<i style="width:'+Math.round(x.rate*100)+'%"></i>')+'</div><b>'+(x.rate===null?'—':x.feasible+'/'+x.mapped+'건')+'</b><span class="small">'+x.collected+'/'+x.expected+' 질문</span></div>';
  el.innerHTML='<h3>같은 여행 조건, 과거 AI 답변에서도 통할까?</h3><p class="small">'+esc(title)+' · '+esc(input.date)+' '+fmt(input.start)+'–'+fmt(input.end)+' / 촬영 조건을 고정하고 측정 주만 바꾼 비교</p>'+
   (current?'<p class="weekly-lead"><strong>'+current.feasible+'/'+current.mapped+'건</strong> · 선택 주의 지역 연결 정상 답변 중 적합 지점이 포함된 답변. 관측 후보 '+current.observed.length+'곳 중 '+current.possible.length+'곳.</p>':'<p class="small">선택한 측정 주에는 이 지역의 연결된 답변이 없어 비교할 수 없습니다.</p>')+
   '<div class="week-op-chart">'+series.slice(0,6).map(row).join('')+'</div>'+(series.length>6?'<details><summary>이전 '+(series.length-6)+'개 측정 주 더 보기</summary><div class="week-op-chart">'+series.slice(6).map(row).join('')+'</div></details>':'')+
   '<p class="small">출처: '+QUESTIONS.filter(q=>question==='all'||question===q.slug).map(q=>'<a class="source-link" href="'+esc(q.url)+'" target="_blank" rel="noopener">'+esc(q.title)+'</a>').join(' · ')+' · 관측된 '+measured.length+'개 주의 답변 단위 비교이며 모델과 방법론은 주마다 다를 수 있습니다. 미수집은 0이 아닙니다. 주 날짜를 누르면 실제 해당 주 후보로 전환됩니다.</p>';
 }
 function saveRoute(route,date,routeMode,visit=15){
  if(saved.length+route.filter(x=>!saved.some(z=>z.id===x.id&&z.date===date&&z.mode===(routeMode||x.mode))).length>24)return false;
  for(const x of route){const shot={id:x.id,date,mode:routeMode||x.mode,start:x.start,end:x.end,visit};const i=saved.findIndex(z=>z.id===shot.id&&z.date===shot.date&&z.mode===shot.mode);if(i>=0)saved[i]=shot;else if(saved.length<24)saved.push(shot)}
  const ok=persist();drawSaved();$('schedule').innerHTML='';return ok;
 }
 function drawRouteInsight(input,shown){
  const el=$('routeInsight');if(!shown.length){el.innerHTML='';el.hidden=true;return}el.hidden=false;
  const answers=answerImpact(scoped.answers,shown.map(p=>p.id),shown.filter(p=>p.best).map(p=>p.id)),missed=answers.filter(a=>!a.possible.length);
  const example=missed[0];
  const evidence=example?'<details class="missed-proof"><summary>왜 AI 추천과 다른 결과가 나왔을까? 실제 답변 사례</summary><p>'+esc(example.model)+' · '+esc(QUESTIONS.find(q=>q.slug===example.slug)?.title)+' · '+esc(example.week)+'</p><p>답변에서 언급된 이 지역의 연결 장소: <b>'+esc((example.names||[]).filter(n=>example.matched.includes(matchSite(n))).join(', ')||example.matched.map(id=>site(id).entity).join(', '))+'</b>. 현재 지정한 시간·빛에서는 해당 촬영 위치에 5분 연속 일치 구간이 없습니다.</p><a class="source-link" href="'+esc(QUESTIONS.find(q=>q.slug===example.slug)?.url)+'" target="_blank" rel="noopener">출처: GenRank.com · '+esc(QUESTIONS.find(q=>q.slug===example.slug)?.title)+'</a></details>':'';
  const finding='<div class="route-lead"><div><h3>AI 추천, 내 여행에서는 얼마나 가능할까?</h3><p><b>'+missed.length+'/'+answers.length+'건</b>의 지역 연결 답변에서 현재 시간·빛 조건에 맞는 촬영 지점이 하나도 없습니다.</p></div><span class="small">측정 '+esc(week())+' · 검토 지점 한정<br><a href="'+esc(QUESTIONS.find(q=>q.slug===(example?.slug||answers[0]?.slug))?.url||QUESTIONS[0].url)+'" class="source-link" target="_blank" rel="noopener">출처: GenRank.com</a></span></div>'+evidence;
  if(region==='전체'){el.innerHTML=finding+'<p class="small">여러 도시 간 이동은 계산하지 않습니다. 도시 하나를 선택하면 시간표를 제안합니다.</p>';return}
  const routes=optimizeVisitWindow(shown,input.start,input.end,transferFor(),15),now=routes.current,best=routes.best,improved=best.path.length>now.path.length;

  el.innerHTML=finding+'<div class="route-controls"><h4>같은 체류 시간에 담을 수 있는 예상 일정</h4><label for="routeBuffer">추가 여유 (분)<input id="routeBuffer" type="number" min="0" max="120" value="'+routeBuffer+'"></label><label for="routeTransport">이동 수단<select id="routeTransport"><option value="car" '+(transport==='car'?'selected':'')+'>자동차</option><option value="foot" '+(transport==='foot'?'selected':'')+'>도보</option></select></label></div><div class="route-compare"><div><span class="small">현재 '+fmt(now.start)+'–'+fmt(now.end)+'</span><strong>'+now.path.length+'<small>곳 방문</small></strong></div><div><span class="small">'+(improved?'최적 시간 ':'현재 시간 유지 ')+fmt(best.start)+'–'+fmt(best.end)+'</span><strong>'+best.path.length+'<small>곳 방문</small></strong></div></div>'+
   (best.path.length?'<div class="route-preview">'+routeRows(best.path)+'</div><div class="route-actions">'+(improved?'<button class="primary" data-apply-start="'+best.start+'" data-apply-end="'+best.end+'">촬영 시간 변경</button>':'')+'<button id="saveBestRoute" class="'+(improved?'secondary':'primary')+'">이 일정 담기</button>'+(best.path.length>1?'<a class="source-link" href="'+esc(directionsURL(best.path.map(x=>site(x.id)),transport))+'" target="_blank" rel="noopener">전체 경로 지도</a>':'')+'<a class="source-link" href="#savedSection">내 일정 보기</a></div>':'<p class="small">15분 촬영 구간을 확보할 수 없습니다. 시간이나 빛 종류를 변경해 보세요.</p>')+
   '<p class="small">지점당 촬영 15분, '+(transport==='foot'?'도보':'자동차')+' 도로망 시간과 구간당 추가 여유 '+routeBuffer+'분으로 모든 시작 분을 비교합니다.</p>'+routeSource();
  $('routeBuffer').addEventListener('change',()=>{routeBuffer=marginValue($('routeBuffer').value);$('buffer').value=String(routeBuffer);if($('autoSuggestion'))$('autoSuggestion').innerHTML='';drawRouteInsight(input,shown);drawJourney(input);});
  $('routeTransport').value=transport;$('routeTransport').onchange=()=>{transport=$('routeTransport').value==='foot'?'foot':'car';$('scheduleTransport').value=transport;if($('autoSuggestion'))$('autoSuggestion').innerHTML='';drawRouteInsight(input,shown);drawJourney(input);};
  if(best.path.length)$('saveBestRoute').onclick=()=>{const ok=saveRoute(best.path,input.date,mode);$('saveBestRoute').textContent=ok?'일정에 저장됨':'저장 실패 · 최대 24개 확인';if(ok){$('scheduleGroup').value=input.date+'|'+region;$('buffer').value=String(routeBuffer);makeSchedule();}};
 }
 function historyHTML(ev){
  if(!data.records)return '<p class="empty">과거 측정 주는 실제 GenRank API 수집 후 표시됩니다.</p>';
  const qs=QUESTIONS.filter(q=>question==='all'||q.slug===question),weeks=data.measurementWeeks||[...new Set(data.sites.flatMap(s=>s.weekly.map(w=>w.week)))];
  return qs.map(q=>{const hist=weeklySeries(ev.weekly,q.slug,weeks).slice(0,26);return '<div class="history-question"><h4><a class="source-link" href="'+esc(q.url)+'" target="_blank" rel="noopener">'+esc(q.title)+'</a></h4>'+(hist.length?hist.map(w=>'<div class="history-row"><time>'+esc(w.week)+'</time><span class="history-track">'+(w.rate===null?'':'<i style="width:'+100*w.rate+'%"></i>')+'</span><b>'+(w.record?(w.record.trials?esc(w.record.mentions+'/'+w.record.trials)+'건':'정상 응답 없음'):(data.unavailable||[]).some(x=>x.week===w.week&&x.slug===q.slug)?'API 미제공':'미수집')+'</b></div>').join(''):'<p class="small">아직 받은 측정 주가 없습니다.</p>')+'</div>'}).join('')+'<p class="small">각 주의 정상 응답 대비 언급 비율입니다. 미수집·API 미제공은 0이 아니며, 서로 다른 주의 모델 수나 측정 방식은 달라질 수 있습니다.</p>';
 }
 function canvasCtx(el,w,h){const ratio=Math.min(devicePixelRatio||1,2);el.width=w*ratio;el.height=h*ratio;el.style.aspectRatio=w+'/'+h;const c=el.getContext('2d');c.scale(ratio,ratio);return c;}
 function drawCompass(p,sun){
  const c=canvasCtx($('compass'),300,300), x=150,y=150,r=110;
  c.fillStyle='#eff1e9';c.beginPath();c.arc(x,y,r,0,Math.PI*2);c.fill();c.strokeStyle='#b6c2b2';c.lineWidth=1;c.stroke();
  c.font='600 13px system-ui';c.textAlign='center';c.textBaseline='middle';c.fillStyle='#43584a';
  const pos=(a,d)=>[x+Math.sin(a*Math.PI/180)*d,y-Math.cos(a*Math.PI/180)*d];
  for(let a=0;a<360;a+=15){const u=pos(a,r-7),v=pos(a,r);c.beginPath();c.moveTo(...u);c.lineTo(...v);c.stroke();}[[0,'북'],[90,'동'],[180,'남'],[270,'서']].forEach(([a,t])=>c.fillText(t,...pos(a,r+16)));
  const z=pos(p.view,r-19);c.strokeStyle='#2f5b48';c.lineWidth=4;c.beginPath();c.moveTo(x,y);c.lineTo(...z);c.stroke();c.fillStyle='#2f5b48';c.beginPath();c.moveTo(...z);const tail=pos(p.view,r-36),perp=[Math.cos(p.view*Math.PI/180)*8,Math.sin(p.view*Math.PI/180)*8];c.lineTo(tail[0]+perp[0],tail[1]+perp[1]);c.lineTo(tail[0]-perp[0],tail[1]-perp[1]);c.closePath();c.fill();
  const sp=pos(sun.az,r-32);c.strokeStyle='#c58c2b';c.lineWidth=2.5;c.setLineDash([5,5]);c.beginPath();c.moveTo(x,y);c.lineTo(...sp);c.stroke();c.setLineDash([]);
  c.fillStyle='#2f5b48';c.beginPath();c.arc(x,y,7,0,Math.PI*2);c.fill();
  const sunpos=pos(sun.az,r-29);c.fillStyle='#e9a943';c.beginPath();c.arc(...sunpos,10,0,Math.PI*2);c.fill();
  c.font='700 11px system-ui';c.fillStyle='#2f5b48';c.fillText('촬영 위치',150,174);
 }
 function drawLightPreview(p,sun){
  const kind=directionStyle(p.view,sun),c=canvasCtx($('lightPreview'),420,220),dark=['blue','night'].includes(kind.kind);
  c.fillStyle=dark?'#273f57':kind.kind==='back'?'#f3c889':'#b8d9e2';c.fillRect(0,0,420,146);
  c.fillStyle=dark?'#253c36':'#c2c5a5';c.fillRect(0,146,420,74);
  const poly=(points,color)=>{c.fillStyle=color;c.beginPath();points.forEach(([x,y],i)=>i?c.lineTo(x,y):c.moveTo(x,y));c.closePath();c.fill()};
  const rel=(kind.angle>180?kind.angle-360:kind.angle),visible=Math.abs(rel)<90&&sun.alt>=0;
  if(visible){c.fillStyle='#fff1b0';c.beginPath();c.arc(210+rel*1.8,Math.max(18,133-sun.alt*1.5),15,0,Math.PI*2);c.fill()}
  const front=dark?'#70859b':kind.kind==='back'?'#37413d':kind.kind==='front'?'#efd2a1':rel>0?'#aa9879':'#e8c58c';
  const side=dark?'#435b70':kind.kind==='back'?'#424b3f':kind.kind==='front'?'#bda17a':rel>0?'#eec789':'#8a806a';
  if(!dark){const x=rel>0?-45:45;poly([[140,175],[260,175],[260+x,205],[140+x,205]],'rgba(39,52,42,.20)')}
  poly([[140,88],[236,88],[236,175],[140,175]],front);poly([[236,88],[286,62],[286,149],[236,175]],side);poly([[140,88],[190,62],[286,62],[236,88]],dark?'#5f7487':'#d9c296');
  c.fillStyle=dark?'#a7bdd0':kind.kind==='back'?'#222d2b':'#4d5a54';c.fillRect(179,124,22,51);
  c.fillStyle=dark?'#c2d7e9':'#24332b';c.font='600 12px system-ui';c.fillText(visible?'해가 화면 쪽에 있음':dark?'지평선 아래의 해':'해가 프레임 밖에 있음',12,18);
  $('lightSummary').textContent=kind.name+' · '+Math.round(kind.delta)+'° 방향차';$('lightExplanation').textContent=kind.note;
 }
 function drawTimeline(p,minute){
  const c=canvasCtx($('timeline'),620,132), left=36,right=604,top=12,bottom=100,Y=a=>bottom-(a+15)/105*(bottom-top),X=m=>left+(right-left)*m/1439;
  c.fillStyle='#f1f2ec';c.fillRect(left,top,right-left,bottom-top);
  c.fillStyle='#e6c8bd';for(const s of p.samples)if(s.geometryMatch&&s.shadow.filter)c.fillRect(X(s.minute),top,Math.max(.5,X(s.minute+1)-X(s.minute)),bottom-top);
  c.fillStyle='#cddac7';for(const w of p.windows)c.fillRect(X(w.start),top,Math.max(2,X(w.end)-X(w.start)),bottom-top);
  c.strokeStyle='#c6cdc0';c.lineWidth=1;c.beginPath();c.moveTo(left,Y(0));c.lineTo(right,Y(0));c.stroke();
  c.strokeStyle='#d2983f';c.lineWidth=2.5;c.beginPath();p.samples.filter((s,i)=>i%5===0).forEach((s,i)=>i?c.lineTo(X(s.minute),Y(Math.max(-15,s.alt))):c.moveTo(X(s.minute),Y(Math.max(-15,s.alt))));c.stroke();
  if(p.mode!=='blue'){c.strokeStyle='#984d40';c.lineWidth=1.5;c.setLineDash([4,4]);c.beginPath();let started=false;for(const s of p.samples.filter((_,i)=>i%5===0)){const a=p.mode==='silhouette'?s.shadow.camera:s.shadow.target;if(a?.cutoff==null){started=false;continue}if(started)c.lineTo(X(s.minute),Y(a.cutoff));else c.moveTo(X(s.minute),Y(a.cutoff));started=true}c.stroke();c.setLineDash([])}
  c.strokeStyle='#344e43';c.lineWidth=2;c.beginPath();c.moveTo(X(minute),top);c.lineTo(X(minute),bottom);c.stroke();
  c.fillStyle='#60705f';c.font='12px system-ui';c.textAlign='center';for(const n of [0,360,720,1080,1439])c.fillText(fmt(n),X(n),118);
 }
 function drawDetail(){
  if(!selected){weatherSeq++;$('guide').innerHTML='<p class="empty">촬영 지점을 선택하세요.</p>';return}
  const s=site(selected),p=plans.find(a=>a.id===selected),ev=evid(selected);if(!s)return;if(!p){weatherSeq++;$('guide').innerHTML='<div class="detail-grid"><div class="detail-image"><img alt="'+esc(s.name)+' 공개 사진" src="'+esc(s.photo.src)+'"><p class="photo-credit"><a href="'+esc(s.photo.url)+'" target="_blank" rel="noopener">'+esc(s.photo.author)+'</a> · <a href="'+esc(s.photo.licenseUrl)+'" target="_blank" rel="noopener">'+esc(s.photo.license)+'</a></p></div><div><h3>'+esc(s.name)+' · 공개 사진 위치</h3><p>'+esc(s.point)+'</p><p class="small">선택한 측정 주의 정상 API 답변에서 이 위치가 확인되지 않았습니다. 아래는 독립적인 공개 사진 자료이며 AI 추천·시간 분석 결과가 아닙니다.</p><a class="secondary" href="'+kakao(s)+'" target="_blank" rel="noopener">촬영 위치 지도</a>'+mapLinks(s)+'<details><summary>측정 주별 실제 언급 기록</summary>'+historyHTML(ev)+'</details></div></div>';return;}
  weatherSeq++;
  const chosen=p.best?.best||p.possible?.best||p.samples[720],min=chosen.minute;
  const source=ev.evidence.map(e=>'<div class="evidence-item"><span><a href="'+esc(e.url)+'" target="_blank" rel="noopener">'+esc(e.title)+'</a><br><small>'+esc(e.week)+' · '+'정상 개별 응답'+'</small></span><b>'+e.mentions+'/'+e.trials+'건</b></div>').join('');
  const url=kakao(s);
  $('guide').innerHTML='<div class="detail-grid"><div class="detail-image"><img loading="lazy" src="'+esc(s.photo.src)+'" alt="'+esc(s.name)+' 과거 공개 촬영 사진"><div class="photo-credit">실제 과거 사진 (썸네일) · <a href="'+esc(s.photo.url)+'" target="_blank" rel="noopener">'+esc(s.photo.author)+'</a> · <a href="'+esc(s.photo.licenseUrl)+'" target="_blank" rel="noopener">'+esc(s.photo.license)+'</a></div></div><div class="photo-detail"><span class="guide-label">'+esc(s.city)+' / '+esc(MODES[p.mode].label)+'</span><h2>'+esc(s.name)+'</h2><p>'+esc(s.point)+'</p><div class="hl">'+(p.best?fmt(p.best.start)+'–'+fmt(p.best.end):p.possible?'다른 시간 '+fmt(p.possible.start)+'–'+fmt(p.possible.end):'오늘 조건 없음')+'</div><p class="small">'+(p.best?'선택 시간 내 추천 시각 '+fmt(min):'현재 선택 시간에는 조건을 충족하지 않습니다.')+'</p><div class="detail-actions"><a target="_blank" rel="noopener" class="primary" href="'+url+'">카카오맵 길찾기</a><button class="secondary" id="saveShot" '+(!p.best||!observed(s)?'disabled':'')+'>내 일정에 담기</button></div>'+mapLinks(s,p.view)+'<p class="small">'+esc(s.note)+'</p><a class="source-link small" href="'+esc(s.targetSource)+'" target="_blank" rel="noopener">'+(s.target?'피사체 좌표 근거':'공개 사진의 방향 근거')+'</a></div></div><div class="view-grid"><div class="viz"><h3>어디를 바라보나요?</h3><p class="small">녹색 실선: 촬영 방향 · 노란 점선: 태양 위치 (진북 기준)</p><canvas id="compass" class="compass" aria-label="카메라와 태양 방향 나침반"></canvas><div id="sunInfo" class="sun-info"></div></div><div class="viz"><h3>시간을 움직여 빛 확인</h3><p class="small">녹색: 적합 시간 · 붉은 구간: 기하 조건은 맞지만 기록된 차폐 · 붉은 점선: 추정 가림 고도</p><canvas id="timeline" aria-label="하루 태양 고도와 적합 시간" class="timeline"></canvas><div class="sliderrow"><strong id="minuteLabel">'+fmt(min)+'</strong><input aria-label="촬영 시각" id="minute" type="range" min="0" max="1439" step="1" value="'+min+'"></div><p id="timeDesc" class="small"></p><div id="shadowEvidence" class="shadow-evidence"></div><div class="windowlist">'+p.windows.map(w=>'<button type="button" data-minute="'+w.best.minute+'">'+fmt(w.start)+'–'+fmt(w.end)+'</button>').join('')+'</div><div style="margin-top:16px"><button id="checkWeather" class="secondary">선택 시각 날씨 확인</button><p class="small" id="weather" style="margin-top:8px">날씨는 아직 조회하지 않았습니다.</p></div></div></div><div class="light-demo"><div><h3>이 방향에서 빛은 어떻게 보일까?</h3><strong id="lightSummary"></strong><p id="lightExplanation"></p><p class="small">실제 태양 고도와 카메라 방향차로 그린 밝기 원리 모식도입니다. 실제 장소·날씨·그림자의 예측 사진이 아닙니다.</p></div><canvas id="lightPreview" aria-label="선택된 태양 위치에 따른 피사체 조명 모식도"></canvas></div><details><summary>촬영 위치 지도 및 좌표</summary><p class="small">사진에 기록된 카메라 GPS '+s.camera.map(n=>n.toFixed(6)).join(', ')+' · 촬영 대상: '+esc(s.targetName)+(s.target?' · 기준점까지 '+Math.round(p.distance)+'m':' · 공개 사진 방위 '+Math.round(p.view)+'°')+'</p><div class="map-actions"><button class="secondary" id="loadMap">실제 지도 열기</button><a class="secondary" target="_blank" rel="noopener" href="'+esc(googleMapURL(s))+'">Google 지도</a></div><div id="mapPanel"></div><p class="small">지오태그는 과거 사진 촬영의 단서이며 현재 출입이나 정확한 시야를 보장하지 않습니다.</p></details><details open><summary>GenRank가 언급한 근거</summary>'+(source||'<p class="empty">관측 근거가 아직 없습니다.</p>')+ev.claims.map(q=>'<blockquote class="claim">'+esc(q.quote)+'<br><a class="source-link" href="'+esc(q.url)+'" target="_blank" rel="noopener">'+esc(q.week)+' · '+esc(q.model)+' 원문</a></blockquote>').join('')+'<p class="small">AI 답변은 품질 인증이 아닙니다. 사진의 빛 조건은 LightMap이 계산합니다.</p></details><details><summary>측정 주별 실제 언급 기록</summary>'+historyHTML(ev)+'</details>';
  $('loadMap').onclick=()=>{const a=s.camera,b=s.target||destination(s.camera,p.view,250),margin=.002,bbox=[Math.min(a[1],b[1])-margin,Math.min(a[0],b[0])-margin,Math.max(a[1],b[1])+margin,Math.max(a[0],b[0])+margin].join(',');const mapURL='https://www.openstreetmap.org/export/embed.html?bbox='+encodeURIComponent(bbox)+'&layer=mapnik&marker='+encodeURIComponent(a.join(','));$('mapPanel').innerHTML='<iframe title="'+esc(s.name)+' 촬영 위치 지도" loading="lazy" class="mapframe" src="'+esc(mapURL)+'"></iframe><p class="small">카메라 GPS 핀 · © <a class="source-link" href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap contributors</a>. <a class="source-link" href="https://www.openstreetmap.org/?mlat='+a[0]+'&mlon='+a[1]+'#map=17/'+a.join('/')+'" target="_blank" rel="noopener">전체 지도에서 열기</a></p>';$('loadMap').disabled=true;};
  const tick=()=>{
   const m=Number($('minute').value),sun=p.samples[m];activeMinute=m;$('minuteLabel').textContent=fmt(m);weatherSeq++;$('checkWeather').disabled=false;$('weather').textContent='선택 시각 '+fmt(m)+'의 예보를 조회할 수 있습니다.';
   $('sunInfo').innerHTML='<span>카메라 '+compassName(p.view)+' '+Math.round(p.view)+'°</span><span>태양 '+Math.round(sun.az)+'°</span><span>고도 '+money(sun.alt)+'°</span><span>방향차 '+Math.round(sun.delta)+'°</span>';
   $('timeDesc').textContent=sun.match?(sun.shadow.state==='unknown'?'기하 조건 일치 · 차폐 확인 제한':'선택한 빛 조건 일치'):sun.geometryMatch&&sun.shadow.filter?'기하 조건 일치 · 확인된 차폐로 제외':'선택한 조명 조건 불일치';
   const describe=(label,a)=>a?'<div><b>'+label+'</b><span>'+ (a.state==='blocked'?'차폐 추정 ('+a.reason+')':a.state==='sampled-clear'?'표본 내 차폐 미검출':'확인 제한')+'</span><small>고도면 '+(a.terrain===null?'미수집':money(a.terrain)+'°')+' · 건물 '+(a.building===null?'미수집':money(a.building)+'°')+'</small></div>':'<div><b>'+label+'</b><span>피사체 좌표 없음 · 그림자 계산 불가</span></div>';
   const pr=p.profile?.camera,tar=p.profile?.target,ref=p.mode==='silhouette'?pr:tar,bl=ref?.buildings;
   $('shadowEvidence').innerHTML='<h4>지형·건물 차폐 근사</h4><p class="small">'+(p.mode==='blue'?'박명은 직사광이 없어 차폐 필터를 적용하지 않습니다.':useShadow?'차폐 반영 켜짐 · 선택 시간 기하 조건 '+p.geometryMinutes+'분 중 '+p.blockedMinutes+'분 차폐 제외':'차폐 반영 꺼짐 · 선택 시간 기하 조건 '+p.geometryMinutes+'분 중 '+p.blockedMinutes+'분 차폐 추정')+'</p><div class="shadow-readout">'+describe('카메라',sun.shadow.camera)+describe('피사체 기준점',sun.shadow.target)+'</div><p class="small">'+(bl?'기준점 주변 건물 '+bl.footprints+'개 · 실제 높이 '+bl.heightTagged+'개 · 층수 추정 '+bl.levelEstimated+'개. ':'건물 높이 확인 제한. ')+(ref?.terrain?'90m 고도면 · 4km 이내 96개 표본. ':'고도면 또는 피사체 위치 미확인. ')+'피사체 자체 오판 방지를 위해 기준점 25m 이내 건물은 제외합니다. 나무·입면·촬영 층·정확한 그림자는 미검증입니다. '+(p.mode==='silhouette'?'역광은 카메라 쪽 가림을 검사합니다.':'순광·측광은 피사체 기준점 쪽만 차폐 필터에 사용합니다.')+'</p><p class="small"><a href="https://open-meteo.com/en/docs/elevation-api" target="_blank" rel="noopener">Open-Meteo GLO-90</a> · <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OSM 건물</a> · '+esc(spatial.generatedAt?.slice(0,10)||'미수집')+'</p>';

   drawCompass(p,sun);drawTimeline(p,m);drawLightPreview(p,sun);drawMapRays(s,p,sun);
  };
  $('minute').addEventListener('input',tick);tick();
  $('saveShot').onclick=()=>{if(!p.best||!observed(s))return;const ok=saveRoute([{id:selected,start:p.best.start,end:p.best.end}],p.date,p.mode);$('saveShot').textContent=ok?'저장 완료':'저장 실패 · 최대 24개 확인';};
  $('checkWeather').onclick=async()=>{
   let seq=++weatherSeq;const m=Number($('minute').value);$('weather').textContent='실제 공개 예보를 조회 중…';$('checkWeather').disabled=true;
   try{let u=new URL('https://api.open-meteo.com/v1/forecast');u.search=new URLSearchParams({latitude:s.camera[0],longitude:s.camera[1],hourly:'cloud_cover,precipitation',timezone:'Asia/Seoul',start_date:p.date,end_date:p.date}).toString();let r=await fetch(u,{signal:AbortSignal.timeout(10000)});if(!r.ok)throw Error('예보 범위 또는 연결 오류');let j=await r.json(),key=p.date+'T'+fmt(Math.floor(m/60)*60),i=j.hourly.time.indexOf(key);if(i<0||!Number.isFinite(j.hourly.cloud_cover[i])||!Number.isFinite(j.hourly.precipitation[i]))throw Error('시간 데이터 없음');if(seq!==weatherSeq)return;
   $('weather').innerHTML='시간별 예보: 구름 '+esc(j.hourly.cloud_cover[i])+'% · 강수 '+esc(j.hourly.precipitation[i])+'mm · <a class="source-link" href="https://open-meteo.com/" target="_blank" rel="noopener">Open-Meteo</a> (실제 시야 보장 없음)';}
   catch{if(seq===weatherSeq)$('weather').textContent='예보를 불러오지 못했습니다. 날짜 범위와 네트워크를 확인하세요. 빛 계산은 계속 사용할 수 있습니다.'}finally{if(seq===weatherSeq)$('checkWeather').disabled=false;};
  };
 }
 function persist(){try{localStorage.setItem('lightmap-shots-v1',JSON.stringify(saved));return true}catch{return false}}
 let benchmarkSeq=0;
 function drawBenchmark(b){
  const el=$('benchmarkResults');if(!el)return;
  if(!b?.n){el.innerHTML='<p class="empty">선택 주에 좌표가 연결된 실제 API 답변이 없어 비교하지 못합니다.</p>';return;}
  const metric=(label,key)=>'<div><span>'+label+'</span><strong>'+b.means[key].toFixed(2)+'<small> / 4개</small></strong><div class="bench-bar"><i style="width:'+(b.means[key]/4*100)+'%"></i></div><small>전체 목표 달성 '+b.full[key]+'/'+b.n+'건</small></div>';
  el.innerHTML='<p class="small">측정 '+esc(b.week)+' · 방문일 '+esc(b.date)+' · '+b.covered+'/'+b.cities+'개 지역 · '+b.n+'개 시간 조건 · '+(b.slug==='all'?'세 질문':esc(QUESTIONS.find(q=>q.slug===b.slug)?.title||b.slug))+'</p><div class="benchmark-metrics">'+metric('시간 고정','current')+metric('앞뒤 30분 이내','bounded')+metric('하루 전체 비교','unlimited')+'</div><p><b>'+b.improved.bounded+'/'+b.n+'개</b> 조건은 30분 이내 시작 변경으로 목표를 더 달성합니다. 하루 전체 비교에서는 '+b.improved.unlimited+'/'+b.n+'개가 개선되지만 시작 변경이 최대 '+b.maxShift+'분입니다.</p><details><summary>지역·시간대별 실제 계산 결과</summary><div class="bench-table"><table><thead><tr><th>지역</th><th>기존 시작</th><th>고정</th><th>30분</th><th>제한 없음</th></tr></thead><tbody>'+b.scenarios.map(r=>'<tr><td>'+esc(r.city)+' ('+r.sites+'곳)</td><td>'+fmt(r.start)+'</td><td>'+r.current+'</td><td>'+r.bounded+'</td><td>'+r.unlimited+'</td></tr>').join('')+'</tbody></table></div></details><p class="small">270분의 여행(09:00, 13:00, 14:30 시작), 순광·측광·역광·블루아워, 목표당 15분, 자동차·구간 여유 10분·확인된 차폐 반영으로 통일했습니다. 동일 후보에서 시작 시각만 바꾼 모델 계산이며 무연결 지역은 제외합니다. 실제 촬영 성공률이 아닙니다.</p><p class="small">출처: '+QUESTIONS.filter(q=>b.slug==='all'||q.slug===b.slug).map(q=>'<a href="'+esc(q.url)+'" target="_blank" rel="noopener">'+esc(q.title)+'</a>').join(' · ')+'</p>';
 }
 function runBenchmark(){
  const input=readInputs();if(!input)return;const seq=++benchmarkSeq,snapshot=data,w=week(),slug=question,date=input.date;
  $('runBenchmark').disabled=true;$('benchmarkStatus').textContent='실제 응답의 같은 조건을 30가지까지 비교 중…';
  setTimeout(()=>{if(seq!==benchmarkSeq)return;try{const b=benchmarkJourneys(snapshot,CATALOG,(s,d,g)=>plan(s,d,g,0,1439,{profile:spatial.profiles?.[s.id],useShadow:true}),places=>{const cache=new Map();return(a,b)=>{const k=a+'|'+b;if(!cache.has(k))cache.set(k,travelLeg(places.find(p=>p.id===a),places.find(p=>p.id===b),'car',10,spatial).minutes);return cache.get(k)}},date,w,slug);drawBenchmark(b);$('benchmarkStatus').textContent='선택 방문일과 측정 주 계산 완료';}catch{$('benchmarkStatus').textContent='비교 계산에 실패했습니다. 다시 시도하세요.';}finally{$('runBenchmark').disabled=false;}},20);
 }
 function drawReturnPlan(){
  const el=$('returnPlan');if(!el)return;const x=savedJourney;weatherPlanSeq++;
  const valid=x&&Array.isArray(x.goalModes)&&x.goalModes.length&&x.goalModes.every(g=>Object.hasOwn(MODES,g))&&Array.isArray(x.path)&&x.path.length&&x.path.every(p=>saved.some(z=>z.id===p.id&&z.date===x.date&&z.mode===p.mode&&z.start===p.start&&z.end===p.end));
  if(!valid){el.innerHTML='';return;}
  const days=Math.round((localDate(x.date)-localDate(today))/86400000),when=days===0?'오늘 촬영':days>0?'촬영까지 D-'+days:'지난 촬영 일정';
  el.innerHTML='<div class="return-plan-header"><div><p class="small">'+esc(when)+'</p><h3>'+esc(x.region)+' · '+esc(x.date)+'</h3><p>'+fmt(x.start)+'–'+fmt(x.end)+' · '+x.path.length+'개 촬영 목표 · 측정 '+esc(x.week)+'</p></div><div class="return-actions"><button type="button" class="primary" id="openSavedJourney">여정 다시 열기</button><button type="button" class="secondary" id="weatherSaved" '+(days<0||days>6?'disabled':'')+'>예보 확인 · 대체 여정</button></div></div><p class="small">'+(days<0?'지난 날짜는 예보를 다시 확인할 수 없습니다.':days>6?'방문 6일 전부터 시간별 예보를 확인할 수 있습니다. 다시 방문해 확인하세요.':'시간별 구름·강수 예보를 확인하고 같은 여행 제약에서 대체 촬영 여정을 계산할 수 있습니다.')+'</p><div id="savedWeather" aria-live="polite"></div>';
  $('openSavedJourney').onclick=()=>restoreRecent(x);
  $('weatherSaved').onclick=()=>reviewWeather(x);
 }
 async function reviewWeather(x){
  const seq=++weatherPlanSeq,el=$('savedWeather'),btn=$('weatherSaved');btn.disabled=true;el.textContent='실제 촬영 후보의 시간별 예보 확인 중…';
  const weekValue=x.week==='latest'?data.latest:x.week,goals=x.goalModes.filter(g=>Object.hasOwn(MODES,g)),rows=(data.answers||[]).filter(a=>a.week===weekValue&&(x.question==='all'||a.slug===x.question)),ids=new Set(rows.flatMap(a=>a.ids)),places=CATALOG.filter(p=>p.city===x.region&&ids.has(p.id));
  if(!places.length){el.textContent='저장한 측정 주에 연결된 후보가 없습니다. 여정을 다시 열어 최신 데이터를 선택하세요.';btn.disabled=false;return;}
  try{
   const u=new URL('https://api.open-meteo.com/v1/forecast');u.search=new URLSearchParams({latitude:places.map(p=>p.camera[0]).join(','),longitude:places.map(p=>p.camera[1]).join(','),hourly:'cloud_cover,precipitation',timezone:'Asia/Seoul',start_date:x.date,end_date:x.date}).toString();
   const res=await fetch(u,{signal:AbortSignal.timeout(12000)});if(!res.ok)throw Error('WEATHER');const raw=await res.json(),list=Array.isArray(raw)?raw:[raw];
   if(list.length!==places.length||list.some(v=>!v.hourly||!Array.isArray(v.hourly.time)))throw Error('INCOMPLETE');
   if(seq!==weatherPlanSeq)return;
   const forecast=Object.fromEntries(places.map((p,i)=>[p.id,list[i].hourly])),options={visit:Number(x.visit)||15,origin:x.origin||'',destination:x.destination||'',maxShift:x.shiftLimit??30,access:{}};
   if(x.accessPlace)options.access[x.accessPlace]={start:num(x.accessStart),end:num(x.accessEnd)};
   if(x.excluded)options.access[x.excluded]={...options.access[x.excluded],excluded:true};
   const plans=places.flatMap(p=>goals.map(g=>plan(p,x.date,g,0,1439,{profile:spatial.profiles?.[p.id],useShadow:x.useShadow!==false}))),screened=forecastWindows(plans,forecast,x.date),transfer=transferFor(x.transport,marginValue(x.routeBuffer)),validShot=p=>screened.some(s=>s.id===p.id&&s.mode===p.mode&&s.windows.some(w=>w.start<=p.start&&w.end>=p.end)),ok=x.path.filter(validShot).length;
   const alt=optimizeGoalJourney(screened,goals,x.start,x.end,transfer,options).best;
   el.innerHTML='<h4>시간별 예보를 반영한 계획 점검</h4><p>기존 여정 '+ok+'/'+x.path.length+'개 촬영이 예보 필터 통과 · 측정 '+esc(weekValue)+'</p><div class="weather-shot-list">'+x.path.map(p=>'<p><b>'+fmt(p.start)+' '+esc(site(p.id).name)+'</b> · '+(validShot(p)?'조건 일치':'구름·강수 또는 예보 누락으로 확인 필요')+'</p>').join('')+'</div><h4>예보 조건부 대체 여정 · '+alt.count+'/'+goals.length+' 목표</h4><p>'+fmt(alt.start)+'–'+fmt(alt.end)+' · '+(alt.count>ok?'기존보다 '+(alt.count-ok)+'개 목표 개선':'현재 조건에서 계산한 최선의 대안')+'</p>'+(alt.path.length?routeRows(alt.path,x.transport,marginValue(x.routeBuffer))+'<button class="secondary" id="weatherCalendar">대체 여정 달력 파일</button>':'<p class="empty">해당 예보 조건을 충족하는 촬영 구간이 없습니다.</p>')+'<p class="small">시간별 구름량 70% 이하 · 강수량 0.1mm 미만 및 태양 조건 동시 충족. 누락은 가능으로 처리하지 않으며, 일기예보는 실제 촬영 성공을 보장하지 않습니다. <a href="https://open-meteo.com/en/docs" target="_blank" rel="noopener">Open-Meteo 예보</a> · 조회 '+new Date().toLocaleString('ko-KR',{timeZone:'Asia/Seoul'})+'</p>';
   if(alt.path.length)$('weatherCalendar').onclick=()=>exportCalendar(alt.path,x.date);
  }catch{if(seq===weatherPlanSeq)el.textContent='예보 연결이 느리거나 범위 밖입니다. 저장한 여정은 그대로 유지됩니다. 잠시 뒤 다시 확인하세요.';}finally{if(seq===weatherPlanSeq)btn.disabled=false;}
 }

 function drawSaved(){
  $('savedCount').textContent=saved.length;drawReturnPlan();drawFixedSaved();
  $('savedList').innerHTML=saved.length?saved.map((x,i)=>'<div class="saved-entry"><div><b>'+esc(site(x.id).name)+'</b><br><span class="small">'+esc(x.date)+' · '+esc(MODES[x.mode].label)+' · '+fmt(x.start)+'–'+fmt(x.end)+'</span></div><button data-remove="'+i+'">삭제</button></div>').join(''):'<p class="empty">촬영 가이드에서 적합한 시간을 일정에 담아 보세요. 저장은 이 기기에서만 이뤄집니다.</p>';
  const groups=[...new Set(saved.map(x=>x.date+'|'+site(x.id).city))];const old=$('scheduleGroup').value;
  $('scheduleGroup').innerHTML=groups.map(g=>'<option value="'+esc(g)+'">'+esc(g.replace('|',' · '))+'</option>').join('');
  $('scheduleGroup').value=groups.includes(old)?old:groups[0]||'';$('scheduleGroup').disabled=!saved.length;$('makePlan').disabled=!saved.length;
 }
 function download(name,content,type){const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([content],{type}));a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)}
 function exportCalendar(path,date){const stamp=d=>d.toISOString().replace(/[-:]/g,'').replace(/\.\d{3}/,'');let events=path.map((x,i)=>['BEGIN:VEVENT','UID:'+Date.now()+'-'+i+'@lightmap','DTSTAMP:'+stamp(new Date()),'DTSTART:'+stamp(localDate(date,x.start)),'DTEND:'+stamp(localDate(date,x.end)),'SUMMARY:'+site(x.id).name+(x.kind==='fixed'?' '+x.label:' 촬영 ('+MODES[x.mode].label+')'),'LOCATION:'+site(x.id).point,'DESCRIPTION:현재 개방·교통·날씨 확인 필요','END:VEVENT'].join('\r\n'));download('LightMap_'+date+'.ics',['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//LightMap//Photography//KO',...events,'END:VCALENDAR',''].join('\r\n'),'text/calendar;charset=utf-8')}
 function makeSchedule(){
  const group=$('scheduleGroup').value||saved[0]?.date+'|'+site(saved[0]?.id)?.city,[date,city]=group.split('|');if(!date||!city)return;const buffer=marginValue($('buffer').value),visit=15,m=$('scheduleTransport').value==='foot'?'foot':'car';
  const scoped=saved.filter(x=>x.date===date&&site(x.id).city===city),ids=new Set(),items=[];
  for(const x of scoped){const k=x.id+'|'+x.mode;if(ids.has(k))continue;ids.add(k);items.push({...sitePlan(site(x.id),date,x.mode,x.start,x.end),visit:Number.isInteger(x.visit)?x.visit:15})}
  if(items.length>12){$('schedule').innerHTML='<p class="empty">일정이 12개를 초과합니다. 이 날짜의 불필요한 촬영 일정을 정리하거나 개별 추천 여정의 달력 버튼을 이용하세요.</p>';return;}const path=itinerary(items,transferFor(m,buffer),visit);
  $('schedule').innerHTML='<p class="small">'+esc(date)+' · '+esc(city)+' · 저장한 촬영 시간, '+(m==='foot'?'도보':'자동차')+' 도로망 시간 + 추가 여유 '+buffer+'분.</p>'+routeSource()+''+(path.length?'<div class="schedule">'+routeRows(path,m,buffer)+'</div><button class="secondary" id="calendar">달력 파일 저장 (.ics)</button>':'<p class="empty">조건을 충족하는 동선이 없습니다. 시간대를 늘려 보세요.</p>')+(path.length<scoped.length?'<p class="small">이 날짜·지역에서 중복 지점 또는 시간이 겹친 '+(scoped.length-path.length)+'개는 제외했습니다.</p>':'')+(saved.length>scoped.length?'<p class="small">다른 날짜·지역 '+(saved.length-scoped.length)+'개는 위 선택 메뉴에서 확인할 수 있습니다.</p>':'');
  if(path.length)$('calendar').onclick=()=>exportCalendar(path,date);
 }
 function validApiResponse(v){
  return v&&v.version===BOOT.version&&v.source==='genrank_api_v2'&&Object.hasOwn(statusText,v.status)&&Number.isInteger(v.records)&&v.records>=0&&Number.isInteger(v.historyWeeks)&&v.historyWeeks>=0&&Array.isArray(v.sites)&&v.sites.every(s=>typeof s.id==='string'&&Array.isArray(s.evidence)&&Array.isArray(s.weekly)&&Array.isArray(s.claims))&&Array.isArray(v.editions)&&v.editions.every(e=>typeof e.week==='string'&&Array.isArray(e.questions))&&Array.isArray(v.answers)&&v.answers.every(a=>typeof a.week==='string'&&QUESTIONS.some(q=>q.slug===a.slug)&&Array.isArray(a.ids)&&Array.isArray(a.names));
 }
 async function refresh(){if(location.protocol==='file:'){renderStatus();return}if(refreshing)return;refreshing=true;$('refresh').disabled=true;
  status='loading';renderStatus();const delay=setTimeout(()=>{if(refreshing){status='slow';renderStatus()}},4000);
  try{const res=await fetch('/api/data',{signal:AbortSignal.timeout(70000),cache:'no-store'});if(!res.ok)throw Error('HTTP');const v=await res.json();if(!validApiResponse(v))throw Error('FORMAT');data=v;status=v.status;setWeeks();update({keep:true});if(!data.answers.length){benchmarkSeq++;drawBenchmark(null);$('benchmarkStatus').textContent='정상 응답 없음 · 비교 계산 대기';$('runBenchmark').disabled=false;}}catch{status='client_error'}finally{if(typeof clearTimeout==='function')clearTimeout(delay);refreshing=false;$('refresh').disabled=false;renderStatus()}
 }
 document.addEventListener('click',e=>{
  const a=e.target.closest('[data-goal],[data-journey-site],[data-mode],[data-select],[data-map-select],[data-minute],[data-remove],[data-apply-start],[data-preset],[data-week],[data-open-plan],[data-open-trip],[data-remove-anchor]');if(!a)return;
  if(a.dataset.goal){const g=a.dataset.goal;if(MODES[g]){if(goalModes.includes(g)&&goalModes.length>1)goalModes=goalModes.filter(k=>k!==g);else if(!goalModes.includes(g))goalModes=[...goalModes,g];makeGoals();update({keep:true,rememberPlan:true});}}
  else if(a.dataset.journeySite){e.preventDefault();mode=a.dataset.journeyMode;makeModes();selected=a.dataset.journeySite;update({keep:true,rememberPlan:true});$('detailSection').scrollIntoView({behavior:'smooth'});}
  else if(a.dataset.preset){applyPreset(a.dataset.preset)}
  else if(a.dataset.openTrip!==undefined){setTripMode(true);$('planDetails').open=true;update({keep:true});$('planSection').scrollIntoView({behavior:'smooth',block:'start'});}
  else if(a.dataset.removeAnchor!==undefined){removeAnchor(Number(a.dataset.removeAnchor));update({keep:true,rememberPlan:true});}
  else if(a.dataset.openPlan!==undefined){$('planDetails').open=true;$('planSection').scrollIntoView({behavior:'smooth',block:'start'});}
  else if(a.dataset.week&&data.editions.some(e=>e.week===a.dataset.week)){$('measurementWeek').value=a.dataset.week;update({journeyScroll:true,rememberPlan:true})}
  else if(a.dataset.applyStart!==undefined){$('start').value=fmt(Number(a.dataset.applyStart));$('end').value=fmt(Number(a.dataset.applyEnd));update({scroll:true,rememberPlan:true});}
  else if(a.dataset.mode){mode=a.dataset.mode;makeModes();update({keep:true,rememberPlan:true});}
  else if(a.dataset.mapSelect){selectMap(a.dataset.mapSelect);}
  else if(a.dataset.select){if(e.ctrlKey||e.metaKey||e.shiftKey)return;e.preventDefault();selected=a.dataset.select;activeMinute=null;drawDetail();drawMapPreview();$('detailSection').scrollIntoView({behavior:'smooth',block:'start'});}
  else if(a.dataset.minute){$('minute').value=a.dataset.minute;$('minute').dispatchEvent(new Event('input'))}
  else if(a.dataset.remove!==undefined){saved.splice(Number(a.dataset.remove),1);persist();drawSaved();$('schedule').innerHTML='';}
 });
 $('quickStartForm').addEventListener('submit',submitQuick);
 for(const id of ['quickCity','quickDate','quickFrom','quickTo'])for(const event of ['input','change'])$(id).addEventListener(event,()=>{quickDirty=true;});
 $('searchForm').addEventListener('submit',e=>{e.preventDefault();update({journeyScroll:true,rememberPlan:true})});
 $('refresh').onclick=refresh;$('retryApi').onclick=refresh;$('makePlan').onclick=makeSchedule;
 initTripControls();$('city').addEventListener('change',()=>update({rememberPlan:true}));$('question').addEventListener('change',()=>update({rememberPlan:true}));$('measurementWeek').addEventListener('change',()=>update({rememberPlan:true}));for(const id of ['date','start','end'])$(id).addEventListener('change',()=>update({keep:true,rememberPlan:true}));$('scheduleGroup').addEventListener('change',()=>{$('schedule').innerHTML=''});$('scheduleTransport').addEventListener('change',()=>{$('schedule').innerHTML=''});$('buffer').addEventListener('change',()=>{$('schedule').innerHTML=''});$('shadowToggle').addEventListener('change',()=>{useShadow=$('shadowToggle').checked;update({keep:true,rememberPlan:true})});setWeeks();importShare();if(typeof window!=='undefined'){const reloadShared=()=>{if(importShare()){makeGoals();makeModes();update({keep:true});}};window.addEventListener('popstate',reloadShared);window.addEventListener('hashchange',reloadShared);}makeGoals();makeModes();for(const id of ['journeyVisit','journeyOrigin','journeyDestination','accessPlace','accessStart','accessEnd','journeyExclude'])$(id).addEventListener('change',()=>update({keep:true,rememberPlan:true}));$('journeyTransport').addEventListener('change',()=>{transport=$('journeyTransport').value==='foot'?'foot':'car';$('scheduleTransport').value=transport;update({keep:true,rememberPlan:true});});$('journeyShift').value=String(shiftLimit);$('journeyShift').addEventListener('change',()=>{shiftLimit=[0,30,60,120,1439].includes(Number($('journeyShift').value))?Number($('journeyShift').value):30;update({keep:true,rememberPlan:true})});$('journeyMargin').addEventListener('change',()=>{routeBuffer=marginValue($('journeyMargin').value);$('buffer').value=String(routeBuffer);update({keep:true,rememberPlan:true})});update({keep:!!selected});drawBenchmark(BOOT.benchmark);$('runBenchmark').onclick=runBenchmark;refresh();
})();
