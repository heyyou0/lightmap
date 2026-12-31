import {readFile,writeFile,rename} from 'node:fs/promises';
import {randomUUID} from 'node:crypto';

// Pages' bundled Wrangler 3 does not parse JSON import attributes. Generate a
// plain ES module at build time, from the actual archived API responses.
export async function prepareArchive(){
 const input=new URL('../data/archive.json',import.meta.url);
 const output=new URL('../data/archive.generated.mjs',import.meta.url);
 const archive=JSON.parse(await readFile(input,'utf8'));
 if(archive.schema!==1||archive.source!=='genrank_api_v2'||!Array.isArray(archive.records))throw Error('INVALID_ARCHIVE');
 const tmp=new URL('../data/archive.generated.'+randomUUID()+'.tmp.mjs',import.meta.url);
 await writeFile(tmp,'// Generated from data/archive.json; do not edit.\nexport default '+JSON.stringify(archive)+';\n');
 await rename(tmp,output);
 return archive;
}
