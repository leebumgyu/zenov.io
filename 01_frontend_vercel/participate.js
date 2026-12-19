"use strict";
const root=document.documentElement;
const legacy=new URLSearchParams(location.search).get('enter')==='life';
const memberLink=legacy||['#me','#signup','#programs'].includes(location.hash);
// Share only an in-flight check. Later visits must see login and logout changes.
let checkingStaff;
function checkStaffEntry(){
 if(!checkingStaff){
  checkingStaff=fetch('/control/api/entry',{cache:'no-store',credentials:'same-origin',signal:AbortSignal.timeout(20000)})
   .then(r=>r.ok?r.json():null).catch(()=>null).finally(()=>{checkingStaff=null});
 }
 return checkingStaff;
}
if(memberLink){
 root.classList.add('loading');
 location.replace('/customer/'+(legacy?'?enter=life':'')+location.hash);
} else if(!location.hash.startsWith('#research-') && new URLSearchParams(location.search).get('view')!=='research-menu') {
 // The public homepage is usable while the signed-in staff shortcut resolves.
 let active=true;
 const interact=()=>{active=false};
 for(const event of ['pointerdown','keydown','click','hashchange','pagehide']){
  window.addEventListener(event,interact,{once:true,capture:true});
 }
 checkStaffEntry().then(async result=>{
  if(!result?.signedIn||!active)return;
  // A browser can have separate staff and researcher sessions. Keep the
  // home menus available when both are active, so the user picks the role.
  try{
   const r=await fetch('/research/api/entry',{cache:'no-store',credentials:'same-origin',signal:AbortSignal.timeout(4000)});
   if(!r.ok||(await r.json()).signedIn!==false)return;
   if(active&&!document.querySelector('dialog[open]'))location.replace('/control/');
  }catch{ /* Leave the public menu available when session status is unknown. */ }
 });
 window.addEventListener('pageshow',event=>{if(event.persisted)location.reload()});
}
const edition="7902ac666f08ddbe";
const $=id=>document.getElementById(id);
const icons={
 user:'<circle cx="12" cy="7" r="4"/><path d="M4 21v-2a6 6 0 0 1 6-6h4a6 6 0 0 1 6 6v2"/>',
 org:'<path d="M3 21h18M5 21V4h9v17M14 9h5v12M8 8h3M8 12h3M8 16h3"/>',
 book:'<path d="M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14"/>',
 lab:'<path d="M8 3h8M10 3v7L4 19q-1 2 2 2h12q3 0 2-2l-6-9V3M8 14h8"/><circle cx="12" cy="17.5" r=".5"/>',
 case:'<rect x="2" y="7" width="20" height="14" rx="2"/><path d="M8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2M2 12q10 4 20 0M12 12v4"/>',
 arrow:'<path d="M4 12h16m-6-6 6 6-6 6"/>',back:'<path d="M20 12H4m6-6-6 6 6 6"/>'
};
const icon=name=>'<svg aria-hidden="true" viewBox="0 0 24 24">'+icons[name]+'</svg>';
$('orbits').innerHTML=Array.from({length:8},(_,i)=>'<circle cx="445" cy="115" r="'+(66+i*20)+'"/>').join('');
$('terrain').innerHTML=Array.from({length:19},(_,i)=>'<path d="M-8 '+(168+i*6.8)+' C135 '+(74+i*9)+' 204 '+(253+i*4)+' 350 '+(218+i*4)+' S542 '+(131+i*6)+' 649 '+(170+i*4.2)+'"/>').join('');
const catalog={
  "education": {
    "area": "교육",
    "icon": "book",
    "site": "스포츠센터",
    "short": "30분 수업 설계",
    "title": "스포츠센터 30분 수업안",
    "intro": "처음 수업을 맡은 코치와 함께 30분 수업의 순서를 정하고, 시범 수업 한 회를 준비합니다.",
    "unit": "분",
    "schedule": [
      [
        "준비",
        8
      ],
      [
        "본 수업",
        15
      ],
      [
        "정리",
        5
      ],
      [
        "기록",
        2
      ]
    ],
    "plan": "수업 시간표",
    "who": [
      "수업을 진행할 코치",
      "교육 담당자"
    ],
    "task": [
      "준비와 마무리를 포함한 시간표를 만들고, 수업이 끝난 뒤 남길 기록 항목을 정합니다.",
      "교육 공간과 참여 가능한 코치 수를 확인하고, 시범 수업 일정과 현장 담당자를 정합니다."
    ],
    "output": [
      "30분 수업 지도안 한 장",
      "시범 수업 운영안 한 장"
    ],
    "first": [
      "기존 수업에서 시간이 가장 부족한 단계는 어디인가요?",
      "시범 수업에 쓸 공간과 가능한 시간대는 언제인가요?"
    ],
    "todo": [
      [
        "수업 지도안 예시 살펴보기",
        "수업 종료 후 확인할 항목 고르기",
        "모의 수업 일정을 담당자와 정하기"
      ],
      [
        "후보 공간과 시간대 정리하기",
        "참여 인원과 진행 담당자 확인하기",
        "시범 수업 운영안 검토하기"
      ]
    ]
  },
  "research": {
    "area": "공동연구",
    "icon": "lab",
    "site": "대학·연구기관",
    "short": "운동 기록 비교",
    "title": "운동 기록 공동연구 제안",
    "intro": "같은 활동을 두 사람이 기록했을 때 결과가 일치하는지 가상 기록 세 건으로 확인하는 예비 과제입니다.",
    "unit": "건",
    "schedule": [
      [
        "일치",
        1
      ],
      [
        "단위 다름",
        1
      ],
      [
        "기록 누락",
        1
      ]
    ],
    "plan": "가상 기록 대조 결과",
    "who": [
      "현장 기록 검토자",
      "공동연구 담당자"
    ],
    "task": [
      "예시 기록에서 10분과 600초를 같은 단위로 맞춰 보고, 비어 있는 시간은 별도로 표시합니다.",
      "기록 단위와 누락 처리 기준을 정하고, 실데이터 사용 전 검토할 연구 절차를 정리합니다."
    ],
    "output": [
      "단위와 누락 여부를 표시한 검토표",
      "기록 기준과 검증 절차를 담은 연구안"
    ],
    "first": [
      "현장에서 기록 단위가 달라지는 항목이 있나요?",
      "두 기관이 공통으로 확인할 기록 항목은 무엇인가요?"
    ],
    "todo": [
      [
        "가상 기록 세 건 열기",
        "시간 단위와 빈칸 확인하기",
        "확인한 내용을 담당자에게 남기기"
      ],
      [
        "연구 질문 한 가지 정리하기",
        "공통 기록 기준 검토하기",
        "연구윤리와 데이터 사용 범위 협의하기"
      ]
    ]
  },
  "business": {
    "area": "사업 협력",
    "icon": "case",
    "site": "호텔·리조트",
    "short": "50분 웰니스 운영",
    "title": "호텔 웰니스 50분 시범 운영안",
    "intro": "호텔 한 곳에서 투숙객을 위한 웰니스 프로그램을 한 차례 운영한다고 가정하고, 시간과 담당 업무를 나눕니다.",
    "unit": "분",
    "schedule": [
      [
        "맞이",
        5
      ],
      [
        "호흡·준비",
        15
      ],
      [
        "움직임",
        18
      ],
      [
        "마무리",
        12
      ]
    ],
    "plan": "프로그램 시간표",
    "who": [
      "현장 진행 코치",
      "시설 운영 담당자"
    ],
    "task": [
      "고객 맞이부터 마무리까지 시간표를 검토하고, 현장 진행과 안내를 맡을 사람을 구분합니다.",
      "운영할 공간과 인원, 현장 인력, 참여자 안내 방식과 시범 운영 후 평가할 항목을 정합니다."
    ],
    "output": [
      "진행자용 시간표와 준비 목록",
      "호텔 한 곳의 시범 운영 제안서"
    ],
    "first": [
      "진행자 외에 고객 안내를 맡을 사람이 필요한가요?",
      "파일럿을 진행할 공간과 목표 인원은 어느 정도인가요?"
    ],
    "todo": [
      [
        "진행 시간표 검토하기",
        "현장 동선과 안내 담당자 정하기",
        "리허설 일정 확인하기"
      ],
      [
        "공간과 최대 인원 정하기",
        "현장 인력과 비용 항목 확인하기",
        "시범 운영 일정과 평가 기준 협의하기"
      ]
    ]
  }
};
const opportunities=Object.values(catalog),programKeys=Object.keys(catalog);
let role=0,pick=0,step=0,done=new Set();
const colors=['#1b5140','#569677','#be8c35','#909b6c'];
const areas=['직원·코치','기관 파트너'];

