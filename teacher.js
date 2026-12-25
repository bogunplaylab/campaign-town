'use strict';
if(!studentPreview){
 const el=id=>document.getElementById(id);
 const live=TownDB.live;
 const sessions=Object.fromEntries([1,2,3,4].map(n=>[n,{expected:22,ids:[],ended:false,status:'open',epoch:null,works:{},ready:!live,theme:live?'spring':demoThemeForClass(n),people:0,peopleReady:!live}]));
 let themeBusy=false;
 let classNo=1,confirmAction=null,gallery=false,exporting=false,exportGeneration=0,downloadURL=null,boardConnected=!live,switching=false,classWatch=[],classGeneration=0,toastTimer,resetClassNo=null,resetBusy=false;
 const studentUrl=/^https?:$/.test(location.protocol)?new URL("student.html",location.href).href:null;
 const state=()=>sessions[classNo];
 function notice(message){el('teacherToast').textContent=message;el('teacherToast').hidden=false;clearTimeout(toastTimer);toastTimer=setTimeout(()=>el('teacherToast').hidden=true,4200)}
 function errorNotice(e){notice(TownDB.normalizeError(e))}
 function activeWorks(s){
  const bySlot={};
  for(const [num,w] of Object.entries(s.works||{})){
   if(!w||!/^([1-9]|[12][0-9]|30)$/.test(num)||w.epoch!==s.epoch||!/^([1-9]|1[0-9]|2[0-4])$/.test(String(w.slot))||typeof w.image!=='string'||w.image.length>400000||!/^data:image\/(png|jpeg|webp);base64,/.test(w.image))continue;
   bySlot[+w.slot]={...w,studentNo:+num};
  }
  return bySlot;
 }
 function stopClassWatch(){classWatch.forEach(off=>off());classWatch=[];}
 const ARRIVAL_DELAY=2000,ARRIVAL_TIME=5000;
 const canAnimate=()=>state().status==='open'&&!state().ended;
 // A covered or backgrounded board must not spend the student's display time.
 const boardVisible=()=>!document.hidden&&!openWork&&['loading','teacherGate','teacherPanel','testToolsPanel','qrPanel','adminResetPanel','teacherConfirm'].every(id=>el(id).hidden);
 const pendingArrivals=new Map(),activeArrivals=new Map();
 let arrivalFrame=0;
 // Screen-space effects are deliberately outside the town SVG: artwork and its
 // exact physical frame stay untouched, and PNG exports never contain effects.
 const arrivalOverlay=svg('svg',{class:'arrival-overlay','aria-hidden':'true',focusable:'false'},el('viewport'));
 const clearEffect=id=>{
  const fx=activeArrivals.get(id);if(!fx)return;
  fx.art.removeAttribute('transform');fx.element.remove();activeArrivals.delete(id);
 };
 function clearArrivals(){
  pendingArrivals.forEach(v=>clearTimeout(v.timer));pendingArrivals.clear();
  Array.from(activeArrivals.keys()).forEach(clearEffect);
  if(arrivalFrame){cancelAnimationFrame(arrivalFrame);arrivalFrame=0;}
 }
 function queueArrival(slot,prior){
  if(!slot)return;
  const old=pendingArrivals.get(slot.id);
  if(old){clearTimeout(old.timer);prior=old.prior;}
  clearEffect(slot.id);
  const pending={prior,classNo,epoch:state().epoch,timer:null};
  pendingArrivals.set(slot.id,pending);
  // Wait for the student's successful-submission notice, while keeping the
  // last displayed artwork (or the empty frame) on screen.
  pending.timer=setTimeout(()=>{
   if(pendingArrivals.get(slot.id)!==pending)return;
   pendingArrivals.delete(slot.id);
   if(classNo!==pending.classNo||state().epoch!==pending.epoch)return;
   refresh();
   if(canAnimate()&&slot.displayKind==='student'&&slot.owner)startArrival(slot);
  },ARRIVAL_DELAY);
 }
 function startArrival(slot){
  clearEffect(slot.id);
  const element=svg('g',{class:'arrival-effect',visibility:'hidden'},arrivalOverlay);
  const wide=svg('path',{class:'arrival-halo-wide'},element);
  const core=svg('path',{class:'arrival-halo-core'},element);
  const sparkles=Array.from({length:4},()=>svg('path',{class:'arrival-sparkle'},element));
  const leader=svg('path',{class:'arrival-leader'},element);
  const badge=svg('g',{class:'arrival-badge'},element);
  const badgeBg=svg('rect',{rx:9,ry:9},badge);
  const text=svg('text',{'text-anchor':'middle','dominant-baseline':'central'},badge);text.textContent=slot.owner.studentNo+'번 학생';
  const art=images[slots.indexOf(slot)];
  const fx={slot,element,wide,core,sparkles,leader,badge,badgeBg,text,art,studentNo:slot.owner.studentNo,foregroundMs:0,visibleMs:0,announceMs:0,last:performance.now()};
  activeArrivals.set(slot.id,fx);
  if(!arrivalFrame)arrivalFrame=requestAnimationFrame(renderArrivals);
 }
 function worldPolygon(slot){
  if(slot.circle){const [x,y,r]=slot.circle,ry=slot.ry??r;return Array.from({length:32},(_,i)=>{const a=i*Math.PI/16;return [x+Math.cos(a)*r,y+Math.sin(a)*ry]});}
  if(slot.cloth){const [x,y,w,h]=slot.cloth;return [[x,y],[x+w,y],[x+w,y+h],[x,y+h]];}
  return slot.p;
 }
 function renderArrivals(now){
  arrivalFrame=0;
  const host=el('viewport').getBoundingClientRect(),vw=host.width,vh=host.height;
  if(!vw||!vh){if(activeArrivals.size)arrivalFrame=requestAnimationFrame(renderArrivals);return;}
  arrivalOverlay.setAttribute('viewBox','0 0 '+vw+' '+vh);
  const b=scene.viewBox.baseVal,rootM=scene.getScreenCTM();
  // The actual map excludes letterbox bands. Keep labels within that map.
  const left=Math.max(0,rootM?b.x*rootM.a+rootM.e-host.left:0),right=Math.min(vw,rootM?(b.x+b.width)*rootM.a+rootM.e-host.left:vw);
  const top=Math.max(0,rootM?b.y*rootM.d+rootM.f-host.top:0),bottom=Math.min(vh,rootM?(b.y+b.height)*rootM.d+rootM.f-host.top:vh);
  const occupied=[];
  for(const [id,fx] of activeArrivals){
   const {slot}=fx,dt=Math.min(80,Math.max(0,now-fx.last));fx.last=now;
   if(!canAnimate()||slot.displayKind!=='student'||slot.owner?.studentNo!==fx.studentNo){clearEffect(id);continue;}
   if(!boardVisible()){fx.element.setAttribute('visibility','hidden');fx.art.removeAttribute('transform');continue;}
   fx.foregroundMs+=dt;
   if(fx.foregroundMs>(slot.id>=21?110000:30000)){clearEffect(id);continue;}
   const matrix=slot.group.getScreenCTM();
   const pts=matrix?worldPolygon(slot).map(([x,y])=>[matrix.a*x+matrix.c*y+matrix.e-host.left,matrix.b*x+matrix.d*y+matrix.f-host.top]):[[vw/2,vh/2]];

   const xs=pts.map(p=>p[0]),ys=pts.map(p=>p[1]),minX=Math.min(...xs),maxX=Math.max(...xs),minY=Math.min(...ys),maxY=Math.max(...ys),cx=(minX+maxX)/2,cy=(minY+maxY)/2;
   // A moving sign can be off screen at the moment of posting. Show the
   // student's arrival immediately, then highlight the actual frame on return.
   const decor=[fx.wide,fx.core,fx.leader,...fx.sparkles];
   const offscreen=!matrix||minX<left+2||maxX>right-2||minY<top+2||maxY>bottom-2;
   if(offscreen){
    fx.art.removeAttribute('transform');
    if(fx.announceMs<ARRIVAL_TIME&&fx.visibleMs===0){
     fx.announceMs+=dt;
     decor.forEach(e=>e.setAttribute('visibility','hidden'));
     fx.text.textContent=fx.studentNo+'번 학생 · 작품 도착';
     const fs=clamp(vw*.013,16,23),bw=Math.min(Math.max(145,fs*9.5),Math.max(1,right-left-12)),bh=fs+15;
     const bx=clamp(cx-bw/2,left+6,Math.max(left+6,right-bw-6));
     const choices=Array.from({length:12},(_,i)=>top+8+i*(bh+6));
     const by=choices.map(y=>clamp(y,top+5,Math.max(top+5,bottom-bh-5))).find(y=>!occupied.some(r=>bx<r.x+r.w+4&&bx+bw+4>r.x&&y<r.y+r.h+4&&y+bh+4>r.y))??clamp(top+8,top+5,Math.max(top+5,bottom-bh-5));
     occupied.push({x:bx,y:by,w:bw,h:bh});
     fx.badge.setAttribute('transform','translate('+bx+' '+by+')');
     fx.badgeBg.setAttribute('width',bw);fx.badgeBg.setAttribute('height',bh);
     fx.text.setAttribute('x',bw/2);fx.text.setAttribute('y',bh/2+.5);fx.text.setAttribute('font-size',fs);
     fx.element.setAttribute('opacity',Math.min(1,(ARRIVAL_TIME-fx.announceMs)/750));
     fx.element.setAttribute('visibility','visible');
    }else fx.element.setAttribute('visibility','hidden');
    continue;
   }
   fx.visibleMs+=dt;fx.announceMs=ARRIVAL_TIME;
   if(fx.visibleMs>=ARRIVAL_TIME){clearEffect(id);continue;}
   decor.forEach(e=>e.removeAttribute('visibility'));
   fx.text.textContent=fx.studentNo+'번 학생';
   fx.element.setAttribute('visibility','visible');
   const t=fx.visibleMs/1000,scale=t<.20?.94+.23*(t/.20):t<.78?1+.17*Math.pow(1-(t-.20)/.58,2):1;
   const box=slotBox(slot),ax=box.x+box.w/2,ay=box.y+box.h/2;
   if(scale===1)fx.art.removeAttribute('transform');else fx.art.setAttribute('transform','translate('+ax+' '+ay+') scale('+scale+') translate('+(-ax)+' '+(-ay)+')');
   // Outline the physical display outside the art, with a warm luminous border.
   const pad=5+2*Math.sin(t*2.4),expanded=pts.map(([x,y])=>{
    const dx=x-cx,dy=y-cy,l=Math.hypot(dx,dy)||1;return [cx+dx*scale+pad*dx/l,cy+dy*scale+pad*dy/l];
   });
   const d='M'+expanded.map(p=>p.map(n=>n.toFixed(1)).join(' ')).join('L')+'Z';
   fx.wide.setAttribute('d',d);fx.core.setAttribute('d',d);
   const radius=5+2*Math.sin(t*3),corners=[[minX-10,minY-9],[maxX+10,minY-9],[maxX+9,maxY+9],[minX-9,maxY+9]];
   fx.sparkles.forEach((p,i)=>{
    const [x,y]=corners[i],r=radius+(i%2)*2;
    p.setAttribute('d','M'+x+' '+(y-r)+'Q'+(x+r*.18)+' '+(y-r*.18)+' '+(x+r)+' '+y+'Q'+(x+r*.18)+' '+(y+r*.18)+' '+x+' '+(y+r)+'Q'+(x-r*.18)+' '+(y+r*.18)+' '+(x-r)+' '+y+'Q'+(x-r*.18)+' '+(y-r*.18)+' '+x+' '+(y-r)+'Z');
   });
   const fs=clamp(vw*.013,16,23),bw=Math.max(86,fs*4.8),bh=fs+15;
   const bx=clamp(cx-bw/2,left+5,Math.max(left+5,right-bw-5));
   // Nearby simultaneous arrivals use distinct rows if their labels would overlap.
   const choices=[minY-bh-12,maxY+12,minY-bh*2-17,maxY+bh+17,minY-bh*3-22,maxY+bh*2+22];
   let by=choices.map(y=>clamp(y,top+5,Math.max(top+5,bottom-bh-5))).find(y=>!occupied.some(r=>bx<r.x+r.w+4&&bx+bw+4>r.x&&y<r.y+r.h+4&&y+bh+4>r.y));
   if(by===undefined)by=clamp(minY-bh-12,top+5,Math.max(top+5,bottom-bh-5));
   occupied.push({x:bx,y:by,w:bw,h:bh});
   fx.badge.setAttribute('transform','translate('+bx+' '+by+')');
   fx.badgeBg.setAttribute('width',bw);fx.badgeBg.setAttribute('height',bh);
   fx.text.setAttribute('x',bw/2);fx.text.setAttribute('y',bh/2+.5);fx.text.setAttribute('font-size',fs);
   const above=by+bh<cy,sy=above?by+bh:by,ey=above?minY-5:maxY+5;
   fx.leader.setAttribute('d','M'+(bx+bw/2)+' '+sy+'L'+cx+' '+ey);
   const opacity=t>4.25?Math.max(0,(5-t)/.75):1;
   fx.element.setAttribute('opacity',opacity);
  }
  if(activeArrivals.size)arrivalFrame=requestAnimationFrame(renderArrivals);
 }

 // Shared town graphics use a restrained, consistent palette rather than student-like samples.
 function springCommonArtwork(slot){
  const width=800,height=slot.cloth?Math.round(800*slot.cloth[3]/slot.cloth[2]):slot.kind==='banner'?200:slot.kind==='portrait'?1200:slot.kind==='logo'?800:450;
  const ivory='#f4efdf',green='#365a43',trim='#b9c5a9';
  let body='<rect width="'+width+'" height="'+height+'" fill="'+ivory+'"/>';
  const leaf='<path d="M50 86V49" fill="none" stroke="'+green+'" stroke-width="4" stroke-linecap="round"/><path d="M50 60C17 57 9 37 10 15C32 15 50 31 50 60Z M50 60C53 32 70 14 90 15C90 43 76 56 50 60Z" fill="'+green+'"/>';
  const sprout=(x,y,scale)=>'<g transform="translate('+x+' '+y+') scale('+scale+')">'+leaf+'</g>';
  const txt=(y,size,label,weight=700)=>'<text x="400" y="'+y+'" text-anchor="middle" dominant-baseline="central" fill="'+green+'" font-size="'+size+'" font-weight="'+weight+'">'+label+'</text>';
  if(slot.kind==='logo'){
   body+='<circle cx="400" cy="400" r="350" fill="none" stroke="'+trim+'" stroke-width="18"/>'+sprout(135,125,5.3);
  }else if(slot.kind==='banner'){
   const size=bannerTextSize(['우리 반 금연 캠페인'],height);
   body+='<rect x="13" y="13" width="774" height="'+(height-26)+'" fill="none" stroke="'+trim+'" stroke-width="4"/>'+txt(height/2,Math.min(size,74),'우리 반 금연 캠페인');
  }else if(slot.kind==='portrait'){
   body+='<rect x="24" y="24" width="752" height="1152" fill="none" stroke="'+trim+'" stroke-width="7"/>'+sprout(225,120,3.5)+txt(650,112,'금연 캠페인')+txt(810,112,'축제 안내')+'<path d="M190 975H610" stroke="'+trim+'" stroke-width="12" stroke-linecap="round"/>';
  }else {
   body+='<rect x="13" y="13" width="774" height="424" fill="none" stroke="'+trim+'" stroke-width="5"/>'+txt(163,100,'금연 캠페인')+txt(294,90,'축제 안내');
  }
  return 'data:image/svg+xml;charset=utf-8,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="'+width+'" height="'+height+'" viewBox="0 0 '+width+' '+height+'" font-family="system-ui,Apple SD Gothic Neo,Malgun Gothic,Noto Sans CJK KR,sans-serif">'+body+'</svg>');
 }
 function seasideCommonArtwork(slot){
  const width=800,height=Math.round(width/physicalRatio(slot));
  const ivory='#f4efdf',green='#365a43',trim='#b9c5a9';
  let body='<rect width="'+width+'" height="'+height+'" fill="'+ivory+'"/>';
  const leaf='<path d="M50 86V49" fill="none" stroke="'+green+'" stroke-width="4" stroke-linecap="round"/><path d="M50 60C17 57 9 37 10 15C32 15 50 31 50 60Z M50 60C53 32 70 14 90 15C90 43 76 56 50 60Z" fill="'+green+'"/>';
  const sprout=(x,y,scale)=>'<g transform="translate('+x+' '+y+') scale('+scale+')">'+leaf+'</g>';
  const txt=(y,size,label,weight=700)=>'<text x="400" y="'+y+'" text-anchor="middle" dominant-baseline="central" fill="'+green+'" font-size="'+size+'" font-weight="'+weight+'">'+label+'</text>';
  if(slot.kind==='logo'){
   body+='<circle cx="400" cy="400" r="350" fill="none" stroke="'+trim+'" stroke-width="18"/>'+sprout(135,125,5.3);
  }else if(slot.kind==='banner'){
   const size=bannerTextSize(['우리 반 금연 캠페인'],height);
   body+='<rect x="13" y="13" width="774" height="'+(height-26)+'" fill="none" stroke="'+trim+'" stroke-width="4"/>'+txt(height/2,Math.min(size,74),'우리 반 금연 캠페인');
  }else if(slot.kind==='portrait'){
   body+='<rect x="24" y="24" width="752" height="'+(height-48)+'" fill="none" stroke="'+trim+'" stroke-width="7"/>'+sprout(225,height*.10,Math.min(3.5,height*.003))+txt(height*.54,Math.min(112,height*.10),'금연 캠페인')+txt(height*.675,Math.min(112,height*.10),'축제 안내')+'<path d="M190 '+(height*.8125)+'H610" stroke="'+trim+'" stroke-width="12" stroke-linecap="round"/>';
  }else {
   body+='<rect x="13" y="13" width="774" height="'+(height-26)+'" fill="none" stroke="'+trim+'" stroke-width="5"/>'+txt(height*.3622,Math.min(100,height*.23),'금연 캠페인')+txt(height*.6533,Math.min(90,height*.20),'축제 안내');
  }
  return 'data:image/svg+xml;charset=utf-8,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="'+width+'" height="'+height+'" viewBox="0 0 '+width+' '+height+'" font-family="system-ui,Apple SD Gothic Neo,Malgun Gothic,Noto Sans CJK KR,sans-serif">'+body+'</svg>');
 }
 function commonArtwork(slot){return townTheme==='spring'?springCommonArtwork(slot):seasideCommonArtwork(slot);}
 function resetExport(){
  exportGeneration++;
  if(downloadURL){URL.revokeObjectURL(downloadURL);downloadURL=null}
  el('downloadReady').removeAttribute('href');el('downloadReady').hidden=true;
  el('exportStatus').textContent=state().ended?'전체 마을을 PNG 이미지로 저장합니다.':'작업 종료 후 저장할 수 있습니다.';
  el('saveTown').disabled=!state().ended||exporting;
 }
 function refresh(){
  const s=state();
  if(townTheme!==s.theme){clearArrivals();prepareTown(s.theme);}
  const bySlot=live?activeWorks(s):null;
  if(!canAnimate())clearArrivals();
  if(live)s.ids=Object.keys(bySlot).map(Number);
  const count=s.ids.length;
  slots.forEach((slot,i)=>{
   const assignment=s.ids.indexOf(slot.id),pending=pendingArrivals.get(slot.id);
   const displayed=live?(pending?pending.prior:bySlot[slot.id]):null;
   const isStudent=live?!!displayed:assignment!==-1&&!pending,isCommon=!isStudent&&s.ended;
   slot.displayKind=isStudent?'student':isCommon?'common':'empty';
   // The demo assigns mock student numbers in posting order, never using a physical slot ID as the student number.
   slot.owner=isStudent?{classNo,studentNo:live?displayed.studentNo:assignment+1,demo:!live}:null;
   if(isCommon&&!slot.commonSrc)slot.commonSrc=commonArtwork(slot);
   const src=isCommon?slot.commonSrc:(live&&isStudent?displayed.image:slot.src);
   slot.displaySrc=isStudent?src:null;
   slot.artNodes.forEach(node=>{if(node.getAttribute('href')!==src)node.setAttribute('href',src)});
   setSlotVisible(slot,isStudent||isCommon);
   slot.group.setAttribute('tabindex',isStudent?'0':'-1');
   slot.group.classList.toggle('slot-unavailable',!isStudent);
   if(isStudent){
    slot.group.removeAttribute('aria-hidden');
    slot.group.setAttribute('aria-label','6학년 '+classNo+'반 '+slot.owner.studentNo+'번 작품 · '+slot.n);
   }else{
    slot.group.setAttribute('aria-hidden','true');
    slot.group.classList.remove('preview-highlight');
   }
  });
  samples=count>0;updateStatus();
  el('classBadge').textContent='6학년 '+classNo+'반';
  el('submissionBadge').innerHTML='제출 <b>'+count+' / '+s.expected+'</b>명';
  const statusText=live&&!boardConnected?'연결 확인 중':live&&!s.ready?'불러오는 중':s.status==='waiting'?'수업 준비 중':s.ended?'제작 종료':'제작 중';
  el('sessionBadge').textContent=statusText;
  el('managerCount').textContent='6학년 '+classNo+'반 · '+TOWN_THEMES[s.theme].label+' · '+count+' / '+s.expected+'명 제출'+(s.ended?' · 공통 디자인 '+(slots.length-count)+'곳':'');
  const progress=el('managerProgressFill');progress.style.width=Math.min(100,100*count/s.expected)+'%';
  progress.parentElement.setAttribute('aria-valuemax',s.expected);progress.parentElement.setAttribute('aria-valuenow',count);
  el('managerState').textContent=statusText;
  resetExport();
  el('manageClass').value=classNo;
  el('expectedCount').value=s.expected;
  el('endBtn').disabled=s.ended||s.status==='waiting'||themeBusy||(live&&(!s.ready||!boardConnected||switching));
  el('expectedCount').disabled=themeBusy||(live&&(!s.ready||!boardConnected||switching));
  el('resetBtn').disabled=themeBusy||(live&&(!s.ready||!boardConnected||switching));
  el('manageClass').disabled=switching||themeBusy;
  el('themeSelect').value=s.theme;
  const themeLocked=s.ids.length>0||s.people>0||s.ended;
  el('themeSelect').disabled=themeBusy||switching||themeLocked||(live&&(!s.ready||!s.peopleReady||!boardConnected));
  el('themeStatus').textContent=themeLocked?'학생이 참여했거나 제작이 종료되었습니다. 초기화 후 변경할 수 있어요.':'학생이 참여하기 전에 마을을 선택해 주세요.';
  el('studentOpenLink').href=live?'student.html':'student.html?demoClass='+classNo+'&demoTheme='+s.theme;
  el('startBtn').hidden=!(live&&s.status==='waiting');
  el('startBtn').disabled=themeBusy||(live&&(!s.ready||!boardConnected));
  el('endBtn').textContent=s.ended?'작업 종료됨':'작업 종료';
  el('demoNext').disabled=s.ended||count>=s.expected;
  el('samples').disabled=s.ended;
  el('samples').textContent=count>=s.expected?'예시 작품 숨기기':'예시 작품 채우기';
  el('samples').setAttribute('aria-pressed',String(count>=s.expected));
  el('resumeBtn').hidden=!s.ended;el('resumeBtn').disabled=live&&(!s.ready||!boardConnected);
 }
 function openPanel(){el('teacherPanel').hidden=false;el('managerClose').focus();}
 function closePanel(){el('teacherPanel').hidden=true;el('testToolsPanel').hidden=true;}
 function ask(title,description,label,action){
  el('teacherConfirmTitle').textContent=title;el('teacherConfirmText').textContent=description;
  el('teacherOK').textContent=label;confirmAction=action;el('teacherConfirm').hidden=false;el('teacherCancel').focus();
 }
 function hideConfirm(){el('teacherConfirm').hidden=true;confirmAction=null;}
 function addDemo(){
  const s=state();if(s.ended||s.ids.length>=s.expected)return;
  const free=slots.filter(a=>!s.ids.includes(a.id));const chosen=free[Math.floor(Math.random()*free.length)];
  s.ids.push(chosen.id);queueArrival(chosen,null);refresh();setView('all');
 }
 async function changeClass(n){
  if(switching||themeBusy)return;
  clearArrivals();
  if(!live){classNo=n;setView('all');refresh();return}
  const subscribedAt=Date.now();
  switching=true;const gen=++classGeneration;stopClassWatch();classNo=n;el('loginClass').value=n;setView('all');
  const s=state();Object.assign(s,{ready:false,works:{},ids:[],ended:false,status:'waiting',epoch:null,people:0,peopleReady:false});refresh();
  try{
   const m=await TownDB.ensureClass(n);if(gen!==classGeneration)return;
   Object.assign(s,{expected:m.expected,epoch:m.epoch,status:m.status,ended:m.status==='ended',theme:normalizeTheme(m.theme)});refresh();
   const initialEpoch=s.epoch;
   let receivedWorks=false,baselineTaken=false,seenEpoch=null,seen={};
   // Reconcile on BOTH feeds: Firebase may deliver the new work before the
   // corresponding theme/session metadata. Never throw away the raw snapshot.
   function reconcile(){
    if(townTheme!==s.theme){clearArrivals();prepareTown(s.theme);}
    if(!receivedWorks||!s.epoch||s.status==='waiting'){refresh();return;}
    if(seenEpoch!==s.epoch){seenEpoch=s.epoch;seen={};}
    const prev=seen,next=activeWorks(s);
    const initial=!baselineTaken&&s.epoch===initialEpoch;
    baselineTaken=true;seen=next;
    for(const id of Object.keys(prev))if(!next[id]){
     const v=pendingArrivals.get(+id);if(v)clearTimeout(v.timer);pendingArrivals.delete(+id);clearEffect(+id);
    }
    if(canAnimate()){
     const changed=Object.keys(next).filter(id=>{
      const w=next[id],old=prev[id];
      // Old works on reopening an existing class are not new submissions.
      // A first snapshot can itself be the first live submission.
      if(initial&&!(Number.isFinite(+w.updatedAt)&&+w.updatedAt>=subscribedAt-20000))return false;
      return !old||old.studentNo!==w.studentNo||old.updatedAt!==w.updatedAt||old.image!==w.image;
     });
     if(changed.length){
      if(!openWork)setView('all');
      changed.forEach(id=>queueArrival(slots.find(x=>x.id===+id),prev[id]||null));
     }
    }
    refresh();
   }
   const watchError=e=>{if(gen!==classGeneration)return;s.ready=false;clearArrivals();refresh();notice('교사 화면 연결을 다시 확인해 주세요. PIN을 다시 입력하면 연결할 수 있습니다.');stopClassWatch();el('teacherGate').hidden=false;el('teacherPIN').focus();};
   classWatch.push(TownDB.subscribe('board',n,'meta',m=>{
    if(gen!==classGeneration)return;
    if(!m){clearArrivals();Object.assign(s,{ready:false,ids:[],status:'waiting',epoch:null,ended:false,people:0,peopleReady:false});refresh();return;}
    if(s.epoch!==m.epoch)clearArrivals();
    Object.assign(s,{expected:m.expected,epoch:m.epoch,status:m.status,ended:m.status==='ended',theme:normalizeTheme(m.theme)});
    reconcile();
   },watchError));
   classWatch.push(TownDB.subscribe('board',n,'booking/people',people=>{
    if(gen!==classGeneration)return;s.people=Object.keys(people||{}).length;s.peopleReady=true;refresh();
   },watchError));
   classWatch.push(TownDB.subscribe('board',n,'works',raw=>{
    if(gen!==classGeneration)return;
    s.works=raw||{};s.ready=true;receivedWorks=true;reconcile();
   },watchError));
  }finally{switching=false;refresh();}
 }
 function setGallery(v){
  gallery=v;if(v){if(!canAnimate())clearArrivals();refresh();}document.body.classList.toggle('gallery-mode',v);el('galleryDock').hidden=!v;
  if(v){closePanel();if(numbered)el('indices').click();setView('all');}
 }
 el('teacherLogin').onsubmit=async e=>{
  e.preventDefault();const pin=el('teacherPIN').value;
  if(!/^\d{4}$/.test(pin)){el('pinError').textContent='PIN은 숫자 4자리예요.';el('pinError').hidden=false;return}
  el('teacherEnter').disabled=true;el('teacherEnter').textContent='확인 중…';el('pinError').hidden=true;
  try{
   if(live)await TownDB.boardLogin(pin);
   await changeClass(+el('loginClass').value);
   if(live&&!window.townBoardConnectionWatch)window.townBoardConnectionWatch=TownDB.subscribeConnection('board',connected=>{boardConnected=connected;refresh();});
   el('teacherPIN').value='';el('teacherGate').hidden=true;
  }catch(e){el('pinError').textContent=TownDB.normalizeError(e);el('pinError').hidden=false;el('teacherPIN').select();}
  finally{el('teacherEnter').disabled=false;el('teacherEnter').textContent='수업 화면 열기';}
 };
 el('teacherGate').hidden=false;el('testToolsOpen').hidden=live;
 el('manageBtn').onclick=openPanel;el('managerClose').onclick=closePanel;
 el('testToolsOpen').onclick=()=>{el('testToolsPanel').hidden=false;el('testToolsClose').focus()};
 el('testToolsClose').onclick=()=>{el('testToolsPanel').hidden=true;el('testToolsOpen').focus()};
 el('qrOpen').disabled=!studentUrl;el('copyStudentUrl').disabled=!studentUrl;
 el('studentUrlStatus').textContent=studentUrl?'학급별로 QR을 바꿀 필요 없이 하나의 주소를 사용합니다.':'압축 파일에서 실행 중입니다. GitHub Pages에 배포되면 QR과 접속 주소가 자동으로 활성화됩니다.';
 async function copyAddress(status){
  if(!studentUrl)return;
  try{
   if(navigator.clipboard?.writeText)await navigator.clipboard.writeText(studentUrl);
   else throw new Error('clipboard');
   status.textContent='접속 주소를 복사했습니다.';
  }catch(_){
   const input=document.createElement('textarea');input.value=studentUrl;input.setAttribute('readonly','');input.style.position='fixed';input.style.left='-9999px';document.body.appendChild(input);
   input.select();let copied=false;try{copied=document.execCommand('copy')}catch(_){}
   input.remove();status.textContent=copied?'접속 주소를 복사했습니다.':'자동 복사가 지원되지 않습니다. 주소: '+studentUrl;
  }
 }
 el('copyStudentUrl').onclick=()=>copyAddress(el('studentUrlStatus'));
 el('qrCopy').onclick=()=>copyAddress(el('qrCopyStatus'));
 el('qrOpen').onclick=()=>{
  if(!studentUrl)return;
  try{
   const m=TownQR(studentUrl),n=m.length+8;
   const path=m.flatMap((row,y)=>row.flatMap((dark,x)=>dark?['M'+(x+4)+' '+(y+4)+'h1v1h-1z']:[])).join('');
   el('qrMatrix').setAttribute('viewBox','0 0 '+n+' '+n);el('qrBg').setAttribute('width',n);el('qrBg').setAttribute('height',n);el('qrPath').setAttribute('d',path);
   el('qrAddress').textContent=studentUrl;el('qrCopyStatus').textContent='';el('qrPanel').hidden=false;el('qrClose').focus();
  }catch(_){el('studentUrlStatus').textContent='QR 코드 생성에 실패했습니다. 접속 주소를 복사해 주세요.'}
 };
 el('qrClose').onclick=()=>{el('qrPanel').hidden=true;el('qrOpen').focus()};
 el('saveTown').onclick=async()=>{
  if(!state().ended||exporting)return;
  resetExport();const generation=exportGeneration,saveClass=classNo;
  exporting=true;el('saveTown').disabled=true;el('exportStatus').textContent='전체 마을 이미지를 만드는 중…';
  try{
   const blob=await TownExport.make(scene);
   if(generation!==exportGeneration)return;
   downloadURL=URL.createObjectURL(blob);const a=el('downloadReady');a.href=downloadURL;
   a.download='6학년-'+saveClass+'반-금연캠페인타운.png';a.hidden=false;
   el('exportStatus').textContent='이미지 생성 완료. 자동 다운로드가 되지 않으면 아래 링크를 눌러 주세요.';
   a.click();
  }catch(e){
   if(generation===exportGeneration)el('exportStatus').textContent='저장 실패: '+(e?.message||'다시 시도해 주세요.');
  }finally{exporting=false;el('saveTown').disabled=!state().ended;}
 };

 el('manageClass').onchange=async e=>{try{await changeClass(+e.target.value)}catch(err){errorNotice(err);el('teacherGate').hidden=false;el('pinError').textContent=TownDB.normalizeError(err);el('pinError').hidden=false;}};
 el('themeSelect').onchange=async e=>{
  const requested=normalizeTheme(e.target.value),s=state(),cls=classNo;
  if(themeBusy||switching||s.ids.length||s.people||s.ended||requested===s.theme){refresh();return;}
  themeBusy=true;refresh();
  try{
   if(live){await TownDB.setTheme(cls,requested);if(cls!==classNo)return;
    // The metadata listener reconciles theme and works in one place.
   }else{s.theme=requested;try{localStorage.setItem('town-demo-theme-'+cls,requested);}catch(_){}}
   refresh();setView('all');notice(TOWN_THEMES[requested].label+'로 설정했어요.');
  }catch(err){errorNotice(err)}finally{themeBusy=false;refresh();}
 };
 el('expectedCount').onchange=async e=>{const expected=clamp(Math.trunc(+e.target.value)||22,Math.max(1,state().ids.length),24);if(live){try{await TownDB.setMeta(classNo,{expected});}catch(err){errorNotice(err);refresh();}}else{state().expected=expected;refresh();}};
 el('demoNext').onclick=()=>{if(!live){closePanel();addDemo()}};
 el('samples').onclick=()=>{
  if(live)return;const s=state();if(s.ended)return;clearArrivals();
  if(s.ids.length>=s.expected)s.ids=[];
  else {const free=slots.filter(a=>!s.ids.includes(a.id));for(let i=free.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[free[i],free[j]]=[free[j],free[i]];}s.ids.push(...free.slice(0,s.expected-s.ids.length).map(a=>a.id));}
  refresh();setView('all');closePanel();
 };
 el('endBtn').onclick=()=>{
  const s=state();if(s.ended||s.status==='waiting')return;const missing=s.expected-s.ids.length;
  ask('작업을 종료할까요?', (missing>0?'아직 '+missing+'명이 제출하지 않았습니다.\n':'모든 학생의 작품이 모였습니다.\n')+'빈 게시판은 공통 디자인으로 채워지고 공동 감상 단계로 이동합니다.','작업 종료',async()=>{
   try{if(live){await TownDB.setMeta(classNo,{status:'ended'});}else{s.ended=true;s.status='ended';refresh();}setGallery(true);}
   catch(e){errorNotice(e);}
  });
 };
 function closeReset(){if(resetBusy)return;el('adminResetPanel').hidden=true;el('adminEmail').value='';el('adminPassword').value='';el('adminResetError').hidden=true;}
 el('adminResetCancel').onclick=closeReset;
 el('adminResetForm').onsubmit=async e=>{
  e.preventDefault();if(resetBusy||resetClassNo==null)return;
  resetBusy=true;el('adminResetSubmit').disabled=true;el('adminResetCancel').disabled=true;el('adminResetError').hidden=true;
  const email=el('adminEmail').value.trim(),password=el('adminPassword').value,cls=resetClassNo;
  try{await TownDB.resetClass(cls,sessions[cls].expected,email,password,sessions[cls].theme);resetBusy=false;closeReset();notice('6학년 '+cls+'반 데이터 초기화 완료');setView('all');}
  catch(err){el('adminResetError').textContent=TownDB.normalizeError(err);el('adminResetError').hidden=false;el('adminPassword').value='';el('adminPassword').focus();}
  finally{resetBusy=false;el('adminResetSubmit').disabled=false;el('adminResetCancel').disabled=false;}
 };
 el('resetBtn').onclick=()=>ask('이 학급을 초기화할까요?','6학년 '+classNo+'반의 '+(live?'작품·학생 배정 정보만 삭제됩니다. 저장이 필요한 작품은 먼저 PNG로 저장해 주세요.':'테스트 작품만 삭제됩니다.'),'초기화',()=>{
  if(live){resetClassNo=classNo;el('adminResetMessage').textContent='6학년 '+classNo+'반을 초기화하려면 교사 계정으로 인증해 주세요.';el('adminEmail').value='';el('adminPassword').value='';el('adminResetError').hidden=true;el('adminResetPanel').hidden=false;el('adminEmail').focus();}
  else{clearArrivals();state().ids=[];state().ended=false;state().status='open';refresh();setView('all');}
 });
 async function resume(){if(live){try{await TownDB.setMeta(classNo,{status:'open'});}catch(e){errorNotice(e)}}else{state().ended=false;state().status='open';refresh()}}
 el('resumeBtn').onclick=resume;el('startBtn').onclick=resume;
 el('teacherCancel').onclick=hideConfirm;
 el('teacherOK').onclick=()=>{const action=confirmAction;hideConfirm();action?.();};
 el('galleryBtn').onclick=()=>setGallery(true);
 el('galleryBack').onclick=()=>setGallery(false);
 el('galleryFullscreen').onclick=()=>el('fullscreen').click();
 document.addEventListener('keydown',e=>{
  if(e.key!=='Escape'||openWork)return;
  if(!el('adminResetPanel').hidden)closeReset();else if(!el('teacherConfirm').hidden)hideConfirm();else if(!el('qrPanel').hidden)el('qrClose').click();else if(!el('testToolsPanel').hidden)el('testToolsClose').click();else if(!el('teacherPanel').hidden)closePanel();
 });
 refresh();
}
