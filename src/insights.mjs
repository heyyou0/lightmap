// Planning evidence intersects a verified GenRank answer with a geo-tagged photo.
// A window is feasible iff it has >= 5 consecutive one-minute observations.
export function scopedEvidence(data,slug='all',week=data.latest){
 const valid=data.source==='genrank_api_v2'&&!!week;
 const filter=e=>valid&&e.week===week&&(slug==='all'||e.slug===slug);
 const sites=new Map(data.sites.map(s=>[s.id,{...s,evidence:(s.weekly||[]).filter(e=>filter(e)&&e.mentions>0&&e.trials>0).map(e=>({...e,id:s.id,kind:'api_individual_week'})),claims:(s.claims||[]).filter(filter)}]));
 const answers=(data.answers||[]).filter(filter);
 return {sites,answers};
}
export function coverage(ids,answers){
 const set=new Set(ids),matching=answers.filter(a=>a.ids.some(id=>set.has(id)));
 return {count:matching.length,total:answers.length,matching};
}
export function windowCoverage(plans,start,end,answers=[]){
 const ids=plans.filter(p=>p.windows.some(w=>Math.min(w.end,end)-Math.max(w.start,start)>=4)).map(p=>p.id);
 return {start,end,ids,count:ids.length,answers:coverage(ids,answers).count};
}
export function optimizeWindow(plans,start,end,answers=[]){
 const duration=end-start;
 if(!Number.isInteger(start)||!Number.isInteger(end)||start<0||end>1439||duration<4)throw Error('INVALID_WINDOW');
 const current=windowCoverage(plans,start,end,answers);
 let best=current;
 for(let t=0;t+duration<=1439;t++){
  const v=windowCoverage(plans,t,t+duration,answers),delta=Math.abs(t-start),oldDelta=Math.abs(best.start-start);
  if(v.count>best.count||v.count===best.count&&v.answers>best.answers||v.count===best.count&&v.answers===best.answers&&delta<oldDelta)best=v;
 }
 return {current,best,shift:best.start-start,gained:best.ids.filter(x=>!current.ids.includes(x)),lost:current.ids.filter(x=>!best.ids.includes(x))};
}
// Weekly records are kept distinct. Missing editions are null, a measured no-mention is zero.
export function weeklySeries(weekly,slug,weeks=[]){
 const indexed=new Map(weekly.filter(r=>r.slug===slug).map(r=>[r.week,r]));
 const dates=[...new Set([...weeks,...indexed.keys()])].sort().reverse();
 return dates.map(week=>{const r=indexed.get(week);return {week,record:r||null,rate:r&&r.trials>0?r.mentions/r.trials:null}});
}

// Reuse the user's date/light geometry across measurement editions; never treat a
// missing or failed question as a measured zero. Denominator is question-answer
// records mentioning >=1 verified viewpoint in this region, not all tourists.
export function weeklyOpportunities(data,plans,slug='all'){
 const regionIds=new Set(plans.map(p=>p.id)),eligible=new Set(plans.filter(p=>p.best).map(p=>p.id));
 const weeks=[...new Set([...(data.measurementWeeks||[]),...(data.editions||[]).map(e=>e.week)])].sort().reverse();
 return weeks.map(week=>{
  const edition=(data.editions||[]).find(e=>e.week===week);
  const questions=(edition?.questions||[]).filter(q=>slug==='all'||q.slug===slug);
  const collected=questions.filter(q=>q.collected).length,expected=slug==='all'?(edition?.questions.length||3):1;
  const rows=(data.answers||[]).filter(a=>a.week===week&&(slug==='all'||a.slug===slug));
  const mapped=rows.filter(a=>a.ids.some(id=>regionIds.has(id)));
  const observed=[...new Set(mapped.flatMap(a=>a.ids.filter(id=>regionIds.has(id))))];
  const possible=observed.filter(id=>eligible.has(id));
  const feasible=mapped.filter(a=>a.ids.some(id=>eligible.has(id)));
  return {week,collected,expected,normal:rows.length,mapped:mapped.length,feasible:feasible.length,observed,possible,rate:mapped.length?feasible.length/mapped.length:null};
 });
}

// Explicit, independently reproducible counterfactual: keep geometry and user
// constraints fixed, change only the actual answers in each measured edition.
export function answerImpact(answers,regionIds,eligibleIds){
 const region=new Set(regionIds),eligible=new Set(eligibleIds);
 return answers.filter(a=>a.ids.some(id=>region.has(id))).map(a=>({
  ...a,matched:a.ids.filter(id=>region.has(id)),possible:a.ids.filter(id=>eligible.has(id))
 }));
}
