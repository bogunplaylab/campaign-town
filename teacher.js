'use strict';
if(!studentPreview){
 const el=id=>document.getElementById(id);
 const live=TownDB.live;
 const sessions=Object.fromEntries([1,2,3,4].map(n=>[n,{expected:22,ids:[],ended:false,status:'open',epoch:null,works:{},ready:!live}]));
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
 function highlight(chosen){
  if(!chosen)return;chosen.group.classList.remove('preview-highlight');void chosen.group.getBoundingClientRect();chosen.group.classList.add('preview-highlight');
  setTimeout(()=>chosen.group.classList.remove('preview-highlight'),4300);
 }

 // Shared town graphics use a restrained, consistent palette rather than student-like samples.
 function commonArtwork(slot){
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
 function resetExport(){
  exportGeneration++;
  if(downloadURL){URL.revokeObjectURL(downloadURL);downloadURL=null}
  el('downloadReady').removeAttribute('href');el('downloadReady').hidden=true;
  el('exportStatus').textContent=state().ended?'전체 마을을 PNG 이미지로 저장합니다.':'작업 종료 후 저장할 수 있습니다.';
  el('saveTown').disabled=!state().ended||exporting;
 }
 function refresh(){
  const s=state(), bySlot=live?activeWorks(s):null;
  if(live)s.ids=Object.keys(bySlot).map(Number);
  const count=s.ids.length;
  slots.forEach((slot,i)=>{
   const assignment=s.ids.indexOf(slot.id),isStudent=assignment!==-1,isCommon=!isStudent&&s.ended;
   slot.displayKind=isStudent?'student':isCommon?'common':'empty';
   // The demo assigns mock student numbers in posting order, never using a physical slot ID as the student number.
   slot.owner=isStudent?{classNo,studentNo:live?bySlot[slot.id].studentNo:assignment+1,demo:!live}:null;
   if(isCommon&&!slot.commonSrc)slot.commonSrc=commonArtwork(slot);
   const src=isCommon?slot.commonSrc:(live&&isStudent?bySlot[slot.id].image:slot.src);
   slot.displaySrc=isStudent?src:null;
   slot.artNodes.forEach(node=>{if(node.getAttribute('href')!==src)node.setAttribute('href',src)});
   images[i].setAttribute('visibility',isStudent||isCommon?'visible':'hidden');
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
  el('managerCount').textContent='6학년 '+classNo+'반 · '+count+' / '+s.expected+'명 제출'+(s.ended?' · 공통 디자인 '+(slots.length-count)+'곳':'');
  const progress=el('managerProgressFill');progress.style.width=Math.min(100,100*count/s.expected)+'%';
  progress.parentElement.setAttribute('aria-valuemax',s.expected);progress.parentElement.setAttribute('aria-valuenow',count);
  el('managerState').textContent=statusText;
  resetExport();
  el('manageClass').value=classNo;
  el('expectedCount').value=s.expected;
  el('endBtn').disabled=s.ended||s.status==='waiting'||(live&&(!s.ready||!boardConnected||switching));
  el('expectedCount').disabled=live&&(!s.ready||!boardConnected||switching);
  el('resetBtn').disabled=live&&(!s.ready||!boardConnected||switching);
  el('manageClass').disabled=switching;
  el('startBtn').hidden=!(live&&s.status==='waiting');
  el('startBtn').disabled=live&&(!s.ready||!boardConnected);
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
  s.ids.push(chosen.id);refresh();setView('all');
  highlight(chosen);
 }
 async function changeClass(n){
  if(!live){classNo=n;setView('all');refresh();return}
  if(switching)return;
  switching=true;const gen=++classGeneration;stopClassWatch();classNo=n;el('loginClass').value=n;setView('all');
  const s=state();Object.assign(s,{ready:false,works:{},ids:[],ended:false,status:'waiting',epoch:null});refresh();
  try{
   const m=await TownDB.ensureClass(n);if(gen!==classGeneration)return;
   Object.assign(s,{expected:m.expected,epoch:m.epoch,status:m.status,ended:m.status==='ended'});refresh();
   let first=true;
   const watchError=e=>{if(gen!==classGeneration)return;s.ready=false;refresh();notice('교사 화면 연결을 다시 확인해 주세요. PIN을 다시 입력하면 연결할 수 있습니다.');stopClassWatch();el('teacherGate').hidden=false;el('teacherPIN').focus();};
   classWatch.push(TownDB.subscribe('board',n,'meta',m=>{
    if(gen!==classGeneration)return;
    if(!m){Object.assign(s,{ready:false,works:{},ids:[],status:'waiting',epoch:null,ended:false});refresh();return;}
    const changedEpoch=s.epoch!==m.epoch;if(changedEpoch){s.works={};first=true;}
    Object.assign(s,{expected:m.expected,epoch:m.epoch,status:m.status,ended:m.status==='ended'});
    refresh();
   },watchError));
   classWatch.push(TownDB.subscribe('board',n,'works',raw=>{
    if(gen!==classGeneration)return;
    const prev=activeWorks(s);s.works=raw||{};s.ready=true;const next=activeWorks(s);refresh();
    if(!first&&!s.ended){
     const changed=Object.keys(next).filter(id=>!prev[id]||prev[id].updatedAt!==next[id].updatedAt||prev[id].image!==next[id].image);
     if(changed.length&&!gallery){if(!openWork)setView('all');changed.forEach(id=>highlight(slots.find(x=>x.id===+id)));}
    }
    first=false;
   },watchError));
  }finally{switching=false;refresh();}
 }
 function setGallery(v){
  gallery=v;document.body.classList.toggle('gallery-mode',v);el('galleryDock').hidden=!v;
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
 el('expectedCount').onchange=async e=>{const expected=clamp(Math.trunc(+e.target.value)||22,Math.max(1,state().ids.length),24);if(live){try{await TownDB.setMeta(classNo,{expected});}catch(err){errorNotice(err);refresh();}}else{state().expected=expected;refresh();}};
 el('demoNext').onclick=()=>{if(!live){closePanel();addDemo()}};
 el('samples').onclick=()=>{
  if(live)return;const s=state();if(s.ended)return;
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
  try{await TownDB.resetClass(cls,sessions[cls].expected,email,password);resetBusy=false;closeReset();notice('6학년 '+cls+'반 데이터 초기화 완료');setView('all');}
  catch(err){el('adminResetError').textContent=TownDB.normalizeError(err);el('adminResetError').hidden=false;el('adminPassword').value='';el('adminPassword').focus();}
  finally{resetBusy=false;el('adminResetSubmit').disabled=false;el('adminResetCancel').disabled=false;}
 };
 el('resetBtn').onclick=()=>ask('이 학급을 초기화할까요?','6학년 '+classNo+'반의 '+(live?'작품·학생 배정 정보만 삭제됩니다. 저장이 필요한 작품은 먼저 PNG로 저장해 주세요.':'테스트 작품만 삭제됩니다.'),'초기화',()=>{
  if(live){resetClassNo=classNo;el('adminResetMessage').textContent='6학년 '+classNo+'반을 초기화하려면 교사 계정으로 인증해 주세요.';el('adminEmail').value='';el('adminPassword').value='';el('adminResetError').hidden=true;el('adminResetPanel').hidden=false;el('adminEmail').focus();}
  else{state().ids=[];state().ended=false;state().status='open';refresh();setView('all');}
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
