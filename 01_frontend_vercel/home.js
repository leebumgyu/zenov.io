import { chapters } from './chapters.js';
const $ = id => document.getElementById(id);
const q = sel => document.querySelector(sel);
let lang = 'ko', user = null, register = false, destination='#me', noticeTimer;
try { if (localStorage.getItem('zenov.lang') === 'en') lang='en' } catch {}
const t = (ko,en) => lang==='en'?en:ko;
const text = (id,v) => $(id).textContent=v;
const day = d => [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');
const num = s => s>0&&s<6?'<0.1':Math.round(s/6)/10;
const date = timestamp => new Date(timestamp*1000).toLocaleDateString(lang==='ko'?'ko-KR':'en-US');
const fallback = {goal:'balanced',mode:'mind',minutes:15};
const node = (type,value) => {const el=document.createElement(type); el.textContent=value;return el};
function warn(message){
  text('notice',message); $('notice').hidden=false;
  clearTimeout(noticeTimer); noticeTimer=setTimeout(()=>$('notice').hidden=true,6000);
}
async function request(path,body){
  let r;
  try {
    r=await fetch('/member'+path,body?{method:'POST',headers:{'Content-Type':'application/json','X-CSRF-Token':user?.csrf||''},body:JSON.stringify(body)}:{cache:'no-store'});
  } catch { throw Error(t('인터넷 연결을 확인해 주세요.','Check your connection.')) }
  const j=await r.json();
  if(!r.ok) throw Error(t(j.error,({401:'Check your ID, password and account status.',403:'Session changed. Please reload.',409:path==='/register'?'ID already taken or already signed in.':'Changes detected. Reload and try again.',429:'Too many attempts. Try again later.'})[r.status]||'Please check your entries.'));
  return j;
}
function language(){
  document.documentElement.lang=lang;
  document.title=t('ZENOV LIFE · 매일의 웰니스','ZENOV LIFE · Daily wellness');
  document.querySelectorAll('[data-en]').forEach(el=>{
    if(!el.dataset.ko)el.dataset.ko=el.textContent;
    el.textContent=t(el.dataset.ko,el.dataset.en);
  });
  q('#language span').textContent=t('EN','한국어');
  $('language').ariaLabel=t('English','한국어');
  $('toggle').ariaLabel=t('메뉴','Menu');
  document.querySelectorAll('.close').forEach(b=>b.ariaLabel=t('닫기','Close'));
  $('signup').hidden=!!user;
  text('loginLabel',user?user.nickname:t('로그인','Sign in'));
  text('message',t('가벼운 움직임부터 명상과 식사까지, 나에게 맞는 하루를 시작하세요.','Build a daily rhythm with movement, meditation, music and food.'));
  musicLabel();
  $('list').replaceChildren();
  for(const id of [...new Set([user?.recommendation||'ch01','ch04','dna06','dna01','ch05'])].slice(0,3)){
    const link=document.createElement('a');
    link.href='/life/#chapter='+id;
    link.append(node('small',id.toUpperCase()),node('span',chapters[id][lang]),q('.tiles a svg').cloneNode(true));
    $('list').append(link);
  }
  if(user&&!$('account').hidden) renderProfile();
}
function renderProfile(){
  const r=user.records, p=r.profile||fallback;
  text('alias',user.nickname);
  const focus={balanced:t('일상 실천','Daily habits'),mind:t('마음 안정','Calm'),move:t('신체활동','Movement'),sleep:t('수면 습관','Sleep habits')}[p.goal];
  text('identity','@'+user.name+'   ·   '+t('가입일 ','Joined ')+date(user.created)+'   ·   '+focus);
  const items=[...(r.logs||[]),...(r.endurance||[]).map(x=>({...x,type:'endurance',seconds:x.minutes*60}))];
  const days=Array.from({length:7},(_,i)=>{
    const d=new Date();d.setDate(d.getDate()-6+i);
    return {name:d.toLocaleDateString(lang==='ko'?'ko-KR':'en-US',{weekday:'short'}),total:items.filter(x=>x.day===day(d)).reduce((v,x)=>v+x.seconds,0)};
  });
  const seconds=days[6].total, percent=Math.min(100,Math.floor(100*seconds/(60*p.minutes)));
  text('goalTitle',t('오늘의 목표 '+p.minutes+'분',p.minutes+' minutes today'));
  text('target',t('오늘 '+num(seconds)+'분 실천',num(seconds)+' min practiced')+'   ·   '+percent+'%');
  $('fill').style.width=percent+'%';
  $('go').href='/life/#'+(p.mode==='mind'?'meditate':'move');
  q('#go span').textContent=p.mode==='mind'?t('명상 시작하기','Start meditation'):t('운동 시작하기','Start moving');
  const count=days.filter(d=>d.total>0).length;
  text('activity',t(count+'일 실천',count+(count===1?' active day':' active days')));
  $('bars').replaceChildren();
  const max=Math.max(...days.map(x=>x.total),p.minutes*60);
  for(const d of days){
    const col=node('div',''),track=node('i',''),bar=node('b','');
    bar.style.height=d.total?Math.max(4,100*d.total/max)+'%':'0';
    track.append(bar);col.append(node('span',num(d.total)),track,node('span',d.name));$('bars').append(col);
  }
  const n=new Set((r.reads||[]).filter(id=>Object.hasOwn(chapters,id))).size;
  text('readCount',n+' / 14');
  let meals=0;
  if(r.foodReset?.start){
    let d=new Date(r.foodReset.start+'T12:00:00');
    for(let i=0;i<21;i++){
      if(r.foodLog?.[day(d)]?.meals?.length)meals++;
      d.setDate(d.getDate()+1);
    }
  }
  text('mealCount',meals+' / 21');
  text('rec',chapters[user.recommendation][lang]);
  $('recommended').href='/life/#chapter='+user.recommendation;
  $('recent').replaceChildren();
  for(const x of items.reverse().sort((a,b)=>b.day.localeCompare(a.day)).slice(0,5)){
    const title=chapters[x.chapterId]?.[lang]||({med:t('명상','Meditation'),move:t('운동','Movement'),endurance:t('지구력 운동','Endurance')})[x.type]||t('실천','Practice');
    const row=node('div','');
    row.append(node('span',x.day),node('strong',title),node('b',num(x.seconds)+t('분',' min')));
    $('recent').append(row);
  }
  if(!items.length)$('recent').append(node('p',t('아직 실천 기록이 없습니다. 루틴에서 타이머를 시작하고 마치면 여기에 기록됩니다.','Start and finish a timed practice to see your first entry.')));
}
function authMode(signup){
  register=signup;
  $('terms').hidden=!signup;
  for(const el of $('terms').querySelectorAll('input')){el.required=signup;el.checked=false}
  const f=$('authForm').elements;
  $('signupName').hidden=$('confirm').hidden=!signup;
  f.nickname.required=f.again.required=signup;
  f.password.autocomplete=signup?'new-password':'current-password';
  f.password.minLength=signup?12:10;f.password.placeholder=signup?t('12자 이상','At least 12 characters'):t('비밀번호','Password');
  f.name.placeholder=t('영문·숫자·._- 3~40자','Letters, digits, dot, _ or - (3–40)');
  f.nickname.placeholder=t('별명','Nickname');
  f.password.value=f.again.value='';
  text('authTitle',signup?t('회원가입','Create account'):t('고객 로그인','Member sign in'));
  text('submit',signup?t('가입하고 시작하기','Join and start'):t('로그인','Sign in'));
  text('switch',signup?t('이미 계정이 있어요 · 로그인','Already a member? Sign in'):t('처음이신가요? 회원가입','New here? Create an account'));
  q('#authForm [role=alert]').textContent='';
}
function auth(dest){
  destination=dest;authMode(false);
  if(!$('auth').open)$('auth').showModal();
}
async function refresh(){
  user=(await request('')).user;
  const mine=location.hash==='#me'&&!!user;
  $('account').hidden=!mine;$('landing').hidden=mine;
  language();
  if(mine){$('sound').pause();}
  if(!user&&location.hash==='#me')auth('#me');if(!user&&location.hash==='#signup'){auth('#me');authMode(true)}
  if(!location.hash)window.scrollTo(0,0);
  if(location.hash==='#programs')$('programs').scrollIntoView();
}
function menu(open){
  $('nav').classList.toggle('open',open);
  $('toggle').setAttribute('aria-expanded',String(open));
  q('#toggle use').setAttribute('href',open?'#cross':'#menu');
}
$('toggle').onclick=()=>menu(!$('nav').classList.contains('open'));
document.addEventListener('keydown',e=>{if(e.key==='Escape')menu(false)});
document.addEventListener('click',e=>{
  if(!e.target.closest('#toggle'))menu(false);
  const a=e.target.closest('a');
  if(!a)return;
  const dest=a.getAttribute('href');
  if(!user&&(dest==='#me'||dest?.startsWith('/life/'))){
    e.preventDefault();$('movie').close();auth(dest);
  }
});
$('language').onclick=()=>{
  lang=lang==='ko'?'en':'ko';
  try{localStorage.setItem('zenov.lang',lang)}catch{}
  language();
};
function musicLabel(){
  const playing=!$('sound').paused;
  q('#listen span').textContent=playing?t('음악 끄기','Pause music'):t('음악 듣기','Play music');
  $('listen').setAttribute('aria-pressed',String(playing));
}
$('listen').onclick=()=>{const a=$('sound');if(a.paused)a.play().catch(()=>warn(t('재생할 수 없습니다.','Cannot play audio.')));else a.pause()};
$('sound').onpause=$('sound').onplay=musicLabel;
$('watch').onclick=()=>{
  $('sound').pause();
  const id=user?.recommendation||'ch01',ch=chapters[id],v=q('#movie video');
  text('movieTitle',ch[lang]);v.poster='/life/'+ch.poster;v.src='/life/'+ch.video;
  v.replaceChildren();
  if(lang==='en'){
    const tr=document.createElement('track');
    tr.kind='subtitles';tr.label='English';tr.srclang='en';tr.default=true;
    tr.src='/life/subtitles/'+id+'.en.vtt';v.append(tr);
  }
  $('detail').href='/life/#chapter='+id;$('movie').showModal();
  v.play().catch(()=>{});
};
$('movie').onclose=()=>q('#movie video').pause();
$('privacy').onclick=()=>$('info').showModal();
$('openPhilosophy').onclick=()=>{
  const dialog=$('philosophy');
  dialog.showModal();
  dialog.scrollTop=0;
};
document.querySelectorAll('dialog').forEach(d=>{
  d.querySelector('.close').onclick=()=>d.close();
});
$('signup').onclick=()=>{auth('#me');authMode(true)};
$('moreInfo').onclick=()=>$('info').showModal();
$('leave').onclick=()=>{$('deleteForm').reset();q('#deleteForm [role=alert]').textContent='';$('deletion').showModal()};
$('deletion').onclose=()=>$('deleteForm').reset();
$('deleteForm').onsubmit=async e=>{
 e.preventDefault();
 const form=e.target;
 try{await request('/delete',{password:form.elements.password.value});location.replace('/customer/')}
 catch(err){form.querySelector('[role=alert]').textContent=err.message}
};
$('switch').onclick=()=>authMode(!register);
$('auth').onclose=()=>{
  $('authForm').reset();
  if(!user&&!$('submit').disabled&&['#me','#signup'].includes(location.hash))history.replaceState({},'','/customer/');
};
$('authForm').onsubmit=async e=>{
  e.preventDefault();const f=e.target,x=Object.fromEntries(new FormData(f));
  const msg=f.querySelector('[role=alert]');msg.textContent='';
  if(register&&x.password!==x.again){msg.textContent=t('비밀번호가 일치하지 않습니다.','Passwords do not match.');return}
  $('switch').disabled=$('submit').disabled=true;
  try{
    await request(register?'/register':'/login',{name:x.name,password:x.password,...(register?{nickname:x.nickname,consent:x.consent==='on'&&x.activity==='on'}:{})});
    f.reset();
    if(destination==='#me'){history.replaceState({},'','/customer/#me');await refresh();$('auth').close()}else location.replace(destination);
  }catch(err){msg.textContent=err.message}
  finally{$('switch').disabled=$('submit').disabled=false}
};
$('edit').onclick=()=>{
  const f=$('editForm');
  f.querySelector('[role=alert]').textContent='';
  for(const [key,value] of Object.entries({nickname:user.nickname,...(user.records.profile||fallback)}))f.elements[key].value=value;
  $('profile').showModal();
};
$('editForm').onsubmit=async e=>{
  e.preventDefault();const f=e.target,x=Object.fromEntries(new FormData(f));const button=f.querySelector('button');button.disabled=true;
  try{
    await request('/profile',{revision:user.revision,nickname:x.nickname,profile:{mode:x.mode,goal:x.goal,minutes:Number(x.minutes)}});
    $('profile').close();await refresh();
  }catch(err){f.querySelector('[role=alert]').textContent=err.message}
  finally{button.disabled=false}
};
$('logout').onclick=async()=>{
  try{await request('/logout',{});location.replace('/customer/')}catch(e){warn(e.message)}
};
window.addEventListener('hashchange',()=>{if(location.hash==='#me')window.scrollTo(0,0);refresh().catch(e=>warn(e.message))});
window.addEventListener('pageshow',e=>{if(e.persisted)location.reload()});
window.addEventListener('pagehide',()=>{document.body.hidden=true;$('sound').pause()});
async function check(reenter=false){
  try{
    const j=await request('/check');
    if((user?.csrf||null)!==j.csrf){document.body.hidden=true;location.reload()}
    else if(reenter&&user&&location.hash==='#me'&&!$('profile').open)await refresh();
  }catch{if(user)location.reload()}
}
document.addEventListener('visibilitychange',()=>{if(!document.hidden)check(true)});
setInterval(()=>{if(user)check()},12000);
async function init(){
  if(new URLSearchParams(location.search).get('enter')==='life'){
    const hash=location.hash;
    if(hash==='#me'){history.replaceState({},'','/customer/#me');await refresh();return}
    history.replaceState({},'','/customer/');
    await refresh();
    if(!user)auth('/life/'+hash);else location.replace('/life/'+hash);
  }else await refresh();
}
init().catch(e=>warn(e.message));
