import {readFile,writeFile,rename} from 'node:fs/promises';
import {sync} from '../src/genrank.mjs';
const path=new URL('../data/archive.json',import.meta.url);
const previous=JSON.parse(await readFile(path,'utf8'));
if(!process.env.GENRANK_API_KEY){console.error('GENRANK_API_KEY Secret is missing. No data changed.');process.exit(1)}
try {
 const limit=Math.min(78,Math.max(3,Number(process.env.LIGHTMAP_MAX_CALLS)||24));
 const result=await sync(previous,process.env.GENRANK_API_KEY,{limit,refreshLatest:false,fetcher:async(...args)=>{await new Promise(r=>setTimeout(r,6500));return fetch(...args)}});
 if(!result.archive.records.length)throw Error('NO_VALID_RECORDS');
 if(result.received||JSON.stringify(previous.measurementWeeks||[])!==JSON.stringify(result.archive.measurementWeeks||[])||JSON.stringify(previous.unavailable||[])!==JSON.stringify(result.archive.unavailable||[])){const tmp=new URL('../data/archive.tmp.json',import.meta.url);await writeFile(tmp,JSON.stringify(result.archive,null,2));await rename(tmp,path);}
 console.log('Validated records:',result.archive.records.length,'coverage:',result.covered+'/'+result.expected,'new:',result.received,'errors:',result.errors.map(e=>[e.week,e.slug,e.code]));
 if(result.errors.some(e=>e.code!=='UPSTREAM_404'||e.week===result.weeks[0])&&!result.received)process.exitCode=1;
 const missing=result.archive.unavailable||[];console.log('Historical questions temporarily unavailable (404; retry after 7 days):',missing.length);
}catch(e){console.error('Refresh failed:',e.message);process.exitCode=1}
