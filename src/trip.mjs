// Exact single-day photo itinerary with immutable, geographically anchored
// appointments. A goal is earned only by an uninterrupted visit inside a
// measured light window. Fixed blocks reserve the entire interval.
// Within each gap, earlier arrival at (goal mask, location) dominates later
// arrival; at an appointment all surviving states share location and time.
export function validateTrip(start,end,goals,{visit=15,anchors=[],before=0,after=0}={}){
 if(!Number.isInteger(start)||!Number.isInteger(end)||start<0||end>1439||start>=end||!Array.isArray(goals)||goals.length<1||goals.length>4||new Set(goals).size!==goals.length||!Number.isInteger(visit)||visit<5||visit>120||!Number.isInteger(before)||before<0||before>120||!Number.isInteger(after)||after<0||after>120||!Array.isArray(anchors)||anchors.length>4)throw Error('INVALID_TRIP');
 if(anchors.some(a=>typeof a.id!=='string'||!a.id||!Number.isInteger(a.start)||!Number.isInteger(a.end)||a.start<0||a.end>1439||a.start>=a.end))throw Error('INVALID_ANCHOR');
 const sorted=[...anchors].sort((a,b)=>a.start-b.start||a.end-b.end);
 if(sorted.some((a,i)=>i&&sorted[i-1].end>a.start))throw Error('OVERLAPPING_ANCHORS');
 return sorted;
}

function tripSolver(plans,goals,transfer,opts){
 const n=1<<goals.length,visit=opts.visit??15,access=opts.access||{},origin=opts.origin||'',destination=opts.destination||'';
 const travel=(a,b)=>!a||!b||a===b?0:transfer(a,b);
 const choices=plans.flatMap(p=>{
  const i=goals.indexOf(p.mode),a=access[p.id];if(i<0||a?.excluded)return [];
  const windows=p.windows.map(w=>({start:Math.max(w.start,a?.start??0),end:Math.min(w.end,a?.end??1439)})).filter(w=>w.end-w.start>=visit).sort((a,b)=>a.start-b.start);
  return windows.length?[{id:p.id,mode:p.mode,bit:1<<i,windows}]:[];
 });
 const count=mask=>goals.reduce((v,_,i)=>v+((mask>>i)&1),0);
 // All masks that reach the next immutable event are propagated, not only
 // the locally best mask: a later gap may support different goals.
 function gap(initial,limit,target){
  const states=Array.from({length:n},()=>new Map());
  for(const [mask,s] of initial)states[mask].set(s.last,s);
  for(let mask=0;mask<n;mask++)for(const [last,s] of states[mask]){
   for(const p of choices){
    if(mask&p.bit)continue;
    const t=travel(last,p.id);if(!Number.isFinite(t)||t<0)continue;
    const arrive=s.finish+t;
    for(const w of p.windows){
     const start=Math.max(arrive,w.start),end=start+visit;
     if(end>Math.min(limit,w.end))continue;
     const next=states[mask|p.bit],old=next.get(p.id);
     if(!old||end<old.finish)next.set(p.id,{finish:end,last:p.id,path:[...s.path,{kind:'shot',id:p.id,mode:p.mode,start,end}]});
     break;
    }
   }
  }
  const output=new Map();
  for(let mask=0;mask<n;mask++)for(const [last,s] of states[mask]){
   const t=travel(last,target);if(!Number.isFinite(t)||t<0||s.finish+t>limit)continue;
   const finish=s.finish+t,old=output.get(mask);
   if(!old||finish<old.finish)output.set(mask,{...s,finish,last:target||last});
  }
  return output;
 }
 function at(start,end,anchors){
  let initial=new Map([[0,{finish:start,last:origin,path:[]}]]);
  for(const a of anchors){
   if(a.start<start||a.end>end)return [];
   const reached=gap(initial,a.start,a.id);
   if(!reached.size)return [];
   initial=new Map([...reached].map(([mask,s])=>[mask,{finish:a.end,last:a.id,path:[...s.path,{kind:'fixed',id:a.id,start:a.start,end:a.end,label:a.label||'고정 일정'}]}]));
  }
  return [...gap(initial,end,destination)].map(([mask,s])=>({feasible:true,start,end,finish:s.finish,mask,count:count(mask),missing:goals.filter((_,i)=>!(mask&(1<<i))),events:s.path,path:s.path.filter(p=>p.kind==='shot')}));
 }
 return at;
}

export function fixedTrip(plans,goals,start,end,transfer,options={}){
 const anchors=validateTrip(start,end,goals,options);
 const results=tripSolver(plans,goals,transfer,options)(start,end,anchors);
 return results.sort((a,b)=>b.count-a.count||a.finish-b.finish||a.mask-b.mask)[0]||null;
}

