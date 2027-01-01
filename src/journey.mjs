// Exact earliest-finish DP: one shot per requested lighting goal, optional
// directional origin/destination, per-site access windows, and dwell duration.
// A state (goal mask,last location) with earlier completion dominates later
// completion: waiting is permitted, travel time and access windows are fixed.
export function goalJourney(plans,goals,start,end,transfer,{visit=15,origin='',destination='',access={}}={}){
 if(!goals.length||goals.length>4||new Set(goals).size!==goals.length||!Number.isInteger(start)||!Number.isInteger(end)||start<0||end>1439||start>=end||!Number.isInteger(visit)||visit<5||visit>120)throw Error('INVALID_JOURNEY');
 const travel=(a,b)=>!a||!b||a===b?0:transfer(a,b);
 const n=1<<goals.length,states=Array.from({length:n},()=>new Map());
 const choices=plans.flatMap(p=>{const i=goals.indexOf(p.mode),a=access[p.id];if(i<0||a?.excluded)return [];return [{id:p.id,mode:p.mode,bit:1<<i,windows:p.windows.map(w=>({start:Math.max(w.start,a?.start??0),end:Math.min(w.end,a?.end??1439)})).filter(w=>w.end-w.start>=visit)}]});
 states[0].set(origin||'',{finish:start,path:[]});
 let best={path:[],finish:start,mask:0},bestCount=0;
 for(let mask=0;mask<n;mask++)for(const [last,s] of states[mask]){
  const tail=travel(last,destination),count=s.path.length;
  if(Number.isFinite(tail)&&s.finish+tail<=end&&(count>bestCount||count===bestCount&&s.finish+tail<best.finish)){best={...s,finish:s.finish+tail,mask};bestCount=count;}
  for(const p of choices){if(mask&p.bit)continue;const gap=travel(last,p.id);if(!Number.isFinite(gap)||gap<0)continue;
   for(const w of p.windows){const a=Math.max(w.start,s.finish+gap),b=a+visit;if(b>Math.min(end,w.end))continue;
    const next=states[mask|p.bit],old=next.get(p.id);if(!old||b<old.finish){next.set(p.id,{finish:b,path:[...s.path,{id:p.id,mode:p.mode,start:a,end:b}]});}break;
   }
  }
 }
 return {start,end,finish:best.finish,path:best.path,count:bestCount,missing:goals.filter((g,i)=>!(best.mask&(1<<i))),visit};
}
// Enumerate in displacement order once: each improvement is the smallest
// shift capable of attaining that goal count. This gives exact bounded and
// unrestricted alternatives without scanning the day twice.
export function journeyAlternatives(plans,goals,start,end,transfer,options={}){
 const current=goalJourney(plans,goals,start,end,transfer,options),duration=end-start,visit=options.visit??15;
 const maxShift=Number.isFinite(options.maxShift)?Math.max(0,Math.min(1439,Math.floor(options.maxShift))):1439;
 let best=current,bounded=current;const starts=[];
 for(let t=0;t+duration<=1439;t++)if(t!==start)starts.push(t);
 starts.sort((a,b)=>Math.abs(a-start)-Math.abs(b-start)||a-b);
 for(const t of starts){if(best.count===goals.length)break;
  const possible=new Set(plans.filter(p=>goals.includes(p.mode)&&!options.access?.[p.id]?.excluded&&p.windows.some(w=>Math.min(w.end,t+duration,options.access?.[p.id]?.end??1439)-Math.max(w.start,t,options.access?.[p.id]?.start??0)>=visit)).map(p=>p.mode));
  if(possible.size<=best.count)continue;
  const result=goalJourney(plans,goals,t,t+duration,transfer,options);
  if(result.count>best.count){best=result;if(Math.abs(t-start)<=maxShift)bounded=result;}
 }
 return {current,bounded,unlimited:best,maxShift};
}
export function optimizeGoalJourney(plans,goals,start,end,transfer,options={}){
 const {current,bounded}=journeyAlternatives(plans,goals,start,end,transfer,options);
 return {current,best:bounded,shift:bounded.start-start};
}
// Explicit same-candidate comparison across standardized scenarios. No
// synthetic recommendation data: candidates must occur in actual API answers.
export function benchmarkJourneys(data,catalog,makePlan,makeTransfer,date,week,slug='all'){
 const goals=['front','side','silhouette','blue'],windows=[[540,810],[780,1050],[870,1140]],rows=(data.answers||[]).filter(a=>a.week===week&&(slug==='all'||a.slug===slug)),ids=new Set(rows.flatMap(a=>a.ids));
 const cities=[...new Set(catalog.map(s=>s.city))],scenarios=[];
 for(const city of cities){
  const places=catalog.filter(s=>s.city===city&&ids.has(s.id));
  if(!places.length)continue;
  const plans=places.flatMap(s=>goals.map(g=>makePlan(s,date,g))),transfer=makeTransfer(places);
  for(const [start,end] of windows){
   const {current,bounded,unlimited}=journeyAlternatives(plans,goals,start,end,transfer,{visit:15,maxShift:30});
   scenarios.push({city,sites:places.length,start,end,current:current.count,bounded:bounded.count,unlimited:unlimited.count,boundedShift:bounded.start-start,unlimitedShift:unlimited.start-start});
  }
 }
 const n=scenarios.length,mean=k=>n?scenarios.reduce((sum,r)=>sum+r[k],0)/n:null,full=k=>scenarios.filter(r=>r[k]===4).length,improved=k=>scenarios.filter(r=>r[k]>r.current).length;
 return {date,week,slug,scenarios,cities:cities.length,covered:new Set(scenarios.map(r=>r.city)).size,n,means:{current:mean('current'),bounded:mean('bounded'),unlimited:mean('unlimited')},full:{current:full('current'),bounded:full('bounded'),unlimited:full('unlimited')},improved:{bounded:improved('bounded'),unlimited:improved('unlimited')},maxShift:n?Math.max(...scenarios.map(r=>Math.abs(r.unlimitedShift))):null};
}
// One observation = a normal model-question-week response. Compare the exact
// combination of selected goals across editions, keeping trip constraints fixed.
export function journeyAnswerEvidence(data,plans,goals,start,end,transfer,options={},slug='all'){
 const byId=new Map();for(const p of plans){if(!byId.has(p.id))byId.set(p.id,[]);byId.get(p.id).push(p);}
 const rows=(data.answers||[]).filter(a=>slug==='all'||a.slug===slug),result=[],cache=new Map();
 for(const a of rows){const ids=[...new Set(a.ids.filter(id=>byId.has(id)))].sort();if(!ids.length)continue;const key=ids.join('|');if(!cache.has(key))cache.set(key,goalJourney(ids.flatMap(id=>byId.get(id)),goals,start,end,transfer,options));const r=cache.get(key);result.push({...a,matched:ids,count:r.count,missing:r.missing});}
 const weeks=[...new Set([...(data.measurementWeeks||[]),...(data.editions||[]).map(e=>e.week)])].sort().reverse();
 const editions=weeks.map(week=>{const observations=result.filter(r=>r.week===week),ed=data.editions.find(e=>e.week===week),collected=(ed?.questions||[]).filter(q=>q.collected&&(slug==='all'||q.slug===slug)).length;return {week,collected,normal:rows.filter(a=>a.week===week).length,mapped:observations.length,full:observations.filter(a=>a.count===goals.length).length,none:observations.filter(a=>a.count===0).length,partial:observations.filter(a=>a.count>0&&a.count<goals.length).length};});
 return {rows:result,editions,mapped:result.length,full:result.filter(a=>a.count===goals.length).length,none:result.filter(a=>a.count===0).length};
}