const sidebar=[
 ['PARTICIPATION','어떤 일로<br>함께할까요?','교육·연구·사업 중 관심 분야를 고르고, 내가 맡을 일과 첫 결과물을 확인하세요.'],
 ['PROJECT BRIEF','첫 프로젝트를<br>그려보세요.','참여 방식에 따라 제안 내용이 달라집니다. 다른 역할을 골라 비교해 보세요.'],
 ['NEXT STEPS','기다리는 동안<br>준비할 한 가지','관심 분야와 제안서를 다시 확인하고, 첫 만남에 가져갈 질문을 준비하세요.'],
 ['MY WORKSPACE','오늘 시작할<br>나의 첫 업무','참여가 확정된 프로젝트에서 지금 할 일부터 확인하세요.']
];
const receipts=new Map(),key=()=>role+'-'+pick;
let receipt=null;
const titles=()=>['가입 전','제안서',role?'문의 후':'신청 후',role?'협의 후':'승인 후'];
const steps=()=>{
 receipt=receipts.get(key())||null;
 return titles().map((v,i)=>'<button type="button" data-step="'+i+'" '+(i===step?'aria-current="step"':'')+'><span>0'+(i+1)+'</span>'+v+'</button>').join('');
};
const submitLink=()=>receipt?primary('접수 결과 보기',2):'<button type="button" class="primary" id="apply">'+(role?'이 제안으로 협력 문의하기':'이 제안서로 직원·코치 가입 신청하기')+icon('arrow')+'</button>';
const previewFlag='<div class="previewFlag">미리보기 · 실제 신청 또는 승인 상태가 아닙니다.</div>';
const primary=(label,target)=>'<button class="primary" data-step="'+target+'">'+label+icon('arrow')+'</button>';
const back=(label,target)=>'<button class="back" data-step="'+target+'">'+label+'</button>';
const section=(title,copy)=>'<div class="section"><h3>'+title+'</h3><p>'+copy+'</p></div>';
const meta=(label,prev,backLabel)=>'<div class="meta"><span class="eyebrow">'+label+'</span>'+(prev===null?'':'<button data-step="'+prev+'">'+icon('back')+backLabel+'</button>')+'</div>';
const info=rows=>'<dl>'+rows.map(r=>'<dt>'+r[0]+'</dt><dd>'+r[1]+'</dd>').join('')+'</dl>';
function draw(change=true){
 document.body.dataset.step=String(step);
 const data=opportunities[pick],s=sidebar[step],tasks=data.todo[role];
 $('stage').innerHTML=steps();
 $('kicker').textContent=s[0];$('headline').innerHTML=s[1];$('intro').textContent=s[2];
 $('caption').textContent=step===0?'교육    /    공동연구    /    사업 협력':areas[role]+'   ·   '+data.area;
 let view='';
 if(step===0){
  view=meta('FIND YOUR PROJECT',null)+'<h2>내 참여 제안서 만들기</h2><p class="lead">두 가지를 선택하세요. 이름이나 연락처는 필요 없습니다.</p>'+
  '<h3 id="roleLabel">어떤 역할로 참여하고 싶으세요?</h3><div class="row" role="group" aria-labelledby="roleLabel">'+areas.map((r,i)=>'<button class="role" data-role="'+i+'" aria-pressed="'+(i===role)+'">'+icon(i?'org':'user')+r+'</button>').join('')+'</div>'+
  '<h3 id="choiceLabel">어떤 분야에 관심이 있으세요?</h3><div class="remote" role="group" aria-labelledby="choiceLabel">'+opportunities.map((a,i)=>'<button data-pick="'+i+'" aria-pressed="'+(pick===i)+'" class="option"><span class="sign">'+icon(a.icon)+'</span><span><b>'+a.area+'</b><small>'+a.site+' · '+a.short+'</small></span><i aria-hidden="true"></i></button>').join('')+'</div>'+
  primary('참여 제안서 미리보기',1)+'<p class="hint">가입 전에도 제안서 한 장을 끝까지 볼 수 있습니다.</p>';
 }else if(step===1){
  const total=data.schedule.reduce((a,v)=>a+v[1],0);
  const track=data.schedule.map(([k,v],i)=>'<span style="--val:'+v+';--bar:'+colors[i]+'"></span>').join('');
  const legend=data.schedule.map(([k,v],i)=>'<span style="--bar:'+colors[i]+'">'+k+' '+v+data.unit+'</span>').join('');
  view=meta('PROPOSAL &nbsp; / &nbsp; '+data.area,0,'선택 변경')+
  '<h2>'+data.title+'</h2><p class="lead">'+data.intro+'</p>'+
  '<div class="plan"><div class="row"><strong>'+data.plan+'</strong><b>'+total+data.unit+'</b></div><div class="timeline" aria-hidden="true">'+track+'</div><div class="key">'+legend+'</div></div>'+
  section('내 역할 · '+data.who[role],data.task[role])+section('함께 만들 결과물',data.output[role])+
  submitLink()+
  '<p class="hint">'+(receipt?'접수된 제안서입니다.':role?'문의할 때 선택한 제안서가 함께 저장됩니다.':'제안서는 신청과 함께 저장됩니다. 관리자 승인 후 로그인하세요.')+'</p>'+
  '<div class="textTools"><button class="back" data-step="2">'+(receipt?'접수 내용 보기':role?'문의 후 화면 미리보기':'신청 후 화면 미리보기')+'</button><button class="back" type="button" id="printBrief">인쇄 · PDF 저장</button></div>';
 }else if(step===2){
  const actual=Boolean(receipt);
  view=meta((actual?'RECEIVED':'PREVIEW')+' &nbsp; / &nbsp; '+(role?'기관 문의':'가입 신청'),1,'제안서 보기')+
   (actual?'':previewFlag)+
   '<h2>'+(role?(actual?'협력 문의가 접수되었습니다':'협력 문의를 검토 중입니다'):'관리자 승인 대기 중입니다')+'</h2>'+
   '<p class="lead">'+(role?(actual?'제안서와 문의 내용을 저장했습니다. 문의번호를 보관해 주세요.':'담당자와 협력 범위 및 일정을 먼저 조율합니다.'):'관리자에게 평소 사용하던 연락처로 신청번호를 알려 주세요. 비밀번호나 인증번호는 공유하지 마세요.')+'</p>'+
   info([[role?'문의번호':'신청번호',actual?receipt:'예시 · DEMO-01'],['선택한 제안',data.title],['참여 역할',data.who[role]]])+
   section('첫 만남에서 함께 나눌 질문',data.first[role])+section('미리 준비할 일',tasks[0])+
   (actual?(role?primary('접수한 제안서 보기',1):'<a class="primary" href="/control/">직원 로그인 · 승인 상태 확인'+icon('arrow')+'</a>'):submitLink())+
   back(role?'협의 후 파트너 화면 미리보기':'승인 후 업무 화면 미리보기',3);
 }else{
  view=meta('PREVIEW &nbsp; / &nbsp; '+areas[role],2,'이전 단계')+previewFlag+
   '<h2>'+data.title+'</h2><p class="lead">'+data.who[role]+'의 첫 업무 예시입니다. 완료한 일을 눌러 보세요.</p>'+
   '<div class="plan"><div class="row"><strong>첫 업무 진행</strong><b id="progress" aria-live="polite">'+done.size+' / 3</b></div><div class="timeline" aria-hidden="true">'+tasks.map((_,i)=>'<span style="--val:1;--bar:'+(i<done.size?'#236548':'#cfdcca')+'"></span>').join('')+'</div></div>'+
   '<ul class="tasks">'+tasks.map((t,i)=>'<li><button data-task="'+i+'" aria-pressed="'+done.has(i)+'">'+t+'</button></li>').join('')+'</ul>'+
   section('내가 준비할 결과물',data.output[role])+submitLink()+back('다른 참여 방법 살펴보기',0);
 }
 $('sheet').innerHTML=view;
 if(change){$('sheet').focus({preventScroll:true});window.scrollTo(0,0)}
}
const box=$('submitBox'),form=$('join'),send=$('send'),error=$('sendError');
let busy=false;
function closeBox(){if(!busy)box.close()}
function showForm(){
 if(busy||receipt)return;
 form.reset();error.textContent='';
 $('formTitle').textContent=role?'기관 협력 문의':'직원·코치 가입 신청';
 $('chosenTitle').textContent=opportunities[pick].title;
 $('staffFields').disabled=$('staffFields').hidden=!!role;
 $('partnerFields').disabled=$('partnerFields').hidden=!role;
 send.textContent=role?'협력 문의 보내기':'제안서 저장 및 가입 신청';
 box.showModal();box.scrollTop=0;
}
$('closeBox').onclick=$('cancelBox').onclick=closeBox;
box.oncancel=e=>{if(busy)e.preventDefault()};
box.onclose=()=>{form.reset();error.textContent=''};
function lock(val){
 busy=val;send.disabled=$('closeBox').disabled=$('cancelBox').disabled=val;
 $(role?'partnerFields':'staffFields').disabled=val;
}
form.onsubmit=async e=>{
 e.preventDefault();
 if(busy||receipt||!box.open)return;
 const values=Object.fromEntries(new FormData(form));
 error.textContent='';
 if(!role&&values.password!==values.again){error.textContent='비밀번호가 일치하지 않습니다.';form.elements.again.focus();return}
 const payload=role?{org:values.org.trim(),email:values.email.trim(),note:values.note.trim(),consent:values.partnerConsent==='on'}:
   {name:values.name,label:values.label.trim(),kind:values.kind,password:values.password,consent:values.staffConsent==='on'};
 payload.proposal=programKeys[pick];
 payload.edition=edition;
 const url=role?'/control/api/partnership':'/control/api/staff-apply';
 const label=send.textContent;
 lock(true);send.textContent='저장 중…';
 try{
  const res=await fetch(url,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload),cache:'no-store',signal:AbortSignal.timeout(30000)});
  const result=await res.json();
  if(res.status!==202||!(/^[A-F0-9]{8}$/.test(result.reference))){
   error.textContent=result.error||'저장되지 않았습니다. 입력하신 내용을 확인해 주세요.';return
  }
  receipts.set(key(),result.reference);form.reset();box.close();step=2;draw();
 }catch{
  error.textContent=role?'접수 결과를 확인하지 못했습니다. 인터넷 연결을 확인하세요.':'접수 결과를 확인하지 못했습니다. 직원 로그인에서 승인 상태를 확인하세요.';
 }finally{lock(false);send.textContent=label}
};
document.addEventListener('click',e=>{
 const btn=e.target.closest('button');if(!btn||box.open||busy)return;
 const d=btn.dataset;
 if(btn.id==='reset'){role=0;pick=0;step=0;done.clear();draw();return}
 if(btn.id==='apply'){showForm();return}
 if(btn.id==='printBrief'){briefJournal.print();return}
 if(d.step!=null){step=Number(d.step);draw();return}
 if(d.task!=null){const i=Number(d.task);if(done.has(i))done.delete(i);else done.add(i);draw(false);document.querySelector('[data-task="'+i+'"]').focus({preventScroll:true});return}
 if(d.role!=null||d.pick!=null){
  const id=d.role!=null?'role':'pick';
  if(d.role!=null){if(role!==Number(d.role))done.clear();role=Number(d.role)}
  else{if(pick!==Number(d.pick))done.clear();pick=Number(d.pick)}
  draw(false);document.querySelector('[data-'+id+'="'+d[id]+'"]').focus({preventScroll:true});
 }
});
draw(false);

