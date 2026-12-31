import {norm,bearing,angularDistance} from "./solar.mjs";
// Navigation links use public, documented URL parameters; no map API credentials.
export function cameraHeading(site){return Number.isFinite(site.heading)?norm(site.heading):bearing(site.camera,site.target)}
export function streetViewURL(site,heading=cameraHeading(site)){
 const p=new URLSearchParams({api:'1',map_action:'pano',viewpoint:site.camera.join(','),heading:String(Math.round(norm(heading))),pitch:'0',fov:'80'});
 return 'https://www.google.com/maps/@?'+p;
}
export const roadViewURL=site=>'https://map.kakao.com/link/roadview/'+site.camera.join(',');
export const googleMapURL=site=>'https://www.google.com/maps/search/?'+new URLSearchParams({api:'1',query:site.camera.join(',')});
export function destination(point,heading,meters){
 const rad=Math.PI/180,r=6371008.8,d=meters/r,a=heading*rad,x=point[0]*rad,y=point[1]*rad;
 const lat=Math.asin(Math.sin(x)*Math.cos(d)+Math.cos(x)*Math.sin(d)*Math.cos(a));
 const lon=y+Math.atan2(Math.sin(a)*Math.sin(d)*Math.cos(x),Math.cos(d)-Math.sin(x)*Math.sin(lat));
 return [lat/rad,((lon/rad+540)%360)-180];
}
export function directionStyle(view,sun){
 const angle=norm(sun.az-view),delta=angularDistance(sun.az,view);
 if(sun.alt< -8)return {kind:'night',name:'어두운 하늘',angle,delta,note:'태양이 지평선 아래에 있어 직사광이 없습니다.'};
 if(sun.alt<0)return {kind:'blue',name:'박명',angle,delta,note:'직사광 대신 하늘의 산란광을 이용하는 시간입니다.'};
 if(delta<=35)return {kind:'back',name:'역광',angle,delta,note:'피사체 뒤쪽에 해가 있어 카메라 쪽 면이 어둡게 보일 수 있습니다.'};
 if(delta>=145)return {kind:'front',name:'순광',angle,delta,note:'카메라 뒤쪽에서 빛이 들어와 앞면이 고르게 밝아질 수 있습니다.'};
 return {kind:'side',name:'측면·사선 빛',angle,delta,note:'빛이 비스듬히 닿아 면마다 밝기와 그림자가 달라집니다.'};
}

// External Google Maps Directions opens a real route calculation; the local
// optimizer deliberately uses an explicit user transfer buffer instead.
export function directionsURL(sites,mode){
 if(sites.length<2)return googleMapURL(sites[0]);
 const p=new URLSearchParams({api:'1',origin:sites[0].camera.join(','),destination:sites.at(-1).camera.join(',')});
 if(mode)p.set('travelmode',mode==='foot'?'walking':'driving');
 if(sites.length>2)p.set('waypoints',sites.slice(1,-1).map(s=>s.camera.join(',')).join('|'));
 return 'https://www.google.com/maps/dir/?'+p;
}
