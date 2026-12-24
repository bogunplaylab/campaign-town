/* Firebase connectivity for the web app. No admin credentials or PIN in the live frontend. */
(function(global){
 'use strict';
 const live=/^https?:$/.test(location.protocol);
 const ROOT='campaignTown', ADMIN_UID='Io7F0iUVKTWzp2Ymp6vjeOoEjTN2';
 const SDK='https://www.gstatic.com/firebasejs/13.5.1/';
 let sdkPromise,contextPromise,context,role;
 const fail=(message,code)=>Object.assign(new Error(message),{townCode:code});
 const init=async name=>{
  if(!sdkPromise)sdkPromise=Promise.all([import(SDK+'firebase-app.js'),import(SDK+'firebase-auth.js'),import(SDK+'firebase-database.js')]);
  return sdkPromise;
 };
 async function connect(name){
  if(!live)throw fail('로컬 미리보기에서는 실시간 연결을 사용하지 않습니다.','demo');
  if(contextPromise){if(role!==name)throw Error('Firebase role mismatch');return contextPromise;}
  role=name;
  contextPromise=(async()=>{
   if(!global.TOWN_FIREBASE_CONFIG?.databaseURL)throw fail('Firebase 연결 설정이 없습니다.','config');
   const [A,U,D]=await init(name),app=A.initializeApp(global.TOWN_FIREBASE_CONFIG,'town-'+name+'-v1'),auth=U.getAuth(app);
   // Separate named apps keep the student and board identities separate even on the same PC.
   await U.setPersistence(auth,name==='board'?U.browserSessionPersistence:U.browserLocalPersistence);
   await new Promise((resolve,reject)=>{const off=U.onAuthStateChanged(auth,()=>{off();resolve()},reject)});
   if(!auth.currentUser||!auth.currentUser.isAnonymous){if(auth.currentUser)await U.signOut(auth);await U.signInAnonymously(auth);}
   const db=D.getDatabase(app);context={A,U,D,app,auth,db,uid:auth.currentUser.uid};return context;
  })().catch(e=>{contextPromise=null;throw e});
  return contextPromise;
 }
 function classPath(c){if(![1,2,3,4].includes(+c))throw fail('학급 선택을 확인해 주세요.','class');return ROOT+'/classes/'+c}
 const path=(c,part='')=>classPath(c)+(part?'/'+part:'');
 const ref=(cx,p)=>cx.D.ref(cx.db,p);
 const read=async(cx,p)=>(await cx.D.get(ref(cx,p))).val();
 const write=(cx,p,v)=>cx.D.set(ref(cx,p),v);
 const patch=(cx,p,updates)=>cx.D.update(ref(cx,p),updates);
 const watch=(cx,p,callback,error)=>cx.D.onValue(ref(cx,p),s=>callback(s.val()),error);
 const newEpoch=()=>Date.now().toString(36)+'-'+Array.from(crypto.getRandomValues(new Uint8Array(10)),n=>n.toString(16).padStart(2,'0')).join('');
 const normalizeError=e=>e?.townCode?e.message:/auth\/operation-not-allowed/i.test(e?.code||'')?'Firebase 인증에서 익명 로그인 또는 이메일/비밀번호 사용 설정을 확인해 주세요.':/permission.denied|PERMISSION_DENIED/i.test(e?.code+' '+e?.message)?'권한 또는 수업 상태를 확인해 주세요.':/network|offline|timeout/i.test(e?.message+' '+e?.code)?'인터넷 연결을 확인하고 다시 시도해 주세요.':'연결에 문제가 생겼습니다. 다시 시도해 주세요.';
 const number=n=>{if(!Number.isInteger(+n)||+n<1||+n>30)throw fail('학생 번호를 확인해 주세요.','number');return String(+n)};
 async function boardLogin(pin){
  const cx=await connect('board');if(!/^\d{4}$/.test(pin))throw fail('PIN은 숫자 4자리입니다.','pin');
  try{await write(cx,ROOT+'/operators/'+cx.uid,{pin,attemptAt:cx.D.serverTimestamp()});}
  catch(e){throw fail('PIN을 다시 시도하려면 3초 후 입력해 주세요. 연결 상태와 보안 규칙도 확인해 주세요.','pin-wait')}
  try{await read(cx,ROOT+'/operatorCheck')}catch(e){throw fail('PIN이 맞지 않거나 교사용 권한을 확인하지 못했습니다.','pin')}
  return cx;
 }
 async function ensureClass(c){
  const cx=await connect('board'),p=path(c,'meta');
  let m=await read(cx,p);
  if(!m){try{await write(cx,p,{epoch:newEpoch(),expected:22,status:'open',theme:+c>=3?'seaside':'spring'})}catch(e){m=await read(cx,p);if(!m)throw e}}
  else if(m.status==='waiting')await patch(cx,p,{status:'open'});
  return read(cx,p);
 }
 async function setMeta(c,change){const cx=await connect('board');return patch(cx,path(c,'meta'),change);}
 async function setTheme(c,theme){
  if(!['spring','seaside','forest','future'].includes(theme))throw fail('마을 테마를 확인해 주세요.','theme');
  const cx=await connect('board'),p=path(c,'meta'),m=await read(cx,p);
  if(!m||m.status==='ended')throw fail('학급을 초기화한 후 마을을 변경해 주세요.','theme-locked');
  if((['spring','seaside','forest','future'].includes(m.theme)?m.theme:'spring')===theme)return m;
  try{await patch(cx,p,{theme,epoch:newEpoch()});}
  catch(e){if(/permission.denied|PERMISSION_DENIED/i.test(e?.code+' '+e?.message))throw fail('학생 참여 후에는 마을을 변경할 수 없습니다. 또는 Firebase 규칙을 업데이트해 주세요.','theme-locked');throw e;}
  return read(cx,p);
 }
 async function resetClass(c,expected,email,password,theme){
  const [A,U,D]=await init('board');
  const existing=A.getApps().find(app=>app.name==='town-reset-admin-v1'),app=existing||A.initializeApp(global.TOWN_FIREBASE_CONFIG,'town-reset-admin-v1');
  const auth=U.getAuth(app);await U.setPersistence(auth,U.inMemoryPersistence);
  let signed=false;
  try{
   const cred=await U.signInWithEmailAndPassword(auth,email,password);signed=true;
   if(cred.user.uid!==ADMIN_UID)throw fail('초기화 권한이 있는 교사 계정이 아닙니다.','admin');
   const db=D.getDatabase(app);
   await D.set(D.ref(db,classPath(c)),{meta:{epoch:newEpoch(),expected,status:'waiting',theme:['spring','seaside','forest','future'].includes(theme)?theme:'spring'}});
  }catch(e){if(e?.townCode)throw e;if(String(e?.code).startsWith('auth/'))throw fail('교사 계정 이메일 또는 비밀번호를 확인해 주세요.','admin-auth');throw e;}
  finally{if(signed||auth.currentUser)await U.signOut(auth).catch(()=>{});}
 }
 async function readMeta(c){const cx=await connect('student');return read(cx,path(c,'meta'));}
 async function joinStudent(c,n){
  const cx=await connect('student'),num=number(n),m=await read(cx,path(c,'meta'));
  if(!m||m.status==='waiting')throw fail('아직 이 학급의 수업이 시작되지 않았어요. 선생님께 확인해 주세요.','waiting');
  const existing=await read(cx,path(c,'booking/uids/'+cx.uid));
  if(existing&&existing.epoch===m.epoch){
   if(existing.number!==num)throw fail('이 디벗은 이미 '+existing.number+'번으로 참여 중이에요. 해당 번호를 다시 선택해 주세요.','already');
   const person=await read(cx,path(c,'booking/people/'+num));
   if(!person||person.uid!==cx.uid)throw fail('참여 상태를 다시 확인해 주세요.','conflict');
   const work=await read(cx,path(c,'works/'+num)),draft=await read(cx,path(c,'drafts/'+num));
   return {meta:m,person,work,draft};
  }
  if(m.status!=='open')throw fail('이미 작업이 종료된 학급이에요.','ended');
  const person={uid:cx.uid,epoch:m.epoch,slot:'0'};
  try{await patch(cx,classPath(c),{['booking/people/'+num]:person,['booking/uids/'+cx.uid]:{number:num,epoch:m.epoch}})}
  catch(e){
   const latest=await read(cx,path(c,'meta')).catch(()=>null);
   if(!latest||latest.epoch!==m.epoch||latest.status!=='open')throw fail('수업 상태가 바뀌었어요. 다시 접속해 주세요.','ended');
   if(/permission.denied|PERMISSION_DENIED/i.test(e?.code+' '+e?.message))throw fail('이미 다른 학생이 선택한 번호일 수 있어요. 번호를 확인해 주세요.','duplicate');
   throw e;
  }
  return {meta:m,person,work:null,draft:null};
 }
 async function personFor(cx,c,n,epoch){
  const num=number(n),m=await read(cx,path(c,'meta'));
  if(!m||m.epoch!==epoch||m.status!=='open')throw fail('작업이 종료되었거나 초기화되었어요.','ended');
  const person=await read(cx,path(c,'booking/people/'+num));
  if(!person||person.uid!==cx.uid||person.epoch!==epoch)throw fail('다시 참여해 주세요.','ownership');
  return person;
 }
 async function reserveSlot(c,n,epoch,ids){
  const cx=await connect('student'),num=number(n);
  // Concurrent writes are accepted only if BOTH the student's number and the physical spot match in the rules.
  let person=await personFor(cx,c,num,epoch);
  if(person.slot!=='0')return +person.slot;
  const free=await read(cx,path(c,'booking/slots'))||{};
  const options=ids.filter(id=>!free[id]);
  for(let i=options.length-1;i>0;i--){let j=Math.floor(Math.random()*(i+1));[options[i],options[j]]=[options[j],options[i]]}
  for(const id of options){
   person=await personFor(cx,c,num,epoch);if(person.slot!=='0')return +person.slot;
   const s=String(id);
   try{await patch(cx,classPath(c),{['booking/people/'+num]:{...person,slot:s},['booking/slots/'+s]:{uid:cx.uid,number:num,epoch}});return id}
   catch(e){if(!/permission.denied|PERMISSION_DENIED/i.test(e?.code+' '+e?.message))throw e;}
  }
  throw fail('방금 게시판이 모두 선택되었어요. 다른 게시판을 골라 주세요.','full');
 }
 async function releaseSlot(c,n,epoch){
  const cx=await connect('student'),num=number(n),person=await personFor(cx,c,num,epoch);
  if(person.slot==='0')return;
  await patch(cx,classPath(c),{['booking/people/'+num]:{...person,slot:'0'},['booking/slots/'+person.slot]:null});
 }
 async function releaseStudent(c,n,epoch){
  const cx=await connect('student'),num=number(n),person=await personFor(cx,c,num,epoch);
  const changes={['booking/people/'+num]:null,['booking/uids/'+cx.uid]:null};if(person.slot!=='0')changes['booking/slots/'+person.slot]=null;
  await patch(cx,classPath(c),changes);
 }
 async function submit(c,n,epoch,slot,image,model){
  const cx=await connect('student'),num=number(n),person=await personFor(cx,c,num,epoch);
  if(person.slot!==String(slot))throw fail('배정된 게시 위치를 다시 확인해 주세요.','ownership');
  if(!/^data:image\/(png|jpeg|webp);base64,/.test(image)||image.length>400000)throw fail('작품 파일이 너무 커요. 다시 미리보기해 주세요.','size');
  const work={uid:cx.uid,epoch,slot:String(slot),image,updatedAt:cx.D.serverTimestamp()};
  const changes={['works/'+num]:work};
  // If a very complex editable drawing exceeds the RTDB limit, retain its flattened
  // artwork as an editable background rather than leaving an out-of-date draft.
  const savedModel=typeof model==='string'&&model.length<=650000?model:JSON.stringify({bg:'#ffffff',bgBase:'#ffffff',bgTint:45,objects:[],baseImage:image});
  changes['drafts/'+num]={uid:cx.uid,epoch,slot:String(slot),model:savedModel};
  await patch(cx,classPath(c),changes);
 }
 function subscribe(name,c,key,callback,error){
  let closed=false,off=null;connect(name).then(cx=>{if(!closed)off=watch(cx,path(c,key),callback,error)}).catch(e=>{if(!closed)error?.(e)});
  return()=>{closed=true;off?.()};
 }
 function subscribeConnection(name,callback){
  let closed=false,off=null;connect(name).then(cx=>{if(!closed)off=watch(cx,'.info/connected',v=>callback(v===true),()=>callback(false))}).catch(()=>callback(false));
  return()=>{closed=true;off?.()};
 }
 global.TownDB={live,connect,normalizeError,boardLogin,ensureClass,setMeta,setTheme,resetClass,readMeta,joinStudent,reserveSlot,releaseSlot,releaseStudent,submit,subscribe,subscribeConnection};
})(window);
