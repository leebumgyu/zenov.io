/* Keep the CONTROL and research identities separate. */
(()=>{
'use strict';
const local=false, ownerScreen='/control/api/research/desk';
const dialog=document.getElementById('researchGate'), box=dialog.querySelector('#rgBody');
const close=dialog.querySelector('.rgHead button');
let serial=0,working=false;
function busy(value){
 working=close.disabled=value;
 box.querySelectorAll('button').forEach(b=>b.disabled=value);
}
function render(title,description,content='',invite=false){
 dialog.setAttribute('aria-describedby','rgInfo');
 dialog.toggleAttribute('data-invite',invite);
 box.innerHTML='<h2 id="rgTitle" tabindex="-1"></h2><p id="rgInfo"></p>'+content;
 box.querySelector('h2').textContent=title;
 box.querySelector('p').textContent=description;
 if(!dialog.open)dialog.showModal();
 dialog.scrollTop=0;
 const first=box.querySelector('input:not([type=hidden])');
 (first&&matchMedia('(pointer:fine)').matches?first:box.querySelector('h2')).focus({preventScroll:true});
}
async function request(route,data){
 const opts={cache:'no-store',credentials:'same-origin',signal:AbortSignal.timeout(20000)};
 if(data)Object.assign(opts,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)});
 let result,response;
 try{response=await fetch(route,opts);result=await response.json()}
 catch{throw Error('연결을 확인한 뒤 다시 시도하세요.')}
 if(!response.ok)throw Object.assign(Error(result.error||'요청을 처리할 수 없습니다.'),{status:response.status});
 return result;
}
const post=(method,data)=>request('/research/api/'+method,data);
const idField='<label>아이디<input name="login" required maxlength="40" autocomplete="username" autocapitalize="none" spellcheck="false"></label>';
const alertBox='<div role="alert" class="rgError"></div>';
function submission(form,run){
 const error=form.querySelector('.rgError');
 form.onsubmit=async event=>{
  event.preventDefault();if(working)return;
  error.textContent='';busy(true);
  try{await run(Object.fromEntries(new FormData(form)))}
  catch(err){
   error.textContent=err.message;error.scrollIntoView({block:'nearest'});
   if(form.id==='login'){form.elements.password.value='';form.elements.password.focus({preventScroll:true})}
  }finally{busy(false)}
 };
}
const lifeHash='#research-life';
const demo=new URLSearchParams(location.search).get('demo');
const lifeTarget=demo==='family'?'#family':demo==='light-tree'?'#play':'';
const labPath=life=>life?'/research/?view=patent'+lifeTarget:'/research/';
const ownerLife=local?'/control/':'/control/?view=patent'+lifeTarget;
function login(ownerView='',life=false){
 const owner=!!ownerView;
 render(owner?'대표 로그인':'연구진 로그인',owner?'이 Mac의 CONTROL 대표 계정으로 로그인하세요.':
   (local?'맥 검토용 연구진 계정으로 로그인하세요.':'승인받은 연구진 아이디와 비밀번호를 입력하세요.'),
  '<form id="login" method="dialog">'+idField+
  '<label for="rgSecret">비밀번호</label><div class="rgPassword"><input id="rgSecret" type="password" name="password" maxlength="128" autocomplete="current-password" required><button type="button" aria-label="비밀번호 보기" aria-pressed="false">보기</button></div>'+
  alertBox+'<button type="submit" class="rgGo">로그인</button></form>'+
  '<div class="rgBottom"><span>'+(local?'이 Mac 전용':'교수·연구원 전용')+'</span>'+
  (owner?'<a href="/#research-login">연구진 로그인 →</a>':'<a href="/control/">대표 로그인 →</a>')+'</div>');
 const form=box.querySelector('form'),pass=form.elements.password,toggle=form.querySelector('.rgPassword button');
 if(life){
  box.querySelector('#rgInfo').textContent=(local?'맥 검토용 · ':'')+'특허 연구용 LIFE 열람을 허용받은 교수·연구원 계정으로 로그인하세요.';
  box.querySelector('.rgBottom a').href=ownerLife;
 }
 toggle.onclick=()=>{
  const reveal=pass.type==='password';
  pass.type=reveal?'text':'password';toggle.textContent=reveal?'숨기기':'보기';
  toggle.setAttribute('aria-pressed',String(reveal));toggle.setAttribute('aria-label','비밀번호 '+toggle.textContent);
 };
 async function submit(d){
  d.login=d.login.trim();
  const button=form.querySelector('[type=submit]');
  button.textContent='로그인 중…';
  let result;
  try{result=await post('login',d)}
  finally{button.textContent='로그인'}
  pass.value='';
  location.assign(owner&&result.owner?'/control/'+(ownerView==='owner'?'':'?view=research-'+ownerView):labPath(life));
 }
 submission(form,submit);

}
function fallback(reason){
 render('초대 링크 확인',reason+' 초대 없이 회원가입 탭에서도 신청할 수 있습니다.','<button type="button" class="rgGo">로그인 및 회원가입</button>');
 box.querySelector('button').onclick=()=>access();
}
// Public choices describe broad interests only. Live projects are protected by the lab session.
const choices={
 roles:['책임교수','연구교수','연구원','개발자'],
 catalog:['개인운동기록 · PSR','심박 회복과 피로','신체 기능과 운동 효과','인지·수면·정서','운동 지속성과 AI','호텔 웰니스']
};
function access(signup=false,token='',meta=choices,reviewCheck=null,life=false){
 login('',life);
 const title=box.querySelector('h2'),info=box.querySelector('#rgInfo'),form=box.querySelector('#login'),foot=box.querySelector('.rgBottom');
 title.textContent='리서치 랩';title.className='rgScreenReader';
 title.insertAdjacentHTML('afterend',
  '<div role="tablist" aria-label="연구진 계정" class="rgTabs">'+
  '<button type="button" role="tab" id="rgSignIn" aria-controls="rgSignInPanel">연구진 로그인</button>'+
  '<button type="button" role="tab" id="rgSignUp" aria-controls="rgSignUpPanel">회원가입</button></div>'+
  '<div id="rgSignInPanel" role="tabpanel" aria-labelledby="rgSignIn"></div>'+
  '<div id="rgSignUpPanel" role="tabpanel" aria-labelledby="rgSignUp" hidden></div>');
 const [signIn,signUp]=box.querySelectorAll('[role=tabpanel]');
 const tabs=[...box.querySelectorAll('[role=tab]')];
 if(life){
  foot.classList.add('rgLifeOwner');
  foot.querySelector('span').textContent='특허 연구용 LIFE';
  foot.querySelector('a').textContent='대표 관리자 로그인 →';
  title.after(foot);
  signIn.append(info,form);
 }else signIn.append(info,form,foot);
 function select(i,focus){
  if(working)return;
  if(i&&!signUp.firstChild)application(signUp,token,meta,reviewCheck);
  tabs.forEach((tab,n)=>{
   tab.setAttribute('aria-selected',String(n===i));
   tab.tabIndex=n===i?0:-1;
  });
  signIn.hidden=!!i;signUp.hidden=!i;
  dialog.setAttribute('aria-describedby',i?'rgSignupInfo':'rgInfo');
  dialog.toggleAttribute('data-invite',!!i);
  dialog.scrollTop=0;
  if(focus)tabs[i].focus({preventScroll:true});
  else if(matchMedia('(pointer:fine)').matches)(i?signUp:signIn).querySelector('input').focus({preventScroll:true});
  else tabs[i].focus({preventScroll:true});
 }
 tabs.forEach((tab,i)=>{
  tab.onclick=()=>select(i,true);
  tab.onkeydown=ev=>{
   const next={ArrowLeft:1-i,ArrowRight:1-i,Home:0,End:1}[ev.key];
   if(typeof next==='number'){ev.preventDefault();select(next,true)}
  };
 });
 select(signup?1:0,false);
}
function application(panel,token,meta,reviewCheck){
 panel.innerHTML='<p id="rgSignupInfo"></p>'+
  (local?'<p class="rgWhere">맥 검토용 · 이 신청은 온라인 관리자에 표시되지 않습니다. <a href="https://www.zenov.io/#research-signup" target="_blank" rel="noopener noreferrer">온라인에서 신청하기 ↗</a></p>':'<p class="rgWhere">zenov.io 온라인 접수 · 제출 후 LAB 접수번호를 확인하세요.</p>')+
  '<form id="rgApply" method="dialog"><div class="rgPair">'+
  '<label>이름<input name="name" autocomplete="name" required maxlength="40"></label>'+
  '<label>소속 기관<input name="org" required autocomplete="organization" placeholder="없으면 개인" maxlength="80"></label></div>'+
  '<div class="rgPair"><label>희망 연구 분야<select name="wish" required></select></label><label>희망 역할<select name="role" required></select></label></div>'+
  idField.replace('아이디','아이디 · 영문, 숫자, 점, 밑줄, 하이픈 3~40자')+
  '<div class="rgPair"><label>비밀번호 · 12자 이상<input type="password" name="password" autocomplete="new-password" minlength="12" maxlength="128" required></label>'+
  '<label>비밀번호 확인<input type="password" name="again" autocomplete="new-password" minlength="12" maxlength="128" required></label></div>'+
  '<label>참여 목적 및 희망 업무 (선택)<textarea name="message" maxlength="400" rows="2" placeholder="개인정보와 연구 대상자 정보는 제외해 주세요."></textarea></label>'+
  '<label class="rgConsent"><input name="consent" type="checkbox" required><span>'+
  (local?'이 Mac에만 검토 계정과 신청 정보를 저장하는 데 동의합니다. 실제 개인정보를 입력하지 마세요.':'가입 심사와 과제 관리를 위해 ZENOV가 이름, 소속, 계정과 신청 정보를 저장하는 데 동의합니다. 승인 후 이름과 소속은 같은 과제의 연구진에게 표시됩니다.')+
  '</span></label>'+alertBox+'<button type="submit" class="rgGo">회원가입 신청</button></form>';
 panel.querySelector('#rgSignupInfo').textContent=(token?'초대받은 이름과 소속 기관을 그대로 입력하세요. ':'누구나 신청할 수 있습니다. ')+'대표가 승인하고 과제를 배정하면 로그인할 수 있습니다.';
 const f=panel.querySelector('form');
 const submit=f.querySelector('[type=submit]');
 f.addEventListener('invalid',ev=>{
  const first=f.querySelector(':invalid');
  if(first!==ev.target)return;
  const names={name:'이름',org:'소속 기관',role:'희망 역할',wish:'희망 연구 분야',login:'아이디',password:'비밀번호',again:'비밀번호 확인',consent:'신청 정보 저장 동의'};
  const field=names[first.name]||'필수 항목';
  f.querySelector('.rgError').textContent='아직 접수되지 않았습니다. '+field+' 항목을 확인해 주세요.';
 },true);
 f.elements.login.minLength=3;
 f.elements.login.pattern='[A-Za-z0-9._\\-]{3,40}';
 meta.roles.forEach(x=>f.elements.role.add(new Option(x,x)));f.elements.role.value='연구원';
 f.elements.wish.add(new Option('분야 선택',''));
 meta.catalog.forEach((s,i)=>f.elements.wish.add(new Option(s,'R0'+(i+1))));
 submission(f,async d=>{
  if(d.password!==d.again)throw Error('비밀번호가 일치하지 않습니다.');
  delete d.again;if(token)d.invitation=token;d.consent=d.consent==='on';
  try{
   submit.textContent='접수 중…';
   const result=await post('apply',d);
   if(!Number.isSafeInteger(result?.id)||result.id<2)throw Error('접수번호를 확인하지 못했습니다. 관리자에게 접수 여부를 확인해 주세요.');
   render('가입 신청이 접수되었습니다',local?'이 Mac의 관리자에게만 접수되었습니다. 온라인에서 사용할 계정은 zenov.io에서 신청하세요.':'온라인 관리자에게 접수되었습니다. 대표 승인과 과제 배정이 끝나면 로그인할 수 있습니다.',
    '<div class="rgReceipt" role="status"><span>'+(local?'맥 검토용':'zenov.io')+' 접수번호</span><b>LAB-'+result.id+'</b><span>승인 대기</span></div>'+
    '<button class="rgGo" type="button">확인</button>');
   const done=box.querySelector('button');
   done.onclick=()=>dialog.close();
   // A slow CONTROL check must never delay the application receipt.
   reviewCheck?.then(control=>{
    if(control?.labOwner&&done.isConnected)
     done.outerHTML='<a href="/control/?view=research-approvals" class="rgGo rgReview">연구진 승인 목록 열기 →</a>';
   });
  }catch(err){
   if(token&&err.status===403)fallback(err.message);
   else if(err.status===409)throw Error('이미 등록된 아이디로 새 신청은 접수되지 않았습니다. 기존 아이디로 로그인해 승인 상태를 확인하거나 다른 아이디를 입력하세요.');
   else throw err;
  }finally{submit.textContent='회원가입 신청'}
 });
}
async function enter(hash,fromMenu=false){
 if(working)return;
 const seq=++serial;
 const life=hash===lifeHash;
 const invite=hash.startsWith('#research-invite=');
 const owner=local&&/^#research-(owner|approvals|invites)$/.test(hash)?hash.slice(10):'';
 if(hash&&!life)history.replaceState(history.state,'',location.pathname+location.search);
 if(owner){login(owner);return}
 if(invite){
  render('초대 링크 확인','초대 정보를 확인하고 있습니다.');
  try{
   const token=hash.slice('#research-invite='.length);
   if(!/^[A-Za-z0-9_-]{43}$/.test(token))throw Error('초대 링크를 다시 확인하세요.');
   const meta=await post('invitation',{invitation:token});
   if(seq===serial&&dialog.open)access(true,token,meta);
  }catch(err){if(seq===serial&&dialog.open)fallback(err.message)}
  return;
 }
 const signup=hash==='#research-signup';
 // Keep the professor login link research-only. The home menus support either role.
 const staff=local||(life&&!fromMenu&&!lifeTarget)?null:Promise.resolve().then(()=>
  typeof checkStaffEntry==='function'?checkStaffEntry():request('/control/api/entry')).catch(()=>null);
 let shown=false,interacted=false;
 function showForm(){
  if(shown||seq!==serial)return;
  shown=true;
  access(signup,'',choices,signup?staff:null,life);
  const touch=()=>{interacted=true};
  // Bind to this opening only. Do not replace a form once someone is using it.
  for(const node of box.querySelectorAll('[role=tablist],[role=tabpanel],.rgLifeOwner')){
   for(const type of ['input','keydown','pointerdown','click','submit'])
    node.addEventListener(type,touch,{capture:true,once:true});
  }
 }
 // Give fast redirects a single short head start. The public forms themselves
 // never depend on a network response. Access to the lab is checked server-side.
 if(life||signup||dialog.open)showForm();
 const timer=setTimeout(showForm,85);
 try{
  const member=await request('/research/api/entry').catch(()=>null);
  if(life&&(fromMenu||lifeTarget)&&member?.signedIn&&(await staff)?.labOwner){
   if(seq!==serial||working||interacted||!dialog.open)return;
   render('특허 연구용 LIFE','두 계정이 로그인되어 있습니다. 사용할 계정을 선택하세요.',
    '<a class="rgGo rgReview" href="'+ownerLife+'">대표 관리자로 열기 →</a>'+
    '<a class="rgGo rgReview" href="'+labPath(true)+'">교수·연구원으로 열기 →</a>');
   return;
  }
  let to=member?.signedIn?labPath(life):'';
  if(!to&&!signup&&(!life||member?.signedIn===false)&&(await staff)?.labOwner)
   to=ownerScreen+(life?'?view=patent'+lifeTarget:'');
  if(seq!==serial||working||(shown&&!dialog.open))return;
  if(!to){showForm();return}
  if(interacted){
   const note=document.createElement('p'),link=document.createElement('a');
   note.className='rgWhere';note.setAttribute('role','status');
   link.href=to;link.textContent=life?'특허 연구용 LIFE 열기 →':'연구실로 이동 →';
   note.append('이미 로그인되어 있습니다. ',link);
   box.querySelector('[role=tablist]')?.after(note);
  }else if(signup){
   render('연구진 계정으로 로그인 중입니다','다른 계정을 신청하려면 현재 연구실에서 로그아웃한 뒤 회원가입을 열거나 시크릿 창에서 이 링크를 여세요.',
    '<a class="rgGo rgReview" href="/research/">연구실로 이동</a>');
  }else if(hash&&!fromMenu)location.replace(to);
  else location.assign(to);
 }finally{clearTimeout(timer)}
}
dialog.addEventListener('cancel',e=>{if(working)e.preventDefault()});
// close can be queued behind the next opening. Never clear a newer dialog.
// Each enter() invalidates older checks and each callback tests dialog.open.
dialog.addEventListener('close',()=>{
 if(dialog.open)return;
 box.replaceChildren();
 if(location.hash===lifeHash)history.replaceState(history.state,'',location.pathname+location.search);
});
close.onclick=()=>dialog.close();
document.querySelectorAll('a.goResearch,a.goPatent').forEach(a=>{
 a.setAttribute('aria-haspopup','dialog');
 a.addEventListener('click',e=>{
  if(e.metaKey||e.ctrlKey||e.shiftKey||e.altKey)return;
  e.preventDefault();
  const isLife=a.classList.contains('goPatent');
  enter(isLife?lifeHash:'',true).catch(()=>{if(isLife&&!dialog.open)location.assign(ownerLife)});
 });
});
function route(){if(location.hash.startsWith('#research-'))enter(location.hash)}
window.addEventListener('hashchange',route);
window.addEventListener('pagehide',()=>{serial++;box.replaceChildren();if(dialog.open)dialog.close()});
route();
})();
