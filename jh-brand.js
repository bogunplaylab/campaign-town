/* 보건플레이랩 by JH Studio — adapted from the provided brand kit.
   Mount only on the active home screen or lesson screen, never in the preview iframe. */
window.JHBrand = (() => {
 let current=null, cleanup=null, currentMode=null;
 function unmount(){
  if(cleanup)cleanup();cleanup=null;
  if(current)current.remove();current=null;currentMode=null;
 }
 function mount({mode='home',logo='small',target=document.body,assetBase='assets/'}={}){
  if(current&&currentMode===mode&&current.parentElement===target)return current;
  unmount();
  const host=document.createElement('div');host.id='jh-brand-root';host.dataset.brandMode=mode;
  if(mode==='game'){
   host.innerHTML='<span class="jh-brand-game">© JH Studio</span>';
  }else{
   // The supplied horizontal logo is a WebP. No change to the original title/background.
   const logoFile=logo==='large'?'brand-logo-large.png':'brand-logo-small.webp';
   host.innerHTML=`<div class="jh-brand-home ${logo==='large'?'large':''}"><img src="${assetBase}${logoFile}" alt="보건플레이랩 by JH Studio"><button type="button" class="jh-info" aria-haspopup="dialog" aria-expanded="false" aria-controls="jh-copyright-dialog">ⓘ 저작권 안내</button></div>
   <div class="jh-brand-overlay" hidden><section class="jh-brand-dialog" id="jh-copyright-dialog" role="dialog" aria-modal="true" aria-labelledby="jh-copyright-title" tabindex="-1">
    <button class="jh-close" type="button" aria-label="저작권 안내 닫기">×</button>
    <img src="${assetBase}brand-logo-small.webp" alt="보건플레이랩 by JH Studio">
    <h2 id="jh-copyright-title">콘텐츠 저작권 및 이용 안내</h2>
    <p>본 웹앱은 초등학교 보건교육을 목적으로 보건교사가 기획·제작한 체험형 교육 콘텐츠입니다.</p>
    <div class="jh-warning"><span class="jh-warning-icon" aria-hidden="true"><i></i></span><p>제작자의 사전 허락 없이 본 콘텐츠와 소스코드를 무단 복제·수정·재배포하거나 상업적으로 이용하는 것을 금지합니다.</p></div>
    <small>© 2026 JH Studio. All rights reserved.</small>
   </section></div>`;
   const overlay=host.querySelector('.jh-brand-overlay'),info=host.querySelector('.jh-info'),closeBtn=host.querySelector('.jh-close');
   let inertNodes=[];
   function close(restore=true){
    if(overlay.hidden)return;
    overlay.hidden=true;overlay.classList.remove('open');info.setAttribute('aria-expanded','false');
    inertNodes.forEach(node=>node.removeAttribute('inert'));inertNodes=[];
    if(restore)info.focus();
   }
   function open(){
    if(!overlay.hidden)return;
    overlay.hidden=false;overlay.classList.add('open');info.setAttribute('aria-expanded','true');
    // Keep keyboard and pointer interactions on the notice, not underlying class controls.
    if(target===document.body){
     inertNodes=Array.from(target.children).filter(node=>node!==host&&!node.hasAttribute('inert')&&!['SCRIPT','STYLE','LINK'].includes(node.tagName));
     inertNodes.forEach(node=>node.setAttribute('inert',''));
    }
    closeBtn.focus();
   }
   const keyboard=e=>{
    if(overlay.hidden)return;
    if(e.key==='Escape'){e.preventDefault();e.stopPropagation();close();}
    else if(e.key==='Tab'){e.preventDefault();closeBtn.focus();}
   };
   info.addEventListener('click',open);closeBtn.addEventListener('click',()=>close());
   overlay.addEventListener('click',e=>{if(e.target===overlay)close()});
   window.addEventListener('keydown',keyboard,true);
   cleanup=()=>{close(false);window.removeEventListener('keydown',keyboard,true);};
  }
  target.appendChild(host);current=host;currentMode=mode;return host;
 }
 function boot(){
  if(new URLSearchParams(location.search).has('studentPreview'))return;
  const studentWelcome=document.getElementById('welcome'),gate=document.getElementById('teacherGate');
  if(!studentWelcome&&!gate)return;
  const sync=()=>{
   const home=studentWelcome?document.body.classList.contains('welcome-mode'):!gate.hidden;
   mount({mode:home?'home':'game',target:home?document.body:document.querySelector('main')});
  };
  sync();
  const observer=new MutationObserver(sync);
  observer.observe(studentWelcome?document.body:gate,{attributes:true,attributeFilter:studentWelcome?['class']:['hidden']});
 }
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',boot,{once:true});else boot();
 return {mount,unmount};
})();
