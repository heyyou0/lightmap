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
export function optimizeGoalJourney(plans,goals,start,end,transfer,options={}){
 const current=goalJourney(plans,goals,start,end,transfer,options),duration=end-start,visit=options.visit??15;
 let best=current;const starts=[];for(let t=0;t+duration<=1439;t++)if(t!==start)starts.push(t);
 starts.sort((a,b)=>Math.abs(a-start)-Math.abs(b-start)||a-b);
 // Higher bound uses independent goals; only search windows that could improve.
 // Scanning in increasing displacement guarantees the least shift among ties.
 for(const t of starts){if(best.count===goals.length)break;
  const possible=new Set(plans.filter(p=>goals.includes(p.mode)&&!options.access?.[p.id]?.excluded&&p.windows.some(w=>Math.min(w.end,t+duration,options.access?.[p.id]?.end??1439)-Math.max(w.start,t,options.access?.[p.id]?.start??0)>=visit)).map(p=>p.mode));
  if(possible.size<=best.count)continue;
  const result=goalJourney(plans,goals,t,t+duration,transfer,options);if(result.count>best.count)best=result;
 }
 return {current,best,shift:best.start-start};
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
