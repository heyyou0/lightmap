"""Explicit, occasional spatial refresh. No keys, no runtime public-API fanout.
Sources: Open-Meteo GLO-90 elevation, OSM map 0.6 small local extracts,
FOSSGIS OSRM car/foot table. Preserve measured data and distinguish missing.
Run from repository root: python3 scripts/spatial-refresh.py.
"""
import math,json,subprocess,urllib.parse,datetime,concurrent.futures,xml.etree.ElementTree as ET,time,os
from pathlib import Path
CAT=json.loads(subprocess.check_output(['node','--input-type=module','-e','import {CATALOG} from "./src/catalog.mjs"; console.log(JSON.stringify(CATALOG))']))
OUT=Path('data/spatial.json')
now=datetime.datetime.now(datetime.timezone.utc).isoformat()
prior=json.loads(OUT.read_text()) if OUT.exists() else {}
data={'generatedAt':now,'terrainSource':'https://open-meteo.com/en/docs/elevation-api','buildingSource':'https://www.openstreetmap.org/copyright','routingSource':'https://routing.openstreetmap.de/','profiles':prior.get('profiles',{}),'routes':prior.get('routes',{})}
rad=math.pi/180
def destination(p,a,d):
 lat,lon=p
 return [round(lat+math.cos(a*rad)*d/111195,6),round(lon+math.sin(a*rad)*d/(111195*math.cos(lat*rad)),6)]
def fetch(url):
 return subprocess.check_output(['curl','-fsSL','--max-time','22','--retry','1','--retry-delay','2','-A','LightMap spatial research snapshot (github.com/heyyou0/lightmap)',url],stderr=subprocess.DEVNULL)
def params(url,p):return url+'?'+urllib.parse.urlencode(p,safe=',;')
def terrain(p):
 radii=[100,250,500,1000,2000,4000];step=22.5
 coords=[p]+[destination(p,a*step,d) for a in range(16) for d in radii]
 url=params('https://api.open-meteo.com/v1/elevation',{'latitude':','.join(str(q[0]) for q in coords),'longitude':','.join(str(q[1]) for q in coords)})
 try:
  e=json.loads(fetch(url))['elevation']
  if len(e)!=len(coords) or not all(isinstance(v,(int,float)) and math.isfinite(v) for v in e):raise ValueError('bad elevations')
  angles=[round(max(-.8,max(math.degrees(math.atan2(z-e[0]-1.6,d)) for z,d in zip(e[1+i*6:7+i*6],radii))),2) for i in range(16)]
  return dict(step=step,angles=angles,center=e[0],distances=radii,elevations=e[1:],fetchedAt=now)
 except Exception as ex:print('terrain missing',p,str(ex)[:70],flush=True);return None
def local(p,q):return ((q[1]-p[1])*111195*math.cos(p[0]*rad),(q[0]-p[0])*111195)
def cross(a,b):return a[0]*b[1]-a[1]*b[0]
def ray_hit(poly,a):
 v=(math.sin(a*rad),math.cos(a*rad));ds=[]
 for q,r in zip(poly,poly[1:]):
  w=(r[0]-q[0],r[1]-q[1]);den=cross(v,w)
  if abs(den)<1e-8:continue
  t=cross(q,w)/den;u=cross(q,v)/den
  if t>=0 and 0<=u<=1:ds.append(t)
 return min(ds) if ds else None
def inside(poly):
 hit=False
 for a,b in zip(poly,poly[1:]):
  if (a[1]>0)!=(b[1]>0) and a[0]+(b[0]-a[0])*(-a[1])/(b[1]-a[1])>0:hit=not hit
 return hit
