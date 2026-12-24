'use strict';
const $=s=>document.querySelector(s), $$=s=>Array.from(document.querySelectorAll(s));
const live=TownDB.live;
const canvas=$('#canvas'), ctx=canvas.getContext('2d'), layer=document.createElement('canvas'), paint=layer.getContext('2d');
const clone=v=>JSON.parse(JSON.stringify(v)), clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const SPRING_CATALOG=[
 {id:'building',name:'건물 전광판',ids:[1,2,3,4],shape:'wide'},
 {id:'stop',name:'버스정류장 광고판',ids:[8,9,10,11],shape:'portrait'},
 {id:'stand',name:'거리 입간판',ids:[16,17,18],shape:'portrait'},
 {id:'festival',name:'축제 무대',ids:[19,20],shape:'wide'},
 {id:'street',name:'거리 현수막',ids:[5,6,7],shape:'banner'},
 {id:'balloon',name:'풍선 현수막',ids:[21],shape:'banner'},
 {id:'bus',name:'움직이는 버스 광고판',ids:[22,23,24],shape:'banner'},
 {id:'park',name:'공원 원형 팻말',ids:[12,13,14,15],shape:'circle'}
];
const SEASIDE_CATALOG=SPRING_CATALOG.map(c=>({...c,name:({building:'건물 옥외 간판',stop:'해변 광고판',stand:'거리 입간판',festival:'축제 무대',street:'거리 현수막',balloon:'풍선 현수막',bus:'움직이는 유람선 광고판',park:'원형 팻말'})[c.id]}));
const FOREST_CATALOG=SPRING_CATALOG.map(c=>({...c,name:({building:'버섯집·나무집 간판',stop:'숲길 광고판',stand:'숲속 입간판',festival:'축제 무대',street:'숲속 현수막',balloon:'풍선 현수막',bus:'움직이는 기차 광고판',park:'원형 팻말'})[c.id]}));
const FUTURE_CATALOG=SPRING_CATALOG.map(c=>({...c,ids:c.id==='street'?[5,6,7,21]:c.id==='balloon'?[24]:c.id==='bus'?[22,23]:c.ids,name:({building:'건물 디지털 전광판',stop:'광장 디지털 광고판',stand:'디지털 안내판',festival:'디지털 축제 무대',street:'디지털 표어 전광판',balloon:'UFO 홀로그램',bus:'움직이는 광고 비행선',park:'원형 디지털 로고판'})[c.id]}));
const THEME_CATALOGS={spring:SPRING_CATALOG,seaside:SEASIDE_CATALOG,forest:FOREST_CATALOG,future:FUTURE_CATALOG};
let activeTheme='spring',CATALOG=SPRING_CATALOG;
function configureStudentTheme(key){
 activeTheme=normalizeTheme(key);CATALOG=THEME_CATALOGS[activeTheme];
}
const allowed={poster:['building','stop','stand','festival'],banner:['street','balloon','bus'],logo:['park']};
const colors=['#ffffff','#fff6d3','#f4c94e','#f48b62','#e54848','#f7a5cd','#af83cc','#8ec5f0','#245eae','#5aaad0','#aee0b9','#64b65d','#28774b','#79583f','#24272d'];
let student=null,kind=null,slot=null,category=null,round=false,W=900,H=900;
const emptyModel=()=>({bg:'#ffffff',bgBase:'#ffffff',bgTint:45,objects:[]});
let model=emptyModel(), undoStack=[],redoStack=[],selected=-1,tool='pen',color='#214c3b',shapeColor='#214c3b',shapeTint=25,shapeStroke=8,pen=10,eraser=30,shape='rect',fill='fill',font='sans-serif',textSize=65,gesture=null;
let currentScreen='welcome',previewData=null,toastTimer=null,submitted=false;
let session=null,slotOccupancy={},studentWatch=[],busy=false,connected=!live,resumeTo='type',draftTimer=null,bitmapCache=null;
function statusError(e){toast(TownDB.normalizeError(e))}
function stopStudentWatch(){studentWatch.forEach(off=>off());studentWatch=[]}
function draftKey(){return student&&slot&&session?'town-draft:'+student.c+':'+session.epoch+':'+student.n+':'+slot.id:null}
function saveDraftNow(){
 const key=draftKey();if(!live||!key)return;
 try{const json=JSON.stringify(model);if(json.length<=1800000)localStorage.setItem(key,json)}catch(_){}
}
function queueDraft(){if(!live||!student||!slot||!session||gesture||currentScreen!=='editor')return;clearTimeout(draftTimer);draftTimer=setTimeout(saveDraftNow,400)}
function clearDraft(){clearTimeout(draftTimer);const key=draftKey();if(key)try{localStorage.removeItem(key)}catch(_){}}
function decodeModel(s){try{const v=JSON.parse(s);if(v&&typeof v.bg==='string'&&typeof v.bgBase==='string'&&Array.isArray(v.objects)&&v.objects.every(x=>x&&['stroke','shape','text'].includes(x.type))&&(!v.baseImage||(typeof v.baseImage==='string'&&/^data:image\/(png|jpeg|webp);base64,/.test(v.baseImage)&&v.baseImage.length<=400000)))return v}catch(_){}return null}
function refreshTypeAvailability(){
 if(!live)return;
 $$('[data-kind]').forEach(b=>{
  const ids=CATALOG.filter(c=>allowed[b.dataset.kind].includes(c.id)).flatMap(c=>c.ids),free=ids.filter(id=>!slotOccupancy[id]).length;
  b.disabled=busy||free===0;b.querySelector('.type-count').textContent=free===0?'모두 배정됨':free+'개 남음 / '+ids.length+'개';
 });
}
function onClassMeta(m){
 if(!student||!session)return;
 if(!m||m.epoch!==session.epoch||normalizeTheme(m.theme)!==activeTheme){
  clearDraft();stopStudentWatch();student=null;slot=null;session=null;slotOccupancy={};submitted=false;busy=false;closeSubmitNotice();closeEntryConfirm();go('welcome');toast('수업 설정이 바뀌었어요. 다시 참여해 주세요.');return;
 }
 session=m;
 if(m.status==='ended'&&currentScreen!=='finished'){
  resumeTo=currentScreen;saveDraftNow();closeSubmitNotice();go('finished');
 }else if(m.status==='open'&&currentScreen==='finished'){
  go(slot?(['editor','preview'].includes(resumeTo)?resumeTo:'editor'):'type');toast('제작을 다시 할 수 있어요!');
 }
}
function startStudentWatch(){
 stopStudentWatch();const c=student.c;
 studentWatch.push(TownDB.subscribe('student',c,'meta',onClassMeta,statusError));
 studentWatch.push(TownDB.subscribe('student',c,'booking/slots',data=>{slotOccupancy=data||{};if(currentScreen==='type')refreshTypeAvailability();else if(currentScreen==='place')showPlaces();},statusError));
 studentWatch.push(TownDB.subscribeConnection('student',v=>{connected=v;}));
}
window.addEventListener('pagehide',saveDraftNow);