// Objective: (1) maximize distinct requested photo goals, (2) minimize total
// additional minutes outside the original travel interval, (3) prefer fewer
// changed boundaries, then less early departure, then earliest completion.
// For every permitted departure minute, a single DP to the latest permitted
// return produces the earliest return for each mask. This is exact under the
// stated static, minute-resolution travel/light model, with no hidden cap.
export function repairTrip(plans,goals,start,end,transfer,options={}){
 const anchors=validateTrip(start,end,goals,options),before=Math.min(start,options.before??0),after=Math.min(1439-end,options.after??0);
 const at=tripSolver(plans,goals,transfer,options);
 function decorate(r,early){
  const late=Math.max(0,r.finish-end);
  return {...r,end:end+late,before:early,after:late,added:early+late};
 }
 const current=at(start,end,anchors).map(r=>decorate(r,0)).sort((a,b)=>b.count-a.count||a.finish-b.finish||a.mask-b.mask)[0]||null;
 let best=current,evaluated=1;
 const rank=(a,b)=>b.count-a.count||a.added-b.added||Number(a.before>0&&a.after>0)-Number(b.before>0&&b.after>0)||a.before-b.before||a.finish-b.finish||a.mask-b.mask;
 if(!current||current.count<goals.length){
  for(let early=0;early<=before;early++){
   if(best?.count===goals.length&&early>best.added)break;
   if(early===0&&after===0)continue;
   evaluated++;
   for(const r of at(start-early,end+after,anchors)){
    const candidate=decorate(r,early);
    if(!best||rank(candidate,best)<0)best=candidate;
   }
  }
 }
 return {current,best,anchors,limits:{before,after},evaluated};
}

// When even a photo-free itinerary is impossible, report the first locked
// boundary that cannot be reached, using exactly the same travel assumptions.
export function tripConflict(start,end,transfer,{anchors=[],origin='',destination=''}={}){
 const travel=(a,b)=>!a||!b||a===b?0:transfer(a,b);
 let last=origin,t=start;
 for(const a of [...anchors,{id:destination,start:end,end,label:'여행 종료'}]){
  const delta=travel(last,a.id),arrive=t+delta;
  if(!Number.isFinite(delta)||delta<0)return {kind:'unreachable',from:last,to:a.id,deadline:a.start};
  if(arrive>a.start||a.end>end)return {kind:'late',from:last,to:a.id,deadline:a.start,arrive,shortage:Math.max(arrive-a.start,a.end-end)};
  last=a.id;t=a.end;
 }
 return null;
}

// Counterfactuals are reruns with exactly the same travel constraints and
// only actual model/question/week candidate IDs changed; no synthetic places.
export function tripAnswerImpact(data,allPlans,goals,start,end,transfer,options,week,slug='all'){
 const rows=(data.answers||[]).filter(a=>slug==='all'||a.slug===slug);
 const eligible=new Set(allPlans.map(p=>p.id)),cache=new Map();
 const solve=ids=>{
  const key=[...new Set(ids)].filter(id=>eligible.has(id)).sort().join('|');
  if(!key)return null;
  if(!cache.has(key))cache.set(key,fixedTrip(allPlans.filter(p=>key.split('|').includes(p.id)),goals,start,end,transfer,options));
  return cache.get(key);
 };
 const selected=rows.filter(a=>a.week===week).map(a=>({...a,matched:[...new Set(a.ids.filter(id=>eligible.has(id)))]})).filter(a=>a.matched.length);
 const perAnswer=selected.map(a=>({...a,result:solve(a.matched)}));
 const best=perAnswer.filter(a=>a.result).sort((a,b)=>b.result.count-a.result.count||String(a.model).localeCompare(String(b.model))||String(a.slug).localeCompare(String(b.slug)))[0]||null;
 const unionIds=[...new Set(selected.flatMap(a=>a.matched))];
 const union=solve(unionIds);
 const questionImpact=[...new Set(selected.map(a=>a.slug))].map(q=>({slug:q,without:solve(selected.filter(a=>a.slug!==q).flatMap(a=>a.matched))})).filter(x=>x.without&&union&&x.without.count<union.count);
 const weeks=(data.editions||[]).map(e=>{
  const adapted=rows.filter(a=>a.week===e.week),ids=[...new Set(adapted.flatMap(a=>a.ids).filter(id=>eligible.has(id)))];
  return {week:e.week,connected:ids.length,normal:adapted.length,collected:(e.questions||[]).filter(q=>q.collected&&(slug==='all'||q.slug===slug)).length,result:solve(ids)};
 }).sort((a,b)=>b.week.localeCompare(a.week));
 return {answers:perAnswer,solos:perAnswer.length,best,union,unionIds,questionImpact,weeks};
}