def buildings(p,reference):
 a=destination(p,225,325);b=destination(p,45,325)
 bbox=','.join(str(x) for x in [a[1],a[0],b[1],b[0]])
 try:
  root=ET.fromstring(fetch('https://api.openstreetmap.org/api/0.6/map?bbox='+bbox))
  nodes={n.get('id'):(float(n.get('lat')),float(n.get('lon'))) for n in root.findall('node')}
  rec=[]
  for w in root.findall('way'):
   tags={t.get('k'):t.get('v') for t in w.findall('tag')}
   if ('building' not in tags and 'building:part' not in tags) or tags.get('building')=='no':continue
   refs=[n.get('ref') for n in w.findall('nd')]
   if len(refs)<4 or refs[0]!=refs[-1] or not all(i in nodes for i in refs):continue
   poly=[local(p,nodes[i]) for i in refs]
   if inside(poly):continue # subject/observer building interior itself is not external obstruction
   if min(math.hypot(*q) for q in poly)>320:continue
   h=None;kind=None
   try:
    h=float(tags['height'].replace(' m','').strip());kind='height'
   except (ValueError,KeyError):
    try:h=float(tags['building:levels'])*3;kind='levels'
    except (ValueError,KeyError):pass
   if h is not None and not 1<=h<=650:h=None;kind=None
   rec.append((w.get('id'),poly,h,kind))
  grid=[];unknown=[];ids=set()
  for a in range(0,360,10):
   angle=0;uncertain=False
   for id,poly,h,kind in rec:
    d=ray_hit(poly,a)
    if d is None or d>250 or (reference=="target" and d<25):continue
    if h is None:uncertain=True;continue
    v=math.degrees(math.atan2(h-1.6,max(1,d)))
    if v>angle:angle=v
    ids.add(id)
   grid.append(round(angle,2));unknown.append(uncertain)
  return dict(step=10,angles=grid,unknown=unknown,footprints=len(rec),heightTagged=sum(x[3]=='height' for x in rec),levelEstimated=sum(x[3]=='levels' for x in rec),usedIds=sorted(ids),radius=250,nearExcluded=25 if reference=="target" else 0,bbox=bbox,fetchedAt=now)
 except Exception as ex:print('buildings missing',p,str(ex)[:70],flush=True);return None
def t_job(x):
 id,kind,p=x
 result=terrain(p);time.sleep(.4);return id,kind,result
def b_job(x):
 id,kind,p=x
 result=buildings(p,kind);time.sleep(1);return id,kind,result
def route_job(x):
 city,mode,sites=x
 coords=';'.join(f'{s["camera"][1]},{s["camera"][0]}' for s in sites)
 url=f'https://routing.openstreetmap.de/routed-{mode}/table/v1/driving/{coords}?annotations=duration,distance'
 try:
  r=json.loads(fetch(url))
  if r.get('code')!='Ok':raise ValueError(r.get('code'))
  result=dict(ids=[s['id'] for s in sites],durations=r['durations'],distances=r['distances'],snaps=[round(q['distance'],1) if q else None for q in r['sources']],fetchedAt=now)
  print('routes',city,mode,len(sites),flush=True)
 except Exception as ex: print('route missing',city,mode,str(ex)[:70],flush=True);result=None
 time.sleep(1.1);return city,mode,result
jobs=[(s['id'],kind,s[kind]) for s in CAT for kind in ('camera','target') if s.get(kind) and s['id'] not in ('lotte','busantower')]
cities={s['city']:[q for q in CAT if q['city']==s['city']] for s in CAT}
def save():
 OUT.write_text(json.dumps(data,ensure_ascii=False,separators=(',',':'))+'\n')
# Independent endpoints, bounded workers; persist after each successful result.
with concurrent.futures.ThreadPoolExecutor(max_workers=3) as te,concurrent.futures.ThreadPoolExecutor(max_workers=1) as be,concurrent.futures.ThreadPoolExecutor(max_workers=1) as re:
 fs={te.submit(t_job,j):'terrain' for j in jobs if not data['profiles'].get(j[0],{}).get(j[1],{}).get('terrain')}
 fs.update({be.submit(b_job,j):'buildings' for j in jobs if not data['profiles'].get(j[0],{}).get(j[1],{}).get('buildings')})
 fs.update({re.submit(route_job,(c,m,ss)):'route' for c,ss in cities.items() if len(ss)>1 for m in ('car','foot') if not data['routes'].get(c,{}).get(m)})
 for f in concurrent.futures.as_completed(fs):
  a,b,res=f.result();kind=fs[f]
  if kind=='route':
   if res:data['routes'].setdefault(a,{})[b]=res
  else:
   hit=data['profiles'].setdefault(a,{}).setdefault(b,{})
   if res:hit[kind]=res
   if res:print(kind,a,b,flush=True)
  save()
print('Complete',len(data['profiles']),len(data['routes']))
