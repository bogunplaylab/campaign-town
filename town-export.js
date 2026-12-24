/* Export the whole diorama without UI or selection marks, using the same frame geometry as the board. */
(function(global){
 'use strict';
 const NS='http://www.w3.org/2000/svg',XLINK='http://www.w3.org/1999/xlink';
 const SCALE=2;
 const localDataPromises={};
 function img(src){return new Promise((resolve,reject)=>{const i=new Image();i.onload=()=>resolve(i);i.onerror=()=>reject(new Error('이미지를 읽을 수 없습니다.'));i.src=src;});}
 function blobData(blob){return new Promise((resolve,reject)=>{const r=new FileReader();r.onload=()=>resolve(r.result);r.onerror=()=>reject(new Error('이미지를 변환할 수 없습니다.'));r.readAsDataURL(blob);});}
 function loadLocalData(src){
  const theme=src.startsWith('assets/seaside/')?'seaside':src.startsWith('assets/forest/')?'forest':src.startsWith('assets/future/')?'future':'spring',key=theme==='spring'?'TOWN_EXPORT_ASSETS':'TOWN_EXPORT_'+theme.toUpperCase()+'_ASSETS',file=theme==='spring'?'export-assets.js':'export-assets-'+theme+'.js';
  if(global[key])return Promise.resolve(global[key]);
  if(!localDataPromises[key])localDataPromises[key]=new Promise((resolve,reject)=>{const s=document.createElement('script');s.src=new URL(file,location.href).href;s.onload=()=>global[key]?resolve(global[key]):reject(new Error('저장용 이미지 데이터가 없습니다.'));s.onerror=()=>reject(new Error('저장용 이미지 파일을 불러오지 못했습니다.'));document.head.appendChild(s);}).catch(e=>{delete localDataPromises[key];throw e;});
  return localDataPromises[key];
 }
 async function asset(src){
  if(/^data:image\//i.test(src))return src;
  if(location.protocol!=='file:'){
   try{const r=await fetch(new URL(src,location.href));if(!r.ok)throw new Error('asset');return await blobData(await r.blob());}catch(_){/* Use the included local fallback. */}
  }
  const data=await loadLocalData(src);
  if(!data[src])throw new Error('필요한 마을 그래픽을 찾지 못했습니다.');
  return data[src];
 }
 async function raster(src){
  if(!/^data:image\/svg\+xml/i.test(src))return src;
  const i=await img(src),c=document.createElement('canvas');c.width=i.naturalWidth||800;c.height=i.naturalHeight||450;
  const g=c.getContext('2d');if(!g)throw new Error('캔버스를 만들 수 없습니다.');g.drawImage(i,0,0,c.width,c.height);
  return c.toDataURL('image/png');
 }
 function svgEl(tag, attrs){const x=document.createElementNS(NS,tag);for(const [k,v] of Object.entries(attrs))x.setAttribute(k,v);return x;}
 function applyTone(clone){
  const preset=clone.getAttribute('data-color'),p=preset==='clear'?[1.14,1.07,1.015]:preset==='vivid'?[1.24,1.12,1.025]:null;if(!p)return;
  const [sat,con,bri]=p,filter=svgEl('filter',{id:'exportTone','color-interpolation-filters':'sRGB',x:'0%',y:'0%',width:'100%',height:'100%'});
  filter.appendChild(svgEl('feColorMatrix',{type:'saturate',values:sat}));const t=svgEl('feComponentTransfer',{});for(const ch of ['R','G','B'])t.appendChild(svgEl('feFunc'+ch,{type:'linear',slope:con*bri,intercept:.5*(1-con)*bri}));filter.appendChild(t);
  clone.querySelector('defs').appendChild(filter);clone.querySelectorAll('.scenery').forEach(e=>e.setAttribute('filter','url(#exportTone)'));
 }
 function prepare(scene){
  const clone=scene.cloneNode(true),theme=scene.getAttribute('data-theme')||'spring',seaside=theme==='seaside',WIDTH=Number(scene.getAttribute('data-town-width'))||(theme==='spring'?1946:1944),HEIGHT=Number(scene.getAttribute('data-town-height'))||(theme==='spring'?808:809);
  clone.removeAttribute('id');clone.setAttribute('viewBox','0 0 '+WIDTH+' '+HEIGHT);clone.setAttribute('width',WIDTH*SCALE);clone.setAttribute('height',HEIGHT*SCALE);clone.setAttribute('preserveAspectRatio','xMidYMid meet');
  clone.querySelectorAll('.hitshape, g[visibility="hidden"], g[pointer-events="none"][visibility]:not(.slot-glow)').forEach(e=>e.remove());
  clone.querySelectorAll('.preview-highlight').forEach(e=>e.classList.remove('preview-highlight'));
  // Move all independent objects into visible, non-overlapping positions for the saved still.
  const float=clone.querySelector('#balloonLayer')?.firstElementChild;
  if(float)float.setAttribute('transform',theme==='forest'?'translate(1180 8)':seaside?'translate(1107 4)':'translate(623 9)');
  const buses=clone.querySelector('#busLayer')?.children||[];
  if(theme==='forest'){if(buses[0]){buses[0].setAttribute('visibility','visible');buses[0].setAttribute('transform','translate(570 758)');}}
  else if(theme==='future'){[60,1460,790].forEach((x,i)=>{if(buses[i]){buses[i].setAttribute('visibility','visible');buses[i].setAttribute('transform','translate('+x+' 8)');}});}
  else (seaside?[155,820,1485]:[155,800,1370]).forEach((x,i)=>{const b=buses[i];if(b){b.setAttribute('visibility','visible');b.setAttribute('transform',seaside?'translate('+x+' 786)':'translate('+x+' '+(738-.056*x)+') scale('+(1.04-.000105*x)+')');}});
  applyTone(clone);return clone;
 }
 async function make(scene){
  const clone=prepare(scene),cache=new Map(),width=+clone.getAttribute('width'),height=+clone.getAttribute('height');
  await Promise.all(Array.from(clone.querySelectorAll('image')).map(async el=>{
   const src=el.getAttribute('href')||el.getAttributeNS(XLINK,'href');if(!src)return;
   if(!cache.has(src))cache.set(src,asset(src).then(raster));
   const embedded=await cache.get(src);el.setAttribute('href',embedded);el.setAttributeNS(XLINK,'xlink:href',embedded);
  }));
  const data=new XMLSerializer().serializeToString(clone);
  const url=URL.createObjectURL(new Blob([data],{type:'image/svg+xml;charset=utf-8'}));
  try{
   const i=await img(url),c=document.createElement('canvas');c.width=width;c.height=height;
   const g=c.getContext('2d');if(!g)throw new Error('저장용 캔버스를 만들 수 없습니다.');
   g.drawImage(i,0,0,c.width,c.height);
   // Check that the background actually rendered, to avoid silently returning an empty picture.
   const pixel=g.getImageData(10,10,1,1).data;if(pixel[3]===0)throw new Error('마을 배경을 합성하지 못했습니다.');
   return await new Promise((resolve,reject)=>c.toBlob(b=>b?resolve(b):reject(new Error('PNG 저장에 실패했습니다.')),'image/png'));
  }finally{URL.revokeObjectURL(url);}
 }
 global.TownExport={make,prepare};
})(globalThis);