// Hourly forecast screening: each entire shooting minute must belong to a
// returned hour with finite values, no measurable precipitation and <=70%
// cloud cover. Weather forecasts are coarse, not a prediction of photo quality.
export function forecastWindows(plans,forecast,date,{cloudMax=70,rainMax=0.1}={}){
 return plans.flatMap(p=>{
  const h=forecast[p.id];if(!h||!Array.isArray(h.time))return [];
  const ok=new Set();
  for(let i=0;i<h.time.length;i++){
   const t=h.time[i],c=h.cloud_cover?.[i],r=h.precipitation?.[i];
   if(typeof t==='string'&&t.startsWith(date+'T')&&Number.isFinite(c)&&Number.isFinite(r)&&c<=cloudMax&&r<rainMax)ok.add(Number(t.slice(11,13)));
  }
  const windows=[];
  for(const w of p.windows){let start=null;
   for(let m=w.start;m<w.end;m++)if(ok.has(Math.floor(m/60))){if(start===null)start=m;}else if(start!==null){windows.push({start,end:m});start=null;}
   if(start!==null)windows.push({start,end:w.end});
  }
  return [{...p,windows}];
 });
}

// Diagnose a concrete observed comparison, rather than inferring a reason
// from an aggregate. Only accepted API candidates are passed in for this week.
// A missing goal alone is tested independently to distinguish a hard time
// constraint from a joint scheduling trade-off (ties may allow another order).
export function explainJourneyCase(observedPlans,goals,current,recommended,transfer,options,answerRows){
 const rows=answerRows.filter(a=>Array.isArray(a.matched)&&a.matched.length).sort((a,b)=>b.count-a.count||String(a.model).localeCompare(String(b.model))||String(a.slug).localeCompare(String(b.slug)));
 const answer=rows[0]||null;
 const solo=answer?goalJourney(observedPlans.filter(p=>answer.matched.includes(p.id)),goals,current.start,current.end,transfer,options):null;
 const recovered=current.missing.filter(g=>!recommended.missing.includes(g));
 const failures=current.missing.map(goal=>{
  const allowed=observedPlans.filter(p=>p.mode===goal&&!options.access?.[p.id]?.excluded);
  const individual=goalJourney(allowed,[goal],current.start,current.end,transfer,options);
  const shot=recommended.path.find(p=>p.mode===goal)||null;
  if(individual.count)return {goal,kind:'joint',shot,individual:individual.path[0]};
  const later=goalJourney(allowed,[goal],current.start,1439,transfer,options);
  return {goal,kind:later.count&&later.finish>current.end?'after-end':'unavailable',shot,earliest:later.count?later.path[0]:null,earliestFinish:later.count?later.finish:null};
 });
 return {answer,solo,fixed:current,recommended,recovered,failures,checkedAnswers:rows.length,
  unionGain:solo?current.count-solo.count:null,timeGain:recommended.count-current.count,shift:recommended.start-current.start};
}
