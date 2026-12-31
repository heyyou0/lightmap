(()=>{
 const $=id=>document.getElementById(id), esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const money=x=>Math.round(x*10)/10, dateParts=Object.fromEntries(new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Seoul',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date()).map(p=>[p.type,p.value])), today=[dateParts.year,dateParts.month,dateParts.day].join('-');
 let data=BOOT.data, status=BOOT.status, region=BOOT.region||'서울', mode='front', question=BOOT.question||'all', selected=BOOT.selected||null, selectedWeek='latest', scoped=null, plans=[], saved=[], weatherSeq=0;
 try{saved=JSON.parse(localStorage.getItem('lightmap-shots-v1')||'[]');if(!Array.isArray(saved))saved=[];saved=saved.filter(x=>CATALOG.some(s=>s.id===x.id)&&MODES[x.mode]&&/^\d{4}-\d{2}-\d{2}$/.test(x.date)&&Number.isInteger(x.start)&&Number.isInteger(x.end)).slice(0,24)}catch{saved=[]}
 const num=t=>{const [h,m]=t.split(':').map(Number);return h*60+m;};
 $('date').value=today;$('city').value=region;$('question').value=question;
 const href=(path)=>location.protocol==='file:'?'#detailSection':'/' + path;
 const site=id=>CATALOG.find(s=>s.id===id), week=()=>selectedWeek==='latest'?data.latest:selectedWeek, evid=id=>scoped?.sites.get(id)||{evidence:[],claims:[],weekly:[]};
 function setWeeks(){const options=(data.editions||[]).map(e=>'<option value="'+esc(e.week)+'">'+esc(e.week)+' · '+e.questions.filter(q=>q.collected).length+'/'+QUESTIONS.length+'질문</option>');if(selectedWeek!=='latest'&&!data.editions?.some(e=>e.week===selectedWeek))selectedWeek='latest';$('measurementWeek').innerHTML='<option value="latest">최신 수집 주'+(data.latest?' ('+esc(data.latest)+')':'')+'</option>'+options.join('');$('measurementWeek').value=selectedWeek;}
 function drawEvidence(){
  const edition=(data.editions||[]).find(e=>e.week===week()),rows=scoped.answers;
  $('apiEvidence').innerHTML=edition?'<p class="small">선택 측정 주 '+esc(edition.week)+' · 정상 답변 '+rows.length+'건 (선택 질문 전체 지역)</p>'+edition.questions.filter(q=>question==='all'||question===q.slug).map(q=>'<div class="evidence-item"><span><a href="'+esc(QUESTIONS.find(x=>x.slug===q.slug).url)+'" target="_blank" rel="noopener">'+esc(QUESTIONS.find(x=>x.slug===q.slug).title)+'</a></span><b>'+(q.collected?'정상 '+q.ok+' · 빈 응답 '+q.empty+' · 실패 '+q.failed:(data.unavailable||[]).some(x=>x.week===edition.week&&x.slug===q.slug)?'API 미제공':'미수집')+'</b></div>').join('')+'<details><summary>실제 답변별 추출 장소 · 좌표 연결 여부</summary>'+rows.map(a=>'<div class="evidence-item answer-evidence"><span>'+esc(a.model)+' · '+esc(QUESTIONS.find(q=>q.slug===a.slug)?.title)+'<br><small>'+esc((a.names||[]).map(n=>n+(matchSite(n)?' [연결]':' [좌표 미연결]')).join(' · ')||'추출 장소 없음')+'</small></span><a href="'+esc(QUESTIONS.find(q=>q.slug===a.slug)?.url)+'" target="_blank" rel="noopener">원문</a></div>').join('')+'</details>':'<p class="empty">실제 API 응답이 아직 없습니다. 수집이 완료되면 측정 주, 질문별 정상 응답과 추출된 장소를 표시합니다.</p>';
 }

 const currentSites=()=>CATALOG.filter(s=>region==='전체'||s.city===region);
 const observed=s=>evid(s.id).evidence.length>0;
 const firstSource=s=>evid(s.id).evidence[0];
 const statusText={loading:'GenRank 서버 연결 확인 중…',live:'GenRank API 직접 수집 완료',cached:'GenRank 완료 주 보존 응답',partial:'GenRank API 일부 수집 (후보 누락 가능)',not_configured:'API 키 미설정',upstream_error:'API 갱신 실패 · 마지막 확인 자료',storage_error:'서버 저장 오류 · 마지막 확인 자료',preview:'오프라인 검토',pinned:'API 보존본 · 현재 서버 확인 전',awaiting:'API 수집 대기'};
 const errorHint=()=>{const codes=[data.error,...(data.errors||[])].filter(Boolean);return codes.some(c=>/401|403/.test(c))?' · 인증 설정 확인':codes.some(c=>/429/.test(c))?' · API 호출 한도 도달':codes.some(c=>/NETWORK|STALE|5[0-9][0-9]/.test(c))?' · 원본 서버 연결/갱신 확인':codes.length?' · 일부 응답 검증 실패':'';};
 const renderStatus=()=>{const has=data.source==='genrank_api_v2'&&data.records>0;$('status').className='status '+(['not_configured','upstream_error','storage_error','partial','preview','awaiting'].includes(status)?'bad':'');$('status').textContent=(statusText[status]||status)+' · '+(has?'API 측정 '+data.latest+' · '+data.historyWeeks+'주 / 질문-주 '+data.records+'건'+(data.checkedWeek&&data.checkedWeek!==data.latest?' · 최신 완료 주 '+data.checkedWeek+' 미수집':''):'실측 자료 없음 · 추천 결과 제공 대기')+errorHint();$('dataStatus').textContent=$('status').textContent;const labels={ready:'KV 저장 연결 정상',empty:'KV 연결됨 · 보존본 초기 저장 대기',unbound:'KV 미연결 · GitHub 보존본과 서버 임시 캐시 사용',invalid_binding:'LIGHTMAP_DATA가 KV 네임스페이스 바인딩이 아닙니다. 배포 설정 확인 필요',invalid_archive:'KV 저장 자료 형식 오류 · GitHub 보존본 사용',read_error:'KV 읽기 실패 · GitHub 보존본과 서버 임시 캐시 사용',write_error:'KV 쓰기 실패 · 확인된 API 자료와 GitHub 보존본 유지'};$('storageStatus').textContent=labels[data.storageStatus]||(data.storageWarning?'KV 저장 연결 오류':'저장 연결 확인 중');$('storageStatus').className='small storage-status '+(data.storageWarning?'storage-alert':'');};
 const sourceLabel=e=>e?'실제 해당 주 응답 '+e.mentions+'/'+e.trials+' · '+e.week:'해당 자료 관측 미확인';
 const kakao=s=>'https://map.kakao.com/link/to/'+encodeURIComponent(s.name+' 촬영지')+','+s.camera.join(',');
 const links=e=>e?'<a class="source-link" target="_blank" rel="noopener" href="'+esc(e.url)+'">GenRank.com 원문</a>':'';
 const mapLinks=(s,view=cameraHeading(s))=>'<div class="road-links"><a class="secondary" target="_blank" rel="noopener" href="'+esc(roadViewURL(s))+'">카카오 로드뷰</a><a class="secondary" target="_blank" rel="noopener" href="'+esc(streetViewURL(s,view))+'">Google 스트리트뷰</a><a class="source-link" target="_blank" rel="noopener" href="'+esc(googleMapURL(s))+'">지도에서 위치 확인</a></div>';
 let map=null,pins=null,rays=null,mapScope='',mapBounds=[],markerById=new Map();
 function fitMap(){
  if(!map||!mapBounds.length)return;
  if(mapBounds.length===1)map.setView(mapBounds[0],15);
  else map.fitBounds(mapBounds,{padding:[40,40],maxZoom:15,animate:false});
 }
 function drawMapRays(s,p,sun){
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
  const chosen=p.best?.best||p.possible?.best||p.samples[720];
  $('mapPreview').innerHTML='<div class="map-preview-head"><div><span class="small">'+esc(s.city)+' · '+(p.best?'현재 일정에 가능':p.possible?'다른 시간에 가능':'오늘 조건 없음')+'</span><h3>'+esc(s.name)+'</h3><p class="small">'+esc(s.point)+' · '+compassName(p.view)+'쪽 '+Math.round(p.view)+'°</p></div><button type="button" class="secondary" id="focusMap">촬영 위치 확대</button></div>'+mapLinks(s,p.view)+'<p class="small">로드뷰는 제공사의 가장 가까운 기록 위치를 엽니다. 실내·산책로 등은 영상이 없을 수 있습니다.</p><a class="primary" data-select="'+esc(s.id)+'" href="'+href('places/'+s.id+'/')+'">이 장소 촬영 가이드</a>';
  $('focusMap').onclick=()=>{if(map){map.setView(s.camera,16,{animate:false});drawMapRays(s,p,chosen)}};
  drawMapRays(s,p,chosen);
 }
 function selectMap(id){
  if(!plans.some(p=>p.id===id))return;selected=id;drawMapPreview();drawDetail();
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
 function makeModes(){$('modes').innerHTML=Object.entries(MODES).map(([k,m])=>'<button type="button" data-mode="'+k+'" class="mode" aria-pressed="'+(mode===k)+'"><span class="mode-icon" aria-hidden="true">'+({front:'☀',side:'◐',silhouette:'◒',blue:'☾'}[k])+'</span>'+'<span class="mode-text"><strong>'+esc(m.label)+'</strong><small>'+({front:'해를 등지고',side:'옆에서 드는 빛',silhouette:'해를 바라보며',blue:'해 뜨기 전·진 뒤'}[k])+'</small></span></button>').join('')}
 function readInputs(){
  const date=$('date').value,start=num($('start').value),end=num($('end').value);if(!date||!Number.isFinite(start)||!Number.isFinite(end)||end-start<5){$('fieldError').textContent='날짜와 시작·종료 시간을 확인하세요. 최소 5분 이상 설정해야 합니다.';return null}
  $('fieldError').textContent='';region=$('city').value;question=$('question').value;selectedWeek=$('measurementWeek').value||'latest';return {date,start,end};
 }
 function update({scroll=false,keep=false}={}){
  const input=readInputs();if(!input)return;
  scoped=scopedEvidence(data,question,week());drawEvidence();
  plans=currentSites().filter(observed).map(s=>plan(s,input.date,mode,input.start,input.end)).sort((a,b)=>Number(!!b.best&&observed(site(b.id)))-Number(!!a.best&&observed(site(a.id)))||Number(!!b.best)-Number(!!a.best)||(b.best?.best.score||0)-(a.best?.best.score||0));
  const shown=plans.filter(p=>observed(site(p.id))),eligible=shown.filter(p=>p.best);
  $('resultTitle').textContent=region+' · '+MODES[mode].label;
  $('resultSub').textContent=shown.length?input.date+' '+fmt(input.start)+'–'+fmt(input.end)+' · '+eligible.length+'곳 / 관측 후보 '+shown.length+'곳에서 빛 조건 일치 · 측정 '+week():(data.records?'이 질문·측정 주·지역에서 연결된 촬영 후보 없음':'실제 API 응답을 받은 뒤 추천 결과를 계산합니다.');
  $('results').innerHTML=plans.length?plans.map((p,i)=>{
   const s=site(p.id),e=firstSource(s),b=p.best,active=!!e&&!!b;
   return '<article class="card-result '+(active?'':'inactive')+'"><div class="card-photo"><img loading="lazy" alt="'+esc(s.name)+' 공개 촬영 사례" src="'+esc(s.photo.src)+'"><span class="location-tag">'+(i+1)+' · '+esc(s.city)+'</span></div><div class="card-body"><span class="match-tag '+(active?'':'no')+'">'+(e?b?'현재 시간에 가능':p.possible?'다른 시간에 가능':'오늘 조건 없음':'API 관측 미확인')+'</span><h3>'+esc(s.name)+'</h3><div class="time-big">'+(b?fmt(b.start)+'–'+fmt(b.end):p.possible?fmt(p.possible.start)+'–'+fmt(p.possible.end):'적합 시간 없음')+'</div><p class="small">'+(b?'추천 시각 '+fmt(b.best.minute)+' · ':p.possible?'현재 시간대 밖 · ':'오늘 해당 빛 조건 없음 · ')+compassName(p.view)+'쪽 '+Math.round(p.view)+'°</p><div class="small card-source">'+esc(sourceLabel(e))+' · '+links(e)+'</div><div class="card-foot"><button type="button" class="secondary map-pick" data-map-select="'+esc(s.id)+'">지도에서 보기</button><a class="secondary" data-select="'+esc(s.id)+'" href="'+href('places/'+s.id+'/')+'">촬영 가이드</a></div></div></article>';
  }).join(''):'<p class="empty">'+(data.records?'실제 답변에 언급된 장소 중 이 지역에서 촬영 좌표가 연결된 지점이 없습니다.':'API 수집 전에는 임의의 명소·언급 수·추천 결과를 표시하지 않습니다.')+'</p>';
  const answerRows=scoped.answers,mapped=new Set(shown.map(p=>p.id)),ok=new Set(eligible.map(p=>p.id));
  const matched=answerRows.filter(a=>a.ids.some(id=>mapped.has(id))),feasible=matched.filter(a=>a.ids.some(id=>ok.has(id)));
  $('finding').innerHTML=shown.length?'<div class="finding-head"><div><h3>내 시간에 찍을 수 있는 곳</h3><p class="small">실제 AI 추천 명소 × 공개 촬영 위치</p></div><div class="finding-count"><strong>'+eligible.length+'</strong><span> / '+shown.length+'곳</span></div></div><div class="comparison-bar"><div class="bar-track" role="img" aria-label="관측 후보 '+shown.length+'곳 중 '+eligible.length+'곳 적합"><div class="bar-fill" style="width:'+(shown.length?100*eligible.length/shown.length:0)+'%"></div></div></div>'+(matched.length?'<p><b>동일 측정 주 실제 AI 답변 '+matched.length+'건 중 '+feasible.length+'건</b>에서 적합한 촬영 지점이 하나 이상 언급됐습니다.</p><p class="small">검토된 지점이 언급된 정상 답변만 분모로 집계 · 질문별 응답 단위 · 지도 전체나 실제 촬영 성공률이 아님.</p>':'<p class="small">답변 단위의 비교는 API 원본 응답과 이 지역·질문에 해당하는 장소가 확보되면 표시됩니다.</p>'):'<h3>AI 추천과 실제 촬영 시간 비교</h3><p class="small">촬영 좌표가 연결된 실제 정상 답변이 있어야 비교를 제공합니다.</p>';
  drawOptimization(input,shown,answerRows);
  if(!keep||!selected||!plans.some(p=>p.id===selected)&&selected!==BOOT.selected)selected=eligible[0]?.id||plans[0]?.id||null;
  drawDetail();drawExplore();renderStatus();drawSaved();if(scroll)$('resultSection').scrollIntoView({behavior:'smooth',block:'start'});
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
  const modeChoices=Object.keys(MODES).filter(m=>m!==mode).map(m=>({mode:m,ids:shown.filter(p=>plan(site(p.id),input.date,m,input.start,input.end).best).map(p=>p.id)})).sort((a,b)=>b.ids.length-a.ids.length);
  const alt=modeChoices[0],canShift=shift&&(diff>0||answerDiff>0);
  el.innerHTML='<div class="insight-top"><div><h3>같은 여행 시간, 더 많은 촬영 기회</h3><p class="small">'+esc(q?.title||'세 질문')+' · '+('실제 API 응답과 공개 사진 위치 · '+esc(week()))+' · '+esc(input.date)+'</p></div></div>'+
   '<div class="shift-comparison"><div><span class="small">지금 선택</span><strong>'+fmt(input.start)+'–'+fmt(input.end)+'</strong><b>'+current.count+'곳</b></div><div><span class="small">'+(canShift?'빛을 위한 시간 이동':'현재 시간대 유지')+'</span><strong>'+fmt(best.start)+'–'+fmt(best.end)+'</strong><b>'+best.count+'곳'+(diff>0?'<span> +'+diff+'</span>':'')+'</b></div></div>'+
   (canShift?'<p><strong>'+shiftText+(shift<0?' 앞당기면':' 늦추면')+'</strong> 같은 체류 시간에 '+(gained.length?esc(gained.map(x=>site(x).name).join(', '))+' 촬영 조건이 새로 맞습니다.':'더 많은 AI 답변에서 적합 지점을 찾을 수 있습니다.')+(lost.length?' 기존에 가능했던 '+esc(lost.map(x=>site(x).name).join(', '))+'는 제외됩니다.':'')+'</p><button class="primary" data-apply-start="'+best.start+'" data-apply-end="'+best.end+'">이 시간대로 변경</button>':'<p class="small">현재 날짜·사진 유형에서 동일 길이의 시간대를 전 분 단위로 비교한 결과, 더 나은 후보 수를 만드는 이동은 없습니다.</p>')+
   (alt.ids.length>current.count?'<div class="alt-mode"><span>시간을 바꾸기 어렵다면 <b>'+esc(MODES[alt.mode].label)+'</b>로 바꾸면 '+alt.ids.length+'곳이 가능해요.</span><button class="secondary" data-mode="'+alt.mode+'">사진 유형 변경</button></div>':'')+
   '<details class="analysis-details"><summary>하루 빛 시간표와 답변별 근거</summary><div class="day-chart"><div class="day-key"><span><i class="key-light"></i>빛 조건</span><span><i class="key-current"></i>내 시간</span>'+(canShift?'<span><i class="key-shift"></i>새 시간</span>':'')+'</div><div class="day-axis"><span></span><div><span>00시</span><span>06시</span><span>12시</span><span>18시</span><span>24시</span></div><span></span></div>'+chart+'</div><p class="small">각 장소에서 최소 5개의 연속 1분 관측이 맞는지 비교합니다. 후보 수는 한 번의 여행에 모두 방문할 수 있다는 뜻이 아닙니다. 날씨·현장 시야는 별도입니다.</p>'+
   (answers.length?'<div class="answer-impact"><b>조건이 맞는 지점이 포함된 실제 AI 답변</b><div class="answer-grid"><span>질문</span><span>내 시간</span><span>변경 후</span>'+answerBreakdown.map(x=>'<a href="'+esc(x.q.url)+'" target="_blank" rel="noopener">'+esc(x.q.title)+'</a><b>'+(x.total?x.now+'/'+x.total:'미수집')+'</b><b>'+(x.total?x.then+'/'+x.total:'미수집')+'</b>').join('')+'</div><p class="small">각 질문의 선택 측정 주 정상 응답 전체를 분모로 계산. 여러 적합 지점을 언급해도 답변 한 건으로 집계합니다.</p></div>':'')+
   '</details>'+
   (region!=='전체'&&current.count?'<button class="secondary auto-plan" id="autoPlan">선택 시간 내 촬영 일정 제안</button><div id="autoSuggestion"></div>':'');
  const auto=$('autoPlan');if(auto)auto.onclick=()=>{const box=$('autoSuggestion'),buffer=Math.max(5,Math.min(120,Number($('buffer').value)||30)),route=itinerary(shown.filter(p=>p.best),buffer,15);box.innerHTML=route.length?'<div class="route-preview"><h4>빛 조건으로 구성한 방문 순서</h4>'+route.map((x,i)=>'<div class="route-row"><span>'+fmt(x.start)+'–'+fmt(x.end)+'</span><b>'+esc(site(x.id).name)+'</b><a href="'+kakao(site(x.id))+'" target="_blank" rel="noopener">길찾기</a></div>').join('')+'<p class="small">촬영 15분, 지점 간 '+buffer+'분 이동을 가정했어요. 실제 이동·입장 시간은 길찾기로 확인하세요.</p><button class="primary" id="saveAuto">이 일정 담기</button></div>':'<p class="empty">15분 촬영할 수 있는 구간이 없어요. 시간이나 사진 유형을 변경해 보세요.</p>';if(route.length)$('saveAuto').onclick=()=>{for(const x of route){const shot={id:x.id,date:input.date,mode,start:x.start,end:x.end};if(!saved.some(z=>z.id===shot.id&&z.date===shot.date&&z.mode===shot.mode))saved.push(shot)}saved=saved.slice(0,24);persist();drawSaved();$('saveAuto').textContent='일정에 저장됨';$('savedSection').scrollIntoView({behavior:'smooth'});}};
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
  c.fillStyle='#cddac7';for(const w of p.windows)c.fillRect(X(w.start),top,Math.max(2,X(w.end)-X(w.start)),bottom-top);
  c.strokeStyle='#c6cdc0';c.lineWidth=1;c.beginPath();c.moveTo(left,Y(0));c.lineTo(right,Y(0));c.stroke();
  c.strokeStyle='#d2983f';c.lineWidth=2.5;c.beginPath();p.samples.filter((s,i)=>i%5===0).forEach((s,i)=>i?c.lineTo(X(s.minute),Y(Math.max(-15,s.alt))):c.moveTo(X(s.minute),Y(Math.max(-15,s.alt))));c.stroke();
  c.strokeStyle='#344e43';c.lineWidth=2;c.beginPath();c.moveTo(X(minute),top);c.lineTo(X(minute),bottom);c.stroke();
  c.fillStyle='#60705f';c.font='12px system-ui';c.textAlign='center';for(const n of [0,360,720,1080,1439])c.fillText(fmt(n),X(n),118);
 }
 function drawDetail(){
  if(!selected){$('guide').innerHTML='<p class="empty">촬영 지점을 선택하세요.</p>';return}
  const s=site(selected),p=plans.find(a=>a.id===selected),ev=evid(selected);if(!s)return;if(!p){weatherSeq++;$('guide').innerHTML='<div class="detail-grid"><div class="detail-image"><img alt="'+esc(s.name)+' 공개 사진" src="'+esc(s.photo.src)+'"><p class="photo-credit"><a href="'+esc(s.photo.url)+'" target="_blank" rel="noopener">'+esc(s.photo.author)+'</a> · <a href="'+esc(s.photo.licenseUrl)+'" target="_blank" rel="noopener">'+esc(s.photo.license)+'</a></p></div><div><h3>'+esc(s.name)+' · 공개 사진 위치</h3><p>'+esc(s.point)+'</p><p class="small">선택한 측정 주의 정상 API 답변에서 이 위치가 확인되지 않았습니다. 아래는 독립적인 공개 사진 자료이며 AI 추천·시간 분석 결과가 아닙니다.</p><a class="secondary" href="'+kakao(s)+'" target="_blank" rel="noopener">촬영 위치 지도</a>'+mapLinks(s)+'<details><summary>측정 주별 실제 언급 기록</summary>'+historyHTML(ev)+'</details></div></div>';return;}
  weatherSeq++;
  const chosen=p.best?.best||p.possible?.best||p.samples[720],min=chosen.minute;
  const source=ev.evidence.map(e=>'<div class="evidence-item"><span><a href="'+esc(e.url)+'" target="_blank" rel="noopener">'+esc(e.title)+'</a><br><small>'+esc(e.week)+' · '+'정상 개별 응답'+'</small></span><b>'+e.mentions+'/'+e.trials+'건</b></div>').join('');
  const url=kakao(s);
  $('guide').innerHTML='<div class="detail-grid"><div class="detail-image"><img loading="lazy" src="'+esc(s.photo.src)+'" alt="'+esc(s.name)+' 과거 공개 촬영 사진"><div class="photo-credit">실제 과거 사진 (썸네일) · <a href="'+esc(s.photo.url)+'" target="_blank" rel="noopener">'+esc(s.photo.author)+'</a> · <a href="'+esc(s.photo.licenseUrl)+'" target="_blank" rel="noopener">'+esc(s.photo.license)+'</a></div></div><div class="photo-detail"><span class="guide-label">'+esc(s.city)+' / '+esc(MODES[p.mode].label)+'</span><h2>'+esc(s.name)+'</h2><p>'+esc(s.point)+'</p><div class="hl">'+(p.best?fmt(p.best.start)+'–'+fmt(p.best.end):p.possible?'다른 시간 '+fmt(p.possible.start)+'–'+fmt(p.possible.end):'오늘 조건 없음')+'</div><p class="small">'+(p.best?'선택 시간 내 추천 시각 '+fmt(min):'현재 선택 시간에는 조건을 충족하지 않습니다.')+'</p><div class="detail-actions"><a target="_blank" rel="noopener" class="primary" href="'+url+'">카카오맵 길찾기</a><button class="secondary" id="saveShot" '+(!p.best||!observed(s)?'disabled':'')+'>내 일정에 담기</button></div>'+mapLinks(s,p.view)+'<p class="small">'+esc(s.note)+'</p><a class="source-link small" href="'+esc(s.targetSource)+'" target="_blank" rel="noopener">'+(s.target?'피사체 좌표 근거':'공개 사진의 방향 근거')+'</a></div></div><div class="view-grid"><div class="viz"><h3>어디를 바라보나요?</h3><p class="small">녹색 실선: 촬영 방향 · 노란 점선: 태양 위치 (진북 기준)</p><canvas id="compass" class="compass" aria-label="카메라와 태양 방향 나침반"></canvas><div id="sunInfo" class="sun-info"></div></div><div class="viz"><h3>시간을 움직여 빛 확인</h3><p class="small">녹색 구간은 선택한 촬영 조건을 충족하는 시간입니다.</p><canvas id="timeline" aria-label="하루 태양 고도와 적합 시간" class="timeline"></canvas><div class="sliderrow"><strong id="minuteLabel">'+fmt(min)+'</strong><input aria-label="촬영 시각" id="minute" type="range" min="0" max="1439" step="1" value="'+min+'"></div><p id="timeDesc" class="small"></p><div class="windowlist">'+p.windows.map(w=>'<button type="button" data-minute="'+w.best.minute+'">'+fmt(w.start)+'–'+fmt(w.end)+'</button>').join('')+'</div><div style="margin-top:16px"><button id="checkWeather" class="secondary">선택 시각 날씨 확인</button><p class="small" id="weather" style="margin-top:8px">날씨는 아직 조회하지 않았습니다.</p></div></div></div><div class="light-demo"><div><h3>이 방향에서 빛은 어떻게 보일까?</h3><strong id="lightSummary"></strong><p id="lightExplanation"></p><p class="small">실제 태양 고도와 카메라 방향차로 그린 밝기 원리 모식도입니다. 실제 장소·날씨·그림자의 예측 사진이 아닙니다.</p></div><canvas id="lightPreview" aria-label="선택된 태양 위치에 따른 피사체 조명 모식도"></canvas></div><details><summary>촬영 위치 지도 및 좌표</summary><p class="small">사진에 기록된 카메라 GPS '+s.camera.map(n=>n.toFixed(6)).join(', ')+' · 촬영 대상: '+esc(s.targetName)+(s.target?' · 기준점까지 '+Math.round(p.distance)+'m':' · 공개 사진 방위 '+Math.round(p.view)+'°')+'</p><div class="map-actions"><button class="secondary" id="loadMap">실제 지도 열기</button><a class="secondary" target="_blank" rel="noopener" href="'+esc(googleMapURL(s))+'">Google 지도</a></div><div id="mapPanel"></div><p class="small">지오태그는 과거 사진 촬영의 단서이며 현재 출입이나 정확한 시야를 보장하지 않습니다.</p></details><details open><summary>GenRank가 언급한 근거</summary>'+(source||'<p class="empty">관측 근거가 아직 없습니다.</p>')+ev.claims.map(q=>'<blockquote class="claim">'+esc(q.quote)+'<br><a class="source-link" href="'+esc(q.url)+'" target="_blank" rel="noopener">'+esc(q.week)+' · '+esc(q.model)+' 원문</a></blockquote>').join('')+'<p class="small">AI 답변은 품질 인증이 아닙니다. 사진의 빛 조건은 LightMap이 계산합니다.</p></details><details><summary>측정 주별 실제 언급 기록</summary>'+historyHTML(ev)+'</details>';
  $('loadMap').onclick=()=>{const a=s.camera,b=s.target||destination(s.camera,p.view,250),margin=.002,bbox=[Math.min(a[1],b[1])-margin,Math.min(a[0],b[0])-margin,Math.max(a[1],b[1])+margin,Math.max(a[0],b[0])+margin].join(',');const mapURL='https://www.openstreetmap.org/export/embed.html?bbox='+encodeURIComponent(bbox)+'&layer=mapnik&marker='+encodeURIComponent(a.join(','));$('mapPanel').innerHTML='<iframe title="'+esc(s.name)+' 촬영 위치 지도" loading="lazy" class="mapframe" src="'+esc(mapURL)+'"></iframe><p class="small">카메라 GPS 핀 · © <a class="source-link" href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap contributors</a>. <a class="source-link" href="https://www.openstreetmap.org/?mlat='+a[0]+'&mlon='+a[1]+'#map=17/'+a.join('/')+'" target="_blank" rel="noopener">전체 지도에서 열기</a></p>';$('loadMap').disabled=true;};
  const tick=()=>{
   const m=Number($('minute').value),sun=p.samples[m];$('minuteLabel').textContent=fmt(m);
   $('sunInfo').innerHTML='<span>카메라 '+compassName(p.view)+' '+Math.round(p.view)+'°</span><span>태양 '+Math.round(sun.az)+'°</span><span>고도 '+money(sun.alt)+'°</span><span>방향차 '+Math.round(sun.delta)+'°</span>';
   $('timeDesc').textContent=sun.match?'이 시각은 기하학적 조건 일치':'이 시각은 선택한 조명 조건 불일치';
   drawCompass(p,sun);drawTimeline(p,m);drawLightPreview(p,sun);drawMapRays(s,p,sun);
  };
  $('minute').addEventListener('input',tick);tick();
  $('saveShot').onclick=()=>{if(!p.best||!observed(s))return;const shot={id:selected,date:p.date,mode:p.mode,start:p.best.start,end:p.best.end};if(!saved.some(x=>x.id===shot.id&&x.date===shot.date&&x.mode===shot.mode)){saved=[...saved,shot].slice(0,24);persist()}drawSaved();$('saveShot').textContent='저장 완료';};
  $('checkWeather').onclick=async()=>{
   let seq=++weatherSeq;const m=Number($('minute').value);$('weather').textContent='실제 공개 예보를 조회 중…';$('checkWeather').disabled=true;
   try{let u=new URL('https://api.open-meteo.com/v1/forecast');u.search=new URLSearchParams({latitude:s.camera[0],longitude:s.camera[1],hourly:'cloud_cover,precipitation',timezone:'Asia/Seoul',start_date:p.date,end_date:p.date}).toString();let r=await fetch(u,{signal:AbortSignal.timeout(10000)});if(!r.ok)throw Error('예보 범위 또는 연결 오류');let j=await r.json(),key=p.date+'T'+fmt(Math.floor(m/60)*60),i=j.hourly.time.indexOf(key);if(i<0)throw Error('시간 데이터 없음');if(seq!==weatherSeq)return;
   $('weather').innerHTML='시간별 예보: 구름 '+esc(j.hourly.cloud_cover[i])+'% · 강수 '+esc(j.hourly.precipitation[i])+'mm · <a class="source-link" href="https://open-meteo.com/" target="_blank" rel="noopener">Open-Meteo</a> (실제 시야 보장 없음)';}
   catch{if(seq===weatherSeq)$('weather').textContent='예보를 불러오지 못했습니다. 날짜 범위와 네트워크를 확인하세요. 빛 계산은 계속 사용할 수 있습니다.'}finally{if(seq===weatherSeq)$('checkWeather').disabled=false;};
  };
 }
 function persist(){try{localStorage.setItem('lightmap-shots-v1',JSON.stringify(saved))}catch{}}
 function drawSaved(){
  $('savedCount').textContent=saved.length;
  $('savedList').innerHTML=saved.length?saved.map((x,i)=>'<div class="saved-entry"><div><b>'+esc(site(x.id).name)+'</b><br><span class="small">'+esc(x.date)+' · '+esc(MODES[x.mode].label)+' · '+fmt(x.start)+'–'+fmt(x.end)+'</span></div><button data-remove="'+i+'">삭제</button></div>').join(''):'<p class="empty">촬영 가이드에서 적합한 시간을 일정에 담아 보세요. 저장은 이 기기에서만 이뤄집니다.</p>';
  $('makePlan').disabled=!saved.length;
 }
 function download(name,content,type){const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([content],{type}));a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)}
 function makeSchedule(){
  const date=saved[0]?.date,city=site(saved[0]?.id)?.city;if(!date)return;const buffer=Math.min(120,Math.max(5,Number($('buffer').value)||30)),visit=15;
  const scoped=saved.filter(x=>x.date===date&&site(x.id).city===city),ids=new Set(),items=[];
  for(const x of scoped){if(ids.has(x.id))continue;ids.add(x.id);items.push(plan(site(x.id),date,x.mode,x.start,x.end))}
  const path=itinerary(items,buffer,visit);
  $('schedule').innerHTML='<p class="small">'+esc(date)+' · '+esc(city)+' · 촬영 15분 및 사용자 이동 여유 '+buffer+'분 가정. 실제 이동 시간·입장·출입 확인 필요.</p>'+(path.length?'<div class="schedule">'+path.map(x=>'<p><b>'+fmt(x.start)+'–'+fmt(x.end)+'</b> '+esc(site(x.id).name)+' · '+esc(MODES[x.mode].label)+'</p>').join('')+'</div><button class="secondary" id="calendar">달력 파일 저장 (.ics)</button>':'<p class="empty">조건을 충족하는 동선이 없습니다. 시간대를 늘려 보세요.</p>')+(path.length<saved.length?'<p class="small">다른 날짜·지역, 중복 지점 또는 시간이 겹친 '+(saved.length-path.length)+'개는 제외했습니다.</p>':'');
  if(path.length)$('calendar').onclick=()=>{const stamp=d=>d.toISOString().replace(/[-:]/g,'').replace(/\.\d{3}/,'');let events=path.map((x,i)=>['BEGIN:VEVENT','UID:'+Date.now()+'-'+i+'@lightmap','DTSTAMP:'+stamp(new Date()),'DTSTART:'+stamp(localDate(date,x.start)),'DTEND:'+stamp(localDate(date,x.end)),'SUMMARY:'+site(x.id).name+' 촬영 ('+MODES[x.mode].label+')','LOCATION:'+site(x.id).point,'DESCRIPTION:현재 개방·교통·날씨 확인 필요','END:VEVENT'].join('\r\n'));download('LightMap_'+date+'.ics',['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//LightMap//Photography//KO',...events,'END:VCALENDAR',''].join('\r\n'),'text/calendar;charset=utf-8')};
 }
 async function refresh(){if(location.protocol==='file:'){renderStatus();return}
  status='loading';renderStatus();try{const res=await fetch('/api/data',{signal:AbortSignal.timeout(70000),cache:'no-store'});if(!res.ok)throw Error();const v=await res.json();if(!Array.isArray(v.sites)||!Array.isArray(v.editions)||!Array.isArray(v.answers)||v.source!=='genrank_api_v2'||v.version!==BOOT.version)throw Error();data=v;status=v.status;setWeeks();update({keep:true})}catch{status='upstream_error';renderStatus()}
 }
 document.addEventListener('click',e=>{
  const a=e.target.closest('[data-mode],[data-select],[data-map-select],[data-minute],[data-remove],[data-apply-start]');if(!a)return;
  if(a.dataset.applyStart!==undefined){$('start').value=fmt(Number(a.dataset.applyStart));$('end').value=fmt(Number(a.dataset.applyEnd));update({scroll:true});}
  else if(a.dataset.mode){mode=a.dataset.mode;makeModes();update({keep:true});}
  else if(a.dataset.mapSelect){selectMap(a.dataset.mapSelect);}
  else if(a.dataset.select){if(e.ctrlKey||e.metaKey||e.shiftKey)return;e.preventDefault();selected=a.dataset.select;drawMapPreview();drawDetail();if(location.protocol!=='file:')history.replaceState(null,'','/places/'+selected+'/');$('detailSection').scrollIntoView({behavior:'smooth',block:'start'});}
  else if(a.dataset.minute){$('minute').value=a.dataset.minute;$('minute').dispatchEvent(new Event('input'))}
  else if(a.dataset.remove!==undefined){saved.splice(Number(a.dataset.remove),1);persist();drawSaved();$('schedule').innerHTML='';}
 });
 $('searchForm').addEventListener('submit',e=>{e.preventDefault();update({scroll:true})});
 $('refresh').onclick=refresh;$('makePlan').onclick=makeSchedule;
 $('city').addEventListener('change',()=>update());$('question').addEventListener('change',()=>update());$('measurementWeek').addEventListener('change',()=>update());setWeeks();makeModes();update({keep:!!selected});refresh();
})();
