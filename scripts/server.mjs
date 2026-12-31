import {createServer} from 'node:http';
import {readFile,stat} from 'node:fs/promises';
import {resolve,extname,join} from 'node:path';
import {prepareArchive} from './prepare-archive.mjs';
await prepareArchive();
const {onRequestGet}=await import('../functions/api/data.js');
const root=resolve(import.meta.dirname,'../dist');
const mime={'.html':'text/html; charset=utf-8','.json':'application/json; charset=utf-8','.txt':'text/plain; charset=utf-8','.xml':'application/xml','.jpg':'image/jpeg','.png':'image/png','.css':'text/css; charset=utf-8','.js':'text/javascript; charset=utf-8'};
createServer(async(req,res)=>{
 try{const u=new URL(req.url,'http://localhost:8000');if(u.pathname==='/api/data'){const r=await onRequestGet({request:new Request(u.href),env:process.env});res.writeHead(r.status,Object.fromEntries(r.headers));res.end(await r.text());return}
 let path=resolve(root,'.'+decodeURIComponent(u.pathname));if(path!==root&&!path.startsWith(root+'/')){res.writeHead(403);res.end();return}
 if((await stat(path)).isDirectory())path=join(path,'index.html');
 const b=await readFile(path);res.writeHead(200,{'content-type':mime[extname(path)]||'application/octet-stream'});res.end(b)
 }catch{res.writeHead(404);res.end('Not found')}
}).listen(Number(process.env.PORT)||8000,()=>console.log('LightMap local server: http://localhost:'+(process.env.PORT||8000)));