"use strict";
// A request is a server receipt. Only the requester can attest to the result.
function outputJournal({active,snapshot,send,read,identity,clear=()=>{}}){
 let current=null;
 const ui=document.createElement('dialog');
 ui.className='zJournal';ui.setAttribute('aria-label','출력 이력 및 결과');ui.setAttribute('data-no-translate','');
 document.body.append(ui);
 const add=(el,tag,s)=>{const item=document.createElement(tag);item.textContent=s;el.append(item);return item};
 const button=(el,label,fn)=>{const x=add(el,'button',label);x.type='button';x.onclick=fn;return x};
 const display=title=>{
  ui.replaceChildren();add(ui,'h2',title);
  if(!ui.open)ui.showModal();
  ui.scrollTop=0;
 };
 const close=()=>ui.close();
 ui.addEventListener('close',()=>{if(!ui.open)ui.replaceChildren()});
 const warn=msg=>{display('출력 이력 안내');add(ui,'p',msg);button(ui,'닫기',close)};
 const id=()=>crypto.randomUUID();
 function options(el,job,ticket,done){
  const actions=add(el,'div','');actions.className='zChoices';
  const error=add(el,'p','');error.setAttribute('role','alert');
  for(const result of ['PDF 저장','인쇄','취소']){
   button(actions,result,async()=>{
    const buttons=actions.querySelectorAll('button');
    buttons.forEach(x=>x.disabled=true);
    try{await send({action:'printResult',key:id(),job,ticket,result});done(result)}
    catch(err){error.textContent='결과를 저장하지 못했습니다. '+err.message;buttons.forEach(x=>x.disabled=false)}
   })
  }
 }
 async function history(before=0,append=false){
  if(!append){
   display(identity()===1?'전체 출력 이력':'내 출력 이력');
   button(ui,'닫기',close);
   add(ui,'p','한국 시간 · 결과는 출력자가 직접 확인합니다. 해시는 출력 대상 내용의 SHA-256 값입니다.');
  }
  const marker=add(ui,'p','불러오는 중…');
  try{
   const data=await read(before);
   if(!marker.isConnected)return;
   marker.remove();
   if(!data.items.length&&!append)add(ui,'p','저장된 출력 요청이 없습니다.');
   for(const x of data.items){
    const block=add(ui,'div','');block.className='zRecord';
    add(block,'strong','#'+x.id+'　'+x.title+' · '+x.targets.length+'건');
    add(block,'p',x.actor+' · '+x.at.slice(0,19).replace('T',' ')+' · '+x.result+(x.confirmed?' ('+x.confirmed.slice(0,19).replace('T',' ')+')':''));
    add(block,'p',[x.pid,x.filters].filter(Boolean).join(' / ')||'공통 문서');
    const detail=add(block,'details','');add(detail,'summary','대상 번호와 내용 해시');
    add(detail,'p',x.targets.join(', ')||'대상 없음');add(detail,'code',x.sha256);
    if(x.uid===identity()&&!x.confirmed)options(block,x.id,undefined,()=>history());
   }
   if(data.more){const next=button(ui,'이전 기록 더 보기',()=>{next.remove();history(data.items.at(-1).id,true)})}
  }catch(err){marker.textContent='조회 실패 · '+err.message}
 }
 function start(mode){
  const {content,...meta}=snapshot(mode);
  const ticket=meta.scope==='brief'?id():undefined;
  const bytes=new TextEncoder().encode(JSON.stringify([meta,content]));
  const pending=crypto.subtle.digest('SHA-256',bytes).then(digest=>{
   const sha256=Array.from(new Uint8Array(digest),n=>n.toString(16).padStart(2,'0')).join('');
   return send({...meta,action:'printStart',key:id(),ticket,sha256});
  }).catch(error=>({error}));
  current={pending,ticket,title:meta.title,actor:identity()};
  return current;
 }
 async function finish(){
  const job=current;if(!job)return;
  current=null;clear();
  const r=await job.pending;
  if(job.actor!==identity())return;
  if(r.error)return warn('출력 요청을 기록하지 못했습니다. '+r.error.message);
  display('출력 결과를 선택해 주세요');
  add(ui,'p','#'+r.job+' · '+job.title);
  add(ui,'p','요청은 저장되었습니다. 출력 창에서 선택한 결과를 한 번만 확인해 주세요.');
  options(ui,r.job,job.ticket,close);
  button(ui,'확인하지 않고 닫기',close);
 }
 async function print(mode='tab'){
  if(current||ui.open||!active())return;
  document.body.setAttribute('aria-busy','true');
  try{
   const job=start(mode),r=await job.pending;
   if(job!==current)return;
   if(r.error)throw r.error;
   window.print();
  }catch(err){current=null;clear();warn('출력 준비 실패 · '+err.message)}
  finally{document.body.removeAttribute('aria-busy')}
 }
 function keys(e){
  if((e.metaKey||e.ctrlKey)&&!e.altKey&&e.key.toLowerCase()==='p'&&active()){
   e.preventDefault();if(!e.repeat)print()
  }
 }
 window.addEventListener('keydown',keys,true);
 window.addEventListener('beforeprint',()=>{
  if(!current&&active()&&!ui.open){
   try{start('tab')}catch(err){clear();warn('출력 준비 실패 · '+err.message)}
  }
 });
 window.addEventListener('afterprint',finish);
 return {history,print,keys,reset(){current=null;clear();close()}};
}


const briefJournal=outputJournal({
 active:()=>step===1&&!document.querySelector('dialog[open]'),identity:()=>0,
 snapshot(){
  const copy=$('sheet').cloneNode(true);
  copy.querySelectorAll('button,.textTools,.hint,.previewFlag').forEach(x=>x.remove());
  return {scope:'brief',role,pick,title:opportunities[pick].title,content:copy.textContent};
 },
 async send(d){
  const r=await fetch('/research/api/print-brief',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(d),cache:'no-store'});
  const j=await r.json();if(!r.ok)throw Error(j.error||'잠시 후 다시 시도하세요.');return j
 }
});