function toast(t){$('#toast').textContent=t;$('#toast').classList.add('show');clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('#toast').classList.remove('show'),2300)}
function go(name){currentScreen=name;document.body.classList.toggle('welcome-mode',name==='welcome');document.body.classList.toggle('finish-mode',name==='finished');$$('.screen').forEach(e=>e.classList.toggle('active',e.id===name));if(name==='editor')requestAnimationFrame(fitCanvas);if(name==='type')refreshTypeAvailability()}
for(let n=1;n<=30;n++){const e=document.createElement('option');e.value=n;e.textContent=n+'번';$('#studentNo').appendChild(e)}
let pendingEntry=null;
function closeEntryConfirm(){pendingEntry=null;$('#entryConfirm').hidden=true;$('#welcome').removeAttribute?.('inert');$('#entryError').hidden=true}
$('#entry').addEventListener('submit',e=>{
 e.preventDefault();
 const c=+$('#classNo').value,n=+$('#studentNo').value;
 if(!Number.isInteger(c)||c<1||c>4||!Number.isInteger(n)||n<1||n>30)return;
 pendingEntry={c,n};$('#confirmClass').textContent='6학년 '+c+'반';$('#confirmNumber').textContent=n+'번';
 $('#welcome').setAttribute('inert','');$('#entryConfirm').hidden=false;$('#confirmBack').focus?.();
});
$('#confirmBack').onclick=()=>{if(busy)return;closeEntryConfirm();$('#studentNo').focus?.()};
$('#confirmYes').onclick=async()=>{
 if(!pendingEntry||busy)return;
 const selectedEntry={...pendingEntry};busy=true;$('#confirmYes').disabled=true;$('#confirmBack').disabled=true;$('#confirmYes').textContent='참여 확인 중…';$('#entryError').hidden=true;
 try{
  let joined=null;if(live)joined=await TownDB.joinStudent(selectedEntry.c,selectedEntry.n);
  student=selectedEntry;session=joined?.meta||null;slotOccupancy={};
  const params=new URLSearchParams(location.search),demoKey=+params.get('demoClass')===student.c?params.get('demoTheme'):null;
  configureStudentTheme(live?session?.theme:demoKey||demoThemeForClass(student.c));
  if(live&&session)try{
   const prefix='town-draft:'+student.c+':',keep=prefix+session.epoch+':';
   Object.keys(localStorage).filter(key=>key.startsWith(prefix)&&!key.startsWith(keep)).forEach(key=>localStorage.removeItem(key));
  }catch(_){}
  closeEntryConfirm();$('#identity').textContent='6학년 '+student.c+'반 · '+student.n+'번 · '+TOWN_THEMES[activeTheme].label;
  if(live&&joined?.person.slot!=='0'){
   const id=+joined.person.slot,c=CATALOG.find(v=>v.ids.includes(id));kind=Object.keys(allowed).find(k=>allowed[k].includes(c.id));
   prepareEditor(c,id);
   let restored=null;try{restored=decodeModel(localStorage.getItem(draftKey()))}catch(_){}
   if(!restored&&joined.draft?.model)restored=decodeModel(joined.draft.model);
   if(restored){model=restored;try{render()}catch(_){model=emptyModel();restored=null}}
   if(!restored&&joined.work?.image){model=emptyModel();model.baseImage=joined.work.image;render();toast('이전에 게시한 작품을 불러왔어요.');}
   submitted=!!joined.work;$('#leaveEditor').disabled=submitted;updateSettings();render();
  }else go('type');
  if(live){startStudentWatch();onClassMeta(session);}
 }catch(e){$('#entryError').textContent=TownDB.normalizeError(e);$('#entryError').hidden=false;}
 finally{busy=false;$('#confirmYes').disabled=false;$('#confirmBack').disabled=false;$('#confirmYes').textContent='네, 제 번호가 맞아요!';if(currentScreen==='type')refreshTypeAvailability();}
};
$('#entryConfirm').addEventListener('keydown',e=>{
 if(e.key==='Escape'){e.preventDefault();$('#confirmBack').onclick();return}
 if(e.key==='Tab'){
  e.preventDefault();(document.activeElement===$('#confirmBack')?$('#confirmYes'):$('#confirmBack')).focus?.();
 }
});
$$('[data-go]').forEach(b=>b.onclick=async()=>{
 if(busy)return;
 if(b.dataset.go==='welcome'&&live&&student&&session){
  busy=true;const captured=student,epoch=session.epoch;try{await TownDB.releaseStudent(captured.c,captured.n,epoch);if(student!==captured||session?.epoch!==epoch)return;clearDraft();stopStudentWatch();student=null;session=null;slot=null;slotOccupancy={};go('welcome');}
  catch(e){statusError(e)}finally{busy=false;}return;
 }go(b.dataset.go);
});
$$('[data-kind]').forEach(b=>b.onclick=()=>{if(b.disabled||busy)return;kind=b.dataset.kind;showPlaces();go('place')});
// Each category uses a close crop of the actual diorama source, not a generic icon.
const SPRING_CROP_IMAGE='<image href="assets/town.png" x="0" y="0" width="1946" height="808"/>';
const springPhotoSpecs={
 building:{view:'1185 155 235 147'},
 stop:{view:'684 493 176 110'},
 stand:{view:'1082 332 176 110'},
 festival:{view:'1280 290 316 198'},
 street:{view:'740 349 200 125',extra:'<rect x="774" y="380" width="130" height="40" fill="#f4e9d5" stroke="#a79e89" stroke-width=".8"/>'},
 balloon:{view:'610 0 280 175',extra:'<svg x="623" y="9" width="246" height="108" viewBox="315 25 1530 675" overflow="visible"><image href="assets/balloon.png" x="0" y="0" width="2172" height="724"/><rect x="510" y="399" width="1155" height="289" fill="#f4e9d5" stroke="#a79e89" stroke-width="7"/></svg>'},
 bus:{view:'1050 540 315 197',extra:'<g transform="translate(1080 677) scale(.93)"><svg x="0" y="-112" width="244" height="112" viewBox="100 100 820 390" preserveAspectRatio="none" overflow="hidden"><image href="assets/buses.png" x="0" y="0" width="1024" height="1536"/></svg></g>'},
 park:{view:'516 459 144 90'}
};
const seasideCrop='<image href="assets/seaside/town.png" x="0" y="0" width="1944" height="809"/>';
const seasidePhotoSpecs={
 building:{view:'80 270 230 144'},
 stop:{view:'584 418 118 135'},
 stand:{view:'88 490 112 130'},
 festival:{view:'1290 294 360 225'},
 street:{view:'320 140 280 165',extra:'<rect x="338" y="177" width="242" height="48" fill="#f4e9d5" stroke="#a79e89" stroke-width=".8"/>'},
 balloon:{view:'1092 0 340 168',extra:'<svg x="1107" y="4" width="310" height="124" viewBox="324 49 1520 616" overflow="visible"><image href="assets/seaside/balloon.png" x="0" y="0" width="2172" height="724"/></svg>'},
 bus:{view:'815 620 350 189',extra:'<svg x="840" y="652" width="300" height="134" viewBox="60 87 904 403" overflow="hidden"><image href="assets/seaside/boats.png" x="0" y="0" width="1024" height="1536"/></svg>'},
 park:{view:'671 379 111 100'}
};
const forestPhotoSpecs={
 building:{view:'20 255 265 165'},
 stop:{view:'512 385 145 168'},
 stand:{view:'198 466 152 165'},
 festival:{view:'1265 308 328 205'},
 street:{view:'184 83 402 185',extra:'<rect x="211" y="122" width="348" height="68" fill="#f4e9d5" stroke="#a79e89"/>'},
 balloon:{view:'1155 0 365 174',extra:'<svg x="1180" y="8" width="315" height="143" viewBox="260 175 1255 570" overflow="hidden"><image href="assets/forest/balloon.png" width="1774" height="887"/></svg>'},
 bus:{view:'570 585 810 185',extra:'<svg x="570" y="619.85" width="810" height="138.15" viewBox="20 155 2140 365" overflow="hidden"><image href="assets/forest/train.png" width="2172" height="724"/></svg>'},
 park:{view:'667 467 115 115'}
};
const futurePhotoSpecs={
 building:{view:'760 308 300 184'},
 stop:{view:'265 542 240 150'},
 stand:{view:'1744 500 200 125'},
 festival:{view:'1358 484 144 90'},
 street:{view:'380 421 205 128'},
 balloon:{view:'750 0 350 211',extra:'<g transform="translate(795 8)"><path d="M110 103L150 103L250 132L10 132Z" fill="#9be9ff" opacity=".65"/><svg x="14" y="0" width="232" height="112.43" viewBox="120 205 1300 630" overflow="hidden"><image href="assets/future/ufo.png" width="1536" height="1024"/></svg><rect x="9" y="131" width="242" height="51" rx="2" fill="#e3f8ff" stroke="#59dfff" stroke-width="3"/></g>'},
 bus:{view:'60 0 430 190',extra:'<svg x="80" y="8" width="390" height="160" viewBox="40 12 1170 480" overflow="hidden"><image href="assets/future/airships.png" width="1247" height="1261"/></svg>'},
 park:{view:'704 582 141 88'}
};
function placePhoto(c){
 const p=({spring:springPhotoSpecs,seaside:seasidePhotoSpecs,forest:forestPhotoSpecs,future:futurePhotoSpecs})[activeTheme][c.id];
 const t=TOWN_THEMES[activeTheme],bg='<image href="'+t.background+'" x="0" y="0" width="'+t.width+'" height="'+t.height+'"/>';
 // On the dense future-city map, the SVG's letterbox must not reveal scenery
 // outside the representative photo crop (e.g. a second screen beside a portrait).
 if(activeTheme==='future'){
  const [x,y,w,h]=p.view.split(' ').map(Number),id='future-photo-clip-'+c.id;
  return '<svg class="place-photo" viewBox="'+p.view+'" role="img" aria-label="'+c.name+'" style="background:#dae9f3"><defs><clipPath id="'+id+'" clipPathUnits="userSpaceOnUse"><rect x="'+x+'" y="'+y+'" width="'+w+'" height="'+h+'"/></clipPath></defs><g clip-path="url(#'+id+')">'+bg+(p.extra||'')+'</g></svg>';
 }
 return '<svg class="place-photo" viewBox="'+p.view+'" role="img" aria-label="'+c.name+'">'+bg+(p.extra||'')+'</svg>';
}
function showPlaces(){
 const grid=$('#placeGrid');grid.replaceChildren();grid.dataset.count=allowed[kind].length;
 allowed[kind].forEach(id=>{
  const c=CATALOG.find(x=>x.id===id),b=document.createElement('button');
  const free=live?c.ids.filter(id=>!slotOccupancy[id]).length:c.ids.length;
  b.className='place-card';b.innerHTML=placePhoto(c)+'<b>'+c.name+'</b><span class="count">'+(live?(free?free+'개 남음 / '+c.ids.length+'개':'모두 배정됨'):c.ids.length+'개 위치 · 무작위 배정')+'</span>';
  b.disabled=busy||free===0;b.onclick=()=>reserve(c);grid.appendChild(b);
 });
}
function slotRatio(s){
 if(s.circle)return 1;
 if(s.cloth)return s.cloth[2]/s.cloth[3];
 const [a,b,c,d]=s.p,dist=(p,q)=>Math.hypot(p[0]-q[0],p[1]-q[1]);
 return (dist(a,b)+dist(c,d))/(dist(a,d)+dist(b,c));
}
async function reserve(c){
 if(!kind||!allowed[kind].includes(c.id)||busy)return;
 if(!live){prepareEditor(c,c.ids[Math.floor(Math.random()*c.ids.length)]);return}
 if(!student||!session||session.status!=='open')return;
 busy=true;showPlaces();const captured=student,epoch=session.epoch;
 try{
  const id=await TownDB.reserveSlot(captured.c,captured.n,epoch,c.ids);
  if(student!==captured||session?.epoch!==epoch||session.status!=='open')return;
  const actual=CATALOG.find(v=>v.ids.includes(id));kind=Object.keys(allowed).find(k=>allowed[k].includes(actual.id));prepareEditor(actual,id);
 }catch(e){statusError(e)}
 finally{busy=false;if(currentScreen==='place')showPlaces();}
}
function prepareEditor(c,id){
 category=c;slot=TOWN_THEMES[activeTheme].slots.find(s=>s.id===id);round=!!slot.circle;bitmapCache=null;
 const ratio=slotRatio(slot);W=ratio>=1?1000:Math.round(1000*ratio);H=ratio>=1?Math.round(1000/ratio):1000;
 canvas.width=layer.width=W;canvas.height=layer.height=H;
 model=emptyModel();undoStack=[];redoStack=[];selected=-1;gesture=null;submitted=false;previewData=null;$('#leaveEditor').disabled=false;
 pen=Math.max(3,Math.round(Math.min(W,H)*.014));eraser=pen*3;textSize=Math.round(Math.min(W,H)*.16);color='#214c3b';shapeColor='#214c3b';shapeTint=25;shapeStroke=Math.max(3,Math.round(pen*.8));
 $('#canvasWrap').classList.toggle('round',round);
 $('#placeName').textContent=category.name;
 $('#canvasInfo').textContent=round?'원형 제작 틀':(W>H*2.1?'가로 표어 제작 틀':W>H?'가로 제작 틀':'세로 제작 틀');
 $('#textValue').value='';setTool('pen');go('editor');render();
}
function fitCanvas(){
 if(currentScreen!=='editor'||!W)return;
 const ws=$('#workspace'),r=Math.min((ws.clientWidth-28)/W,(ws.clientHeight-42)/H);
 const wrap=$('#canvasWrap');wrap.style.width=Math.max(1,Math.floor(W*r))+'px';wrap.style.height=Math.max(1,Math.floor(H*r))+'px';
}
window.addEventListener('resize',fitCanvas);
if(typeof ResizeObserver!=='undefined')new ResizeObserver(fitCanvas).observe($('#workspace'));
function remember(state=clone(model)){
 undoStack.push(state);if(undoStack.length>35)undoStack.shift();redoStack=[];updateHistory();
}
function updateHistory(){$('#undo').disabled=!undoStack.length;$('#redo').disabled=!redoStack.length}
$('#undo').onclick=()=>{if(!undoStack.length)return;redoStack.push(clone(model));model=undoStack.pop();selected=-1;render();updateSettings()};
$('#redo').onclick=()=>{if(!redoStack.length)return;undoStack.push(clone(model));model=redoStack.pop();selected=-1;render();updateSettings()};
function objectPath(o){
 const w=o.w/2,h=o.h/2;paint.beginPath();
 if(o.shape==='rect')paint.rect(-w,-h,w*2,h*2);
 else if(o.shape==='ellipse')paint.ellipse(0,0,w,h,0,0,Math.PI*2);
 else if(o.shape==='triangle'){paint.moveTo(0,-h);paint.lineTo(w,h);paint.lineTo(-w,h);paint.closePath()}
 else {paint.moveTo(-w,-h);paint.lineTo(w,h)}
}
function fontFor(o){return '800 '+o.size+'px '+o.font}
function textMetrics(o){
 paint.save();paint.font=fontFor(o);const lines=o.text.split('\n');
 const widest=Math.max(...lines.map(l=>paint.measureText(l).width),o.size*.5);
 paint.restore();return {w:widest,h:lines.length*o.size*1.15,lines}
}
function objectBounds(o){return o.type==='text'?textMetrics(o):{w:o.w,h:o.h}}
function drawObject(o){
 paint.save();
 if(o.type==='stroke'){
   paint.globalCompositeOperation=o.erase?'destination-out':'source-over';paint.strokeStyle=o.erase?'#000':o.color;paint.fillStyle=paint.strokeStyle;
   paint.lineWidth=o.size;paint.lineCap='round';paint.lineJoin='round';
   const pts=o.points;if(!pts.length){paint.restore();return}
   paint.beginPath();paint.moveTo(pts[0].x,pts[0].y);if(pts.length===1){paint.arc(pts[0].x,pts[0].y,o.size/2,0,Math.PI*2);paint.fill()}else{
    for(let i=1;i<pts.length;i++)paint.lineTo(pts[i].x,pts[i].y);paint.stroke()
   }
 }else{
   paint.translate(o.x,o.y);paint.rotate((o.angle||0)*Math.PI/180);paint.scale(o.scale||1,o.scale||1);
   paint.fillStyle=o.color;paint.strokeStyle=o.color;
   if(o.type==='shape'){
    objectPath(o);paint.lineCap='round';paint.lineJoin='round';paint.lineWidth=o.stroke||5;
    if(o.fill==='fill'&&o.shape!=='line')paint.fill();else paint.stroke();
   }else if(o.type==='text'){
    const {lines}=textMetrics(o);paint.font=fontFor(o);paint.textAlign='center';paint.textBaseline='middle';lines.forEach((line,i)=>paint.fillText(line,0,(i-(lines.length-1)/2)*o.size*1.15));
   }
 }
 paint.restore();
}
function render(selection=true){
 paint.clearRect(0,0,W,H);
 model.objects.forEach(drawObject);
 if(gesture&&gesture.type==='shape'&&gesture.object)drawObject(gesture.object);
 ctx.clearRect(0,0,W,H);ctx.save();
 if(round){ctx.beginPath();ctx.arc(W/2,H/2,Math.min(W,H)/2,0,Math.PI*2);ctx.clip()}
 ctx.fillStyle=model.bg;ctx.fillRect(0,0,W,H);
 if(model.baseImage){
  if(bitmapCache?.src!==model.baseImage){const src=model.baseImage,img=new Image();bitmapCache={src,img};img.onload=()=>{if(model.baseImage===src)render()};img.src=src;}
  if(bitmapCache.img.complete&&bitmapCache.img.naturalWidth)ctx.drawImage(bitmapCache.img,0,0,W,H);
 }
 ctx.drawImage(layer,0,0);
 if(selection&&tool==='select'&&selected>=0&&model.objects[selected]){
   const o=model.objects[selected],b=objectBounds(o),s=o.scale||1;ctx.save();ctx.translate(o.x,o.y);ctx.rotate((o.angle||0)*Math.PI/180);ctx.strokeStyle='#235d44';ctx.lineWidth=Math.max(2,Math.min(W,H)*.004);ctx.setLineDash([8,5]);ctx.strokeRect(-b.w*s/2-5,-b.h*s/2-5,b.w*s+10,b.h*s+10);ctx.restore();
 }
 ctx.restore();updateHistory();queueDraft();
}
function coord(e){
 const r=canvas.getBoundingClientRect();return{x:clamp((e.clientX-r.left)*W/r.width,0,W),y:clamp((e.clientY-r.top)*H/r.height,0,H)};
}
function hit(p){
 for(let i=model.objects.length-1;i>=0;i--){
  const o=model.objects[i];if(o.type==='stroke')continue;
  const ang=-(o.angle||0)*Math.PI/180, dx=p.x-o.x,dy=p.y-o.y,s=o.scale||1,
   x=(dx*Math.cos(ang)-dy*Math.sin(ang))/s,y=(dx*Math.sin(ang)+dy*Math.cos(ang))/s,b=objectBounds(o),gap=Math.min(W,H)*.025;
  if(Math.abs(x)<=b.w/2+gap&&Math.abs(y)<=b.h/2+gap)return i;
 }return -1;
}
function makeShape(a,b){
 const min=Math.min(W,H)*.035;let dx=b.x-a.x,dy=b.y-a.y;
 if(Math.hypot(dx,dy)<min){dx=Math.min(W,H)*.27;dy=Math.min(W,H)*.23}
 const line=shape==='line';return{type:'shape',shape,fill,color:lighten(shapeColor,shapeTint),baseColor:shapeColor,tint:shapeTint,stroke:shapeStroke,x:a.x+dx/2,y:a.y+dy/2,w:Math.max(min,Math.abs(dx)),h:Math.max(min,Math.abs(dy)),scale:1,angle:line&&dx*dy<0?180-2*Math.atan2(Math.abs(dy),Math.abs(dx))*180/Math.PI:0}
}
canvas.addEventListener('pointerdown',e=>{
 if(gesture||tool==='background'||tool==='text')return;e.preventDefault();const p=coord(e);
 canvas.setPointerCapture(e.pointerId);
 if(tool==='pen'||tool==='eraser'){
  const before=clone(model),o={type:'stroke',erase:tool==='eraser',color,size:tool==='eraser'?eraser:pen,points:[p]};model.objects.push(o);gesture={type:'stroke',id:e.pointerId,before,object:o};
 }else if(tool==='shape')gesture={type:'shape',id:e.pointerId,before:clone(model),start:p,object:makeShape(p,p)};
 else if(tool==='select'){
  selected=hit(p);updateSettings();if(selected>=0){const o=model.objects[selected];gesture={type:'move',id:e.pointerId,before:clone(model),start:p,x:o.x,y:o.y,moved:false}}
 }
 render();
});
canvas.addEventListener('pointermove',e=>{
 if(!gesture||gesture.id!==e.pointerId)return;e.preventDefault();const p=coord(e);
 if(gesture.type==='stroke'){const o=gesture.object,last=o.points[o.points.length-1];if(Math.hypot(p.x-last.x,p.y-last.y)>.6)o.points.push(p)}
 else if(gesture.type==='shape')gesture.object=makeShape(gesture.start,p);
 else if(gesture.type==='move'){const o=model.objects[selected];o.x=clamp(gesture.x+p.x-gesture.start.x,0,W);o.y=clamp(gesture.y+p.y-gesture.start.y,0,H);gesture.moved=true}
 render();
});
function endPointer(e,cancel=false){
 if(!gesture||gesture.id!==e.pointerId)return;
 const g=gesture;gesture=null;
 if(cancel){model=g.before}
 else if(g.type==='shape'){model.objects.push(g.object);remember(g.before);selected=model.objects.length-1;setTool('select')}
 else if(g.type==='stroke'||g.moved)remember(g.before);
 render();updateSettings();
}
canvas.addEventListener('pointerup',e=>endPointer(e));canvas.addEventListener('pointercancel',e=>endPointer(e,true));
const hints={pen:'손가락으로 자유롭게 그려요.',eraser:'지우고 싶은 부분을 문질러요.',shape:'캔버스를 터치하거나 드래그해서 도형을 만들어요.',text:'문구를 입력하고 글씨 넣기를 누르세요.',select:'글씨와 도형을 터치해 이동하거나 꾸며요.',background:'작품의 배경색을 골라요.'};
const names={pen:'펜',eraser:'지우개',shape:'기본 도형',text:'글씨',select:'선택한 항목',background:'배경색'};
function setTool(t){finishTint();finishShapeStroke();tool=t;if(t!=='select')selected=-1;$$('[data-tool]').forEach(b=>b.classList.toggle('selected',b.dataset.tool===t));updateSettings();render()}
$$('[data-tool]').forEach(b=>b.onclick=()=>setTool(b.dataset.tool));
function selectedObject(){return tool==='select'&&selected>=0?model.objects[selected]:null}
// Lightness is a true opaque color mixed with white, not transparent artwork.
// Shape and background colors are independent of the pen/text color.
function lighten(hex,tint){
 const t=clamp(tint,0,100)/100,h=hex.replace('#','');
 return '#'+[0,2,4].map(i=>Math.round(parseInt(h.slice(i,i+2),16)*(1-t)+255*t).toString(16).padStart(2,'0')).join('');
}
function tintEnabled(){const o=selectedObject();return tool==='background'||tool==='shape'||o?.type==='shape'}
function activeColor(){const o=selectedObject();return tool==='background'?model.bgBase:tool==='shape'?shapeColor:o?(o.baseColor||o.color):color}
function activeTint(){const o=selectedObject();return tool==='background'?model.bgTint:tool==='shape'?shapeTint:o?.type==='shape'?(o.tint||0):0}
function refreshColorPanel(){
 const base=activeColor(),t=tintEnabled()?activeTint():0;
 $('#colorPicker').value=base;
 $$('.swatch').forEach(b=>{b.style.background=lighten(b.dataset.color,t);b.classList.toggle('selected',b.dataset.color===base)});
 $('#tintPanel').hidden=!tintEnabled();$('#tintSlider').value=t;$('#tintValue').textContent=t+'%';$('#tintPreview').style.background=lighten(base,t);
}
let editTextRef=null;
function updateSettings(){
 const o=selectedObject();$('#toolName').textContent=names[tool];$('#canvasHint').textContent=hints[tool];
 const chosenShape=o?.type==='shape';
 $('#shapeOptions').hidden=tool!=='shape'&&!chosenShape;$('#shapeKinds').hidden=!!chosenShape;
 $('#shapeLabel').textContent=chosenShape?'도형 스타일':'모양';$('#newShape').hidden=!chosenShape;
 const activeShape=chosenShape?o.shape:shape;$('#fillModes').hidden=activeShape==='line';
 const showStroke=(tool==='shape'||chosenShape)&&(activeShape==='line'||(chosenShape?o.fill:fill)==='stroke');
 $('#shapeStrokePanel').hidden=!showStroke;
 if(showStroke){
  const slider=$('#shapeStrokeSlider'),v=Math.round(chosenShape?(o.stroke||shapeStroke):shapeStroke);
  slider.min=2;slider.max=Math.max(18,Math.round(Math.min(W,H)*.15));slider.value=v;
  $('#shapeStrokeValue').textContent=v;$('#shapeStrokeLabel').textContent=activeShape==='line'?'선 굵기':'윤곽선 굵기';
 }
 $('#textOptions').hidden=tool!=='text';$('#selectedInfo').hidden=!o;$('#selectHint').hidden=tool!=='select'||!!o;
 $('#palettePanel').hidden=tool==='eraser'||(tool==='select'&&!o);
 const showSize=tool==='pen'||tool==='eraser'||tool==='text';$('#sizePanel').hidden=!showSize;
 if(showSize){const input=$('#sizeSlider'),m=Math.min(W,H);input.min=tool==='text'?Math.round(m*.035):2;input.max=tool==='text'?Math.round(m*.5):Math.round(m*(tool==='eraser'?.22:.15));input.value=tool==='text'?textSize:tool==='eraser'?eraser:pen;$('#sizeValue').textContent=input.value;$('#sizeLabel').textContent=tool==='text'?'글자 크기':tool==='eraser'?'지우개 크기':'펜 굵기'}
 $('#editTextPanel').hidden=!o||o.type!=='text';
 if(o?.type==='text'){
  if(editTextRef!==o)$('#editTextValue').value=o.text;
  editTextRef=o;$('#editFontChoice').value=o.font;
 }else editTextRef=null;
 $('#fontChoice').value=font;
 if(o){$('#selectionLabel').textContent=o.type==='text'?'글씨 선택됨':'도형 선택됨';$('#objectScale').value=Math.round((o.scale||1)*100);$('#scaleValue').textContent=$('#objectScale').value+'%';$('#objectRotate').value=o.angle||0;$('#rotateValue').textContent=$('#objectRotate').value+'°'}
 refreshColorPanel();
 $$('[data-shape]').forEach(b=>b.classList.toggle('selected',b.dataset.shape===shape));$$('[data-fill]').forEach(b=>b.classList.toggle('selected',b.dataset.fill===(chosenShape?o.fill:fill)));updateHistory();
}
function changeColor(c){
 finishTint();
 const o=selectedObject();
 if(tool==='background'){if(model.bgBase!==c){remember();model.bgBase=c;model.bg=lighten(c,model.bgTint)}}
 else if(tool==='shape')shapeColor=c;
 else if(o){if(o.type==='shape'){if((o.baseColor||o.color)!==c){remember();o.baseColor=c;o.color=lighten(c,o.tint||0)}}else if(o.color!==c){remember();o.color=c}}
 else color=c;
 render();updateSettings();
}
let tintBefore=null,shapeStrokeBefore=null;
function finishShapeStroke(){if(shapeStrokeBefore){remember(shapeStrokeBefore);shapeStrokeBefore=null}}
$('#shapeStrokeSlider').addEventListener('input',e=>{
 const v=+e.target.value,o=selectedObject();
 if(tool==='shape')shapeStroke=v;
 else if(o?.type==='shape'&&(o.shape==='line'||o.fill==='stroke')){
  if(!shapeStrokeBefore)shapeStrokeBefore=clone(model);
  o.stroke=v;render();
 }
 $('#shapeStrokeValue').textContent=v;
});
$('#shapeStrokeSlider').addEventListener('change',finishShapeStroke);
function finishTint(){if(tintBefore){remember(tintBefore);tintBefore=null}}
$('#tintSlider').addEventListener('input',e=>{
 const t=+e.target.value,o=selectedObject();
 if(tool==='background'){
  if(!tintBefore)tintBefore=clone(model);
  model.bgTint=t;model.bg=lighten(model.bgBase,t);
 }else if(tool==='shape')shapeTint=t;
 else if(o?.type==='shape'){
  if(!tintBefore)tintBefore=clone(model);
  o.baseColor=o.baseColor||o.color;o.tint=t;o.color=lighten(o.baseColor,t);
 }
 refreshColorPanel();render();
});
$('#tintSlider').addEventListener('change',finishTint);
colors.forEach(c=>{const b=document.createElement('button');b.className='swatch';b.style.background=c;b.dataset.color=c;b.title=c;b.setAttribute('aria-label','색상 '+c);b.onclick=()=>changeColor(c);$('#palette').appendChild(b)});
$('#colorPicker').addEventListener('change',e=>changeColor(e.target.value));
$$('[data-shape]').forEach(b=>b.onclick=()=>{shape=b.dataset.shape;updateSettings()});
$$('[data-fill]').forEach(b=>b.onclick=()=>{
 const value=b.dataset.fill,o=selectedObject();finishTint();finishShapeStroke();
 if(o?.type==='shape'&&o.shape!=='line'){
  if(o.fill!==value){remember();o.fill=value;render()}
 }else if(tool==='shape')fill=value;
 updateSettings();
});
$('#newShape').onclick=()=>{
 const o=selectedObject();if(o?.type==='shape'){
  shape=o.shape;fill=o.fill;shapeColor=o.baseColor||o.color;shapeTint=o.tint||0;shapeStroke=o.stroke||shapeStroke;
 }
 setTool('shape');
};
$('#sizeSlider').addEventListener('input',e=>{const v=+e.target.value;$('#sizeValue').textContent=v;if(tool==='text')textSize=v;else if(tool==='eraser')eraser=v;else pen=v});
$('#fontChoice').addEventListener('change',e=>font=e.target.value);
$('#editFontChoice').addEventListener('change',e=>{
 const o=selectedObject(),next=e.target.value;if(o?.type!=='text'||o.font===next)return;
 remember();o.font=next;
 const m=textMetrics(o);o.size=Math.max(8,Math.floor(o.size*Math.min(1,W*.84/(m.w*o.scale),H*.75/(m.h*o.scale))));
 render();updateSettings();
});
$('#newText').onclick=()=>{
 const o=selectedObject();
 if(o?.type==='text'){font=o.font;color=o.color;textSize=clamp(Math.round(o.size*o.scale),Math.round(Math.min(W,H)*.035),Math.round(Math.min(W,H)*.5))}
 setTool('text');
};
$('#addText').onclick=()=>{
 const t=$('#textValue').value.trim();if(!t){toast('먼저 문구를 입력해 주세요.');return}if(slot.kind==='banner'&&t.split('\n').length>2){toast('표어는 두 줄까지 입력해 주세요.');return}
 let o={type:'text',text:t,font,size:textSize,color,x:W/2,y:H/2,scale:1,angle:0},m=textMetrics(o);
 o.size=Math.max(8,Math.floor(o.size*Math.min(1,W*.84/m.w,H*.75/m.h)));remember();model.objects.push(o);selected=model.objects.length-1;$('#textValue').value='';setTool('select');
};
$('#applyTextEdit').onclick=()=>{
 const o=selectedObject(),t=$('#editTextValue').value.trim();
 if(!o||o.type!=='text'||!t)return;
 if(slot.kind==='banner'&&t.split('\n').length>2){toast('표어는 두 줄까지 입력해 주세요.');return}
 if(o.text===t)return;remember();o.text=t;$('#editTextValue').value=t;const m=textMetrics(o);
 o.size=Math.max(8,Math.floor(o.size*Math.min(1,W*.84/(m.w*o.scale),H*.75/(m.h*o.scale))));render();updateSettings();
};
function bindObjectSlider(id,key,convert,labelId,format){
 const input=$(id);let old=null;
 input.addEventListener('input',e=>{
  const o=selectedObject();if(!o)return;if(!old)old=clone(model);
  o[key]=convert(+e.target.value);$(labelId).textContent=format(e.target.value);render();
 });
 input.addEventListener('change',()=>{if(old){remember(old);old=null}render()});
}
bindObjectSlider('#objectScale','scale',n=>n/100,'#scaleValue',n=>n+'%');
bindObjectSlider('#objectRotate','angle',n=>n,'#rotateValue',n=>n+'°');
$('#deleteObject').onclick=()=>{if(!selectedObject())return;remember();model.objects.splice(selected,1);selected=-1;render();updateSettings()};
$('#clearCanvas').onclick=()=>{if(!confirm('작품을 처음부터 다시 만들까요?'))return;remember();model=emptyModel();selected=-1;render();updateSettings()};
$('#leaveEditor').onclick=async()=>{
 if(submitted){toast('제출 후에는 배정된 게시판에서 작품만 수정할 수 있어요.');return}
 if(busy)return;
 if((model.objects.length||model.bg!=='#ffffff'||model.baseImage)&&!confirm('게시판을 변경하면 지금 작품이 초기화돼요. 변경할까요?'))return;
 if(live){busy=true;$('#leaveEditor').disabled=true;const captured=student,epoch=session.epoch;try{await TownDB.releaseSlot(captured.c,captured.n,epoch);if(student!==captured||session?.epoch!==epoch)return;clearDraft();slot=null;model=emptyModel();selected=-1;if(session.status==='ended'){resumeTo='place';}else go('place');}
 catch(e){statusError(e)}finally{busy=false;$('#leaveEditor').disabled=submitted;if(currentScreen==='place')showPlaces();}}
 else{selected=-1;go('place')}
};
const iframe=$('#townPreview');
function sendPreview(){if(previewData&&slot&&iframe.contentWindow)iframe.contentWindow.postMessage({type:'town-student-preview',id:slot.id,src:previewData,theme:activeTheme},'*')}
iframe.addEventListener('load',sendPreview);
$('#previewBtn').onclick=()=>{
 finishTint();finishShapeStroke();
 if(!model.objects.length&&!model.baseImage){toast('펜, 글씨 또는 도형으로 작품을 만들어 주세요.');return}
 render(false);previewData=canvas.toDataURL('image/png');render(true);saveDraftNow();
 $('#previewOriginal').src=previewData;$('#previewOriginal').classList.toggle('round',round);
 $('#previewLocation').textContent=slot.n;
 $('#previewTitle').textContent=submitted?'수정한 작품을 확인해요':'내 작품을 확인해요';
 $('#previewSub').textContent='원본과 게시된 모습을 확인하고 제출하세요.';
 $('#editAgain').textContent='작품 수정';$('#submitTest').textContent=submitted?'수정본 제출하기':'제출하기';$('#submitTest').disabled=false;
 $('#previewTestNote').hidden=true;
 go('preview');
 const previewUrl='index.html?studentPreview=1&theme='+activeTheme+'&v=027';
 if(iframe.getAttribute('src')!==previewUrl)iframe.src=previewUrl;else sendPreview();
};
$('#editAgain').onclick=()=>{if(submitted)$('#leaveEditor').disabled=true;go('editor')};
function showSubmitNotice(wasSubmitted){
 $('#submitNoticeTitle').textContent=wasSubmitted?'수정 완료!':'게시 완료!';
 $('#submitNoticeMessage').innerHTML=wasSubmitted?'전자칠판에서<br>수정한 내 작품을 확인해 보세요!':'전자칠판을 확인하고<br>내 작품을 찾아보세요!';
 $('#preview').setAttribute('inert','');$('#submitNotice').hidden=false;$('#submitNoticeOK').focus?.();
}
function closeSubmitNotice(){
 $('#submitNotice').hidden=true;$('#preview').removeAttribute('inert');$('#editAgain').focus?.();
}
$('#submitNoticeOK').onclick=closeSubmitNotice;
$('#submitNotice').addEventListener('keydown',e=>{
 if(e.key==='Escape'){e.preventDefault();closeSubmitNotice()}
 if(e.key==='Tab'){e.preventDefault();$('#submitNoticeOK').focus?.()}
});
async function compressedArtwork(src){
 if(src.length<=400000)return src;
 const im=await new Promise((resolve,reject)=>{const i=new Image();i.onload=()=>resolve(i);i.onerror=reject;i.src=src;});
 const out=document.createElement('canvas');
 for(const scale of [1,.85,.7,.55]){
  out.width=Math.max(1,Math.round(im.naturalWidth*scale));out.height=Math.max(1,Math.round(im.naturalHeight*scale));
  const g=out.getContext('2d');g.fillStyle='#fff';g.fillRect(0,0,out.width,out.height);g.drawImage(im,0,0,out.width,out.height);
  for(const q of [.92,.84,.72]){const data=out.toDataURL('image/jpeg',q);if(data.length<=400000)return data;}
 }
 throw Object.assign(new Error('작품 파일이 너무 커요.'),{townCode:'size'});
}
$('#submitTest').onclick=async()=>{
 if(busy||!previewData)return;
 const wasSubmitted=submitted;
 if(live){
  if(!student||!slot||!session||session.status!=='open'){toast('현재 작업할 수 없는 상태예요.');return}
  if(!connected){toast('인터넷 연결을 확인하고 다시 제출해 주세요.');return}
  busy=true;$('#submitTest').disabled=true;$('#editAgain').disabled=true;$('#submitTest').textContent='전송 중…';
  const captured=student,epoch=session.epoch,id=slot.id;
  try{const data=await compressedArtwork(previewData);await TownDB.submit(captured.c,captured.n,epoch,id,data,JSON.stringify(model));if(student!==captured||session?.epoch!==epoch)return;saveDraftNow();}
  catch(e){statusError(e);$('#submitTest').textContent=wasSubmitted?'수정본 제출하기':'제출하기';$('#submitTest').disabled=false;return}
  finally{busy=false;$('#editAgain').disabled=false;}
 }
 submitted=true;$('#leaveEditor').disabled=true;
 $('#previewTitle').textContent='게시 완료!';
 $('#previewSub').textContent='전자칠판에서 내 작품을 찾아보세요.';
 $('#editAgain').textContent='내 작품 수정';$('#submitTest').textContent='✓ 제출 완료';$('#submitTest').disabled=true;
 $('#previewTestNote').hidden=live;
 if(currentScreen==='preview')showSubmitNotice(wasSubmitted);
};
updateSettings();

if(new URLSearchParams(location.search).has('finishPreview'))go('finished');
