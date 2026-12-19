import {createProfileApi,ADMIN_ORIGIN,PUBLIC_ORIGIN,emailRedirectOrigin} from './profile-api.mjs';
import {readEmailCallback,hasSignupConsent,matchingPassword,guestDestination,lobbyTarget} from './auth-input.mjs';
let render,sections,centerPanel,hundredths;
const $=id=>document.getElementById(id), staff=document.body.dataset.staff==='true';
sections=[staff?'Overview':'Home'];
const initialReset=!staff&&!location.search&&location.hash==='#reset-password';
const initialLobbyTarget=lobbyTarget(location.hash,location.search,staff);
let requestedWallet=false,requestedGame=null;
const callback=readEmailCallback(location.search,(initialLobbyTarget||initialReset)?'':location.hash,staff&&location.origin!==ADMIN_ORIGIN);
let lobbyPresentation;
let guestCatalog=[],requestedSection=null,requestedArcade=null,arcadeLaunch=null,guestAuthMode=null;
if(location.search||location.hash)history.replaceState(null,'','/');
const status=$('status'),login=$('login'),profile=$('profile');
let api,busy=false,tab=sections[0],data=null,factor=null,confirmEmail,recovery=false,epoch=0,securityOnly=false;
// This UI state only permits a fresh server authorization check, never access by itself.
let staffVerified=false;
let center=null,live=false,signalTimer;
let duel=null,watchKey=null,polling=false,challengeEpoch=0;
let style=0,cup=null;
let level='easy',pick,practice,playerLocale='en';
let requestedPace=0;
let retry=null,selected=null,page=0,activity=null,reminder;
let lastStoreRead=0,foreground=0,refreshing=null;
function reviewPage(before){
  if(!staff||!['super','finance'].includes(data?.role))return;
  run(async()=>{
    const report=await api.hub('read',before?{before}:{},undefined,'review');
    data={...data,report};tab='Settlements';draw();
  })
}
function monitorPlayer(code,cursors=[null]){
 if(!staff||!['moderator','super'].includes(data.role))return;
 run(async()=>{
   const before=cursors.at(-1),payload=before?{code,before}:{code};
   const view=await api.hub('games',payload,undefined,'oversight');
   const root=$('content'), {gameHistory}=await import('./panel.mjs');
   root.innerHTML=gameHistory(view,cursors.length>1);
   root.querySelector('[data-users]').onclick=()=>draw();
   root.querySelector('[data-monitor-refresh]').onclick=()=>monitorPlayer(code);
   const older=root.querySelector('[data-older]'),newer=root.querySelector('[data-newer]');
   if(older)older.onclick=()=>monitorPlayer(code,[...cursors,view.rounds[24].id]);
   if(newer)newer.onclick=()=>monitorPlayer(code,cursors.slice(0,-1));
   root.scrollIntoView({block:'start'});
 });
}
function inquiryPage(page=null,prior=[],change=null){
 if(staff&&!['super','finance'].includes(data?.role))return;
 run(async()=>{
  const {showInquiries}=await import('./utr.mjs');
  let notice='';
  if(change){
   try{
    const r=await api.hub(change.act,change.p,undefined,'utr');
    notice=change.act==='submit'?'Report on file · UTR ending '+r.ending+'. Check the status below.':'Review recorded. No coins issued.';
   }catch(e){
    if(e.status===401||e.status===403)throw e;
    const msg=e.status===409?'Reference unavailable or already reviewed. Refresh reports or contact support.':
      e.status===422?'The number does not match this report.':
      e.status===429?'Report limit reached. Try again later.':'Submission not confirmed. Refresh reports before retrying.';
    const note=$('utr-note');if(note){note.textContent=msg;note.scrollIntoView({block:'nearest'})}
    message(msg,true);return;
   }
  }
  const snapshot=await api.hub('read',page?{before:page}:{},undefined,'utr').catch(e=>{
   if(notice&&e.status!==401&&e.status!==403)throw Error(notice+' Refresh reports to reload.');
   throw e;
  });
  showInquiries($('content'),snapshot,staff,inquiryPage,()=>paymentPage(),page,prior,notice);
  (notice?$('utr-note'):$('utr-back')).scrollIntoView({block:'nearest'});
 });
}
function syncWallet(direct=false){
 return (direct||data?.direct_history?.length)&&data?.store_enabled===true&&data.player?.code
  ?api.hub('sync',{player:data.player.code},undefined,'store')
  :api.hub('read',{},undefined,'store');
}
function checkoutPage(selected,act='read',payload={},key,previous=null){
 if(staff)return;
 run(async()=>{
  const {showUpi}=await import('./upi.mjs');
  let result;
  try{result=await api.hub(act,payload,key,'upi')}
  catch(e){
   if(e.status===409)throw Error('Check your existing order and reference. Do not pay again.');
   throw e;
  }
  if(previous&&act==='read'&&previous!==result.order?.id){
   const history=await api.hub('read',{},undefined,'payments');
   const settled=history.rows.find(r=>r.id===previous);
   if(settled)result={enabled:false,order:{...settled,received:true}};
   else throw Error('Check payment history for the latest order status.');
  }
  if(result.order&&(result.order.audit||['approved','refunded','reversed','rejected'].includes(result.order.state))){
   data=await syncWallet(result.order.direct===true);lastStoreRead=Date.now();page=0;
  }
  showUpi($('content'),result,selected,(a,p,k)=>checkoutPage(selected,a,p,k,result.order?.id),()=>paymentPage(),playerLocale);
 });
}
function paymentPage(query={},stack=[],change=null,history=false){
 if(staff&&!['super','finance'].includes(data?.role))return;
 run(async()=>{
   const {showPayments,validateHistory,checkoutView,checkoutState}=await import('./payments.mjs');
   if(change&&['refund_request','refund_review'].includes(change[0])){
     const [type,payload,key]=change,action=type==='refund_request'?'request':'review';
     if((action==='review')!==staff)throw Error('Incorrect refund account scope.');
     try{await api.hub(action,payload,key,'refund');}
     catch(e){if(e.status===409)throw Error('This purchase or request has changed. Refresh payment history.');throw e;}
     message(action==='request'?'Refund request recorded. No money has been sent.':'Review recorded. No money has been sent.');
   }else if(change){
     if(!staff)throw Error('Staff access required.');
     if(['confirm','reject','revoke'].includes(change[0])){
      try{await api.hub(...change,'audit')}
      catch(e){
       if(e.status===422)throw Error('The statement UTR does not match this order.');
       if(e.status===409)throw Error('Already reviewed. Refresh the order list.');
       throw e;
      }
     }else{
      if(data.role!=='super')throw Error('Administrator required.');
      await api.hub(...change,'oversight');
     }
   }
   const snapshot=await api.hub('read',query,undefined,'payments');
   if(!validateHistory(snapshot,staff,query))throw new Error('Payment history unavailable. Please retry.');
   let availability;
   if(checkoutView(snapshot,query,history)){
     try{availability=checkoutState(await api.hub('read',{},undefined,'upi'))}
     catch(e){
       if(e.status===401||!api.isSignedIn())throw e;
       // Keep the independently validated history usable if checkout cannot be read.
       availability={status:'unknown'};
     }
   }
   puzzleView=null;tab='Payments';navigation();$('settings').hidden=roomPanel.hidden=true;updateNetwork(live);
   const root=$('content');
   showPayments(root,snapshot,query,(next,direction)=>{
     const pages=direction==='next'?[...stack,query]:direction==='back'?stack.slice(0,-1):direction==='refresh'?stack:[];
     paymentPage(next,pages,null,history);
   },stack.at(-1),staff&&data.role==='super'?(...args)=>paymentPage(query,stack,args):null,staff?(...args)=>paymentPage(query,stack,args):null,
   (action,payload,key)=>paymentPage(query,stack,[action==='request'?'refund_request':'refund_review',payload,key],true),
   {checkout:availability,locale:playerLocale,history});
   const checkout=root.querySelector('#upi-review');
   const resume=root.querySelector('#upi-resume');
   if(!staff)(checkout||resume||root.querySelector('#upi-recheck')||root.querySelector('[data-kind]'))?.closest('.panel')?.scrollIntoView({block:'start'});
   if(checkout&&!staff)checkout.onclick=()=>checkoutPage(Number($('coin-count').value));
   if(resume&&!staff&&availability?.status==='pending')
     resume.onclick=()=>checkoutPage(availability.coins,'read',{},undefined,availability.id);
   root.querySelector('#report-utr').onclick=()=>inquiryPage();
   const back=root.querySelector('[data-return]');
   back.onclick=()=>go(back.dataset.return);
 });
}
let puzzleView;
window.addEventListener('beforeunload',e=>{
  if(puzzleView?.dirty()){e.preventDefault();e.returnValue=true}
});
function go(name){
  if(puzzleView&&!puzzleView.guard())return;
  if(staff&&name==='Staff'){
    if(data.role!=='super')return;
    run(async()=>{data.directory=await api.hub('read',{},undefined,'directory');tab=name;draw()});return;
  }
  if(name==='Payments'){paymentPage();return}
  if(name===(staff?'Review':'Puzzles')){
    if(staff&&!['super','moderator'].includes(data?.role))return;
    run(async()=>{
      const {openClub}=await import('./puzzles.mjs');
      const initial=await api.hub(staff?'review':'read',{},undefined,'club');
      tab=name;navigation();$('settings').hidden=roomPanel.hidden=true;updateNetwork(live);
      puzzleView=openClub($('content'),initial,(action,payload,key,apply)=>run(async()=>{
        try{apply(await api.hub(action,payload,key,'club'))}
        catch(e){if(e.status===409)apply(null);else throw e}
      }),message);
    });
    return;
  }
  if(!staff&&name==='Wallet'){
    tab=name;draw();
    if(Number.isSafeInteger(data?.player?.coins)&&Date.now()-lastStoreRead>=30000&&!busy){
      lastStoreRead=Date.now();run(async()=>{data=await syncWallet();page=0;draw();});
    }
    return;
  }
  if(staff&&name==='Settlements'){reviewPage();return}
  if(staff&&name==='Rooms'){
    run(async()=>{data=await api.hub('read',{monitor:true},undefined,'staff');tab=name;draw();});return;
  }
  if(name==='Daily Cup'){
    run(async()=>{cup=await api.hub('read',{},undefined,'cup');tab=name;draw();});return;
  }
  if(name==='Games'){style=0;selected=null;pick=undefined;}
  if(!staff&&name==='Compound'&&Date.parse(data.reset)<=api.serverTime()){
    run(async()=>{data=await api.hub('read');tab=name;draw();});return;
  }
  challengeEpoch++;
  if(name==='Control'||name==='Inbox'){
    run(async()=>{center=await api.hub('read',{},undefined,'center');tab=name;draw();});return;
  }
  if(name==='Challenges'){
    run(async()=>{duel=await api.hub('read',{},undefined,'challenge');watchKey=null;tab=name;draw();});return;
  }
  if(name==='Activity'||name==='Settings'){
    run(async()=>{activity=await api.activity();tab=name;draw();});
  }else{tab=name;draw();}
}
function message(text,error=false){status.textContent=text;status.dataset.error=String(error);}
function showGuestLobby(clear=false){
  if(staff||api?.isSignedIn())return;
  if(clear){
    requestedPace=0;requestedWallet=false;requestedGame=requestedSection=requestedArcade=null;guestAuthMode=null;
    for(const id of ['login','signup','reset','confirm','change'])$(id)?.reset();
    document.querySelectorAll('[data-password-toggle]').forEach(b=>{const field=$(b.dataset.passwordToggle);if(field)field.type='password';b.textContent='Show';b.setAttribute('aria-pressed','false');});
  }
  document.body.classList.remove('light');
  document.body.classList.add('neo-lobby-active');
  $('intro').hidden=$('guest-lobby').hidden=$('guest-actions').hidden=false;
  $('access').hidden=true;
  if(clear){message('');$('guest-title').focus();window.scrollTo({top:0});}
}
function openGuestAuth(name='login',destination,seconds=0){
  if(staff||api?.isSignedIn())return;
  if(destination){
    const target=guestDestination(destination,guestCatalog);
    if(!target)return;
    requestedWallet=target.section==='Wallet';
    requestedGame=target.game??null;
    requestedPace=seconds;
    requestedSection=target.section;
    requestedArcade=target.arcade??null;
  }
  guestAuthMode=name;
  document.body.classList.remove('light','neo-lobby-active');
  $('intro').hidden=$('guest-lobby').hidden=true;
  $('guest-actions').hidden=false;$('access').hidden=false;
  const game=guestCatalog.find(g=>g.id===(requestedGame||requestedArcade));
  const label=game?game.name+(requestedPace?' · '+lobbyPresentation.paceName(requestedPace):''):(requestedWallet?'Wallet':requestedSection);
  const note=$('auth-destination');note.hidden=!label;
  note.textContent=label?'Sign in to continue to '+label+'.':'';
  if(api)mode(name);
  $('screen-title').focus();
}
// The account hub and guest lobby use the same catalog, art and local search.
// Keep the two grids independent. Drop old observers on filter changes and
// member redraws so off-screen artwork never keeps detached cards alive.
const artObservers=new WeakMap();
let memberObserver;
function lazyArt(grid,member){
 artObservers.get(grid)?.disconnect();
 if(member)memberObserver?.disconnect();
 if(!('IntersectionObserver' in window))return null;
 const watcher=new IntersectionObserver(entries=>{
   for(const {isIntersecting,target} of entries)if(isIntersecting&&target.isConnected&&grid.contains(target)){
     watcher.unobserve(target);target.src=target.dataset.src;
   }
 },{rootMargin:'160px 0px'});
 artObservers.set(grid,watcher);
 if(member)memberObserver=watcher;
 return watcher;
}
const memberLibraryState={category:'All',query:''};
function gameLibrary({filter,grid,count,search,arcadeOnly=false,state={category:'All',query:''},member=false}){
  const items=guestCatalog.filter(g=>!arcadeOnly||g.number>7);
  const categories=lobbyPresentation.filterOptions(items);
  if(!categories.includes(state.category))state.category='All';
  const buttons=categories.map(category=>{
    const b=document.createElement('button');b.type='button';b.className='secondary';b.textContent=category;b.dataset.category=category;
    b.onclick=()=>{state.category=category;paint();};return b;
  });
  let previous;
  function paint(){
    const key=JSON.stringify([state.category,state.query]);
    if(previous===key)return;
    previous=key;
    const visible=[...lobbyPresentation.searchPremieres(state.query,state.category),...lobbyPresentation.lobbyQuery(guestCatalog,state.category,state.query,arcadeOnly)];
    for(const b of buttons)b.setAttribute('aria-pressed',String(b.textContent===state.category));
    count.textContent=visible.length+' games';
    const watcher=lazyArt(grid,member);
    grid.replaceChildren(...visible.map(g=>{
      const local=member||g.number>7;
      const card=document.createElement(local?'a':'button'),image=document.createElement('img'),name=document.createElement('strong'),detail=document.createElement('small');
      card.className='guest-card';card.setAttribute('aria-label',g.name+' · '+(local?'Play free':'Sign in to play'));
      if(local){card.href='/arcade/#game='+g.id;if(member){card.target='_blank';card.rel='noopener';}}
      else {card.type='button';card.dataset.guestTarget='game:'+g.id;card.onclick=()=>openGuestAuth('login',card.dataset.guestTarget);}
      image.dataset.src=lobbyPresentation.catalogArtPath(g);image.alt='';image.loading='lazy';image.decoding='async';image.width=640;image.height=400;
      image.addEventListener('error',()=>{image.src='/art/emblem.webp';image.classList.add('art-fallback');},{once:true});
      const cover=document.createElement('span'),number=document.createElement('span'),meta=document.createElement('span'),copy=document.createElement('span'),play=document.createElement('span'),category=document.createElement('span');
      cover.className='neo-cover';number.className='neo-number';number.textContent=g.premiere?'NEW':String(g.number).padStart(2,'0');number.setAttribute('aria-hidden','true');
      category.className='neo-category';category.textContent=lobbyPresentation.lobbyCategory(g);
      meta.className='neo-card-meta';copy.className='neo-card-copy';
      play.className='neo-play';play.textContent='▶';play.setAttribute('aria-hidden','true');
      name.textContent=g.name;detail.textContent=local?'Play free':'Sign in to play';
      cover.append(image,number,category);copy.append(name,detail);meta.append(copy,play);card.append(cover,meta);
      return card;
    }));
    for(const img of grid.querySelectorAll('img[data-src]')){
      if(watcher)watcher.observe(img);else img.src=img.dataset.src;
    }
    if(!visible.length){const empty=document.createElement('p');empty.className='library-empty';empty.textContent='No matching games. Try another search or category.';grid.append(empty);}
  }
  filter.replaceChildren(...buttons);
  search.value=state.query;
  search.oninput=()=>{state.query=search.value;paint();};
  paint();
  return ()=>{state.category='All';state.query='';search.value='';paint();};
}
function mountMemberLibrary(el){
  if(!guestCatalog.length)return;
  const section=document.createElement('section'),heading=document.createElement('div'),title=document.createElement('h2'),count=document.createElement('span'),label=document.createElement('label'),search=document.createElement('input'),filters=document.createElement('div'),grid=document.createElement('div');
  section.className='member-library';section.setAttribute('aria-labelledby','member-library-title');
  heading.className='guest-heading';title.id='member-library-title';title.textContent='Arcade games';count.setAttribute('aria-live','polite');heading.append(title,count);
  label.className='library-search';label.textContent='Search arcade games';search.type='search';search.maxLength=80;search.placeholder='Find a game…';label.append(search);
  filters.className='guest-filters';filters.setAttribute('role','group');filters.setAttribute('aria-label','Arcade game categories');
  grid.className='guest-grid';section.append(heading,label,filters,grid);
  const picker=lobbyPresentation.roundPicker(document,(id,seconds)=>{
    requestedPace=seconds;selected=id;pick=undefined;style=0;draw();
    globalThis.aurumFX?.panel(el.querySelector('.arena .game-title'));
    el.querySelector('.arena')?.scrollIntoView({block:'start'});
  });
  el.querySelector('.gallery')?.before(lobbyPresentation.premiereRow(document),picker);
  const before=el.querySelector('.arcade-promo');if(before)before.before(section);else el.append(section);
  gameLibrary({filter:filters,grid,count,search,arcadeOnly:true,member:true,state:memberLibraryState});
}
function initGuestLobby(presentation){
  lobbyPresentation=presentation;const {catalog}=presentation;guestCatalog=catalog;
  const soundButton=$('guest-sound');let sound=presentation.readArcadeSound();
  const paintSound=()=>{soundButton.textContent=sound?'Sound on':'Sound off';soundButton.setAttribute('aria-pressed',String(sound));};
  soundButton.onclick=()=>{sound=presentation.writeArcadeSound(!sound);paintSound();};paintSound();
  window.addEventListener('pageshow',()=>{sound=presentation.readArcadeSound();paintSound();});
  const reset=gameLibrary({filter:$('guest-filters'),grid:$('guest-grid'),count:$('guest-count'),search:$('guest-search')});
  $('guest-home').onclick=()=>{reset();window.scrollTo({top:0});};
  const browse=()=>{$('guest-title').focus();$('guest-lobby').scrollIntoView({block:'start'});};
  $('browse-games').onclick=browse;$('guest-browse').onclick=browse;
  $('back-to-lobby').onclick=()=>showGuestLobby(true);
  document.querySelectorAll('[data-guest-target]').forEach(b=>{
    if(!b.classList.contains('guest-card'))b.onclick=()=>openGuestAuth('login',b.dataset.guestTarget);
  });
  document.querySelectorAll('[data-guest-auth]').forEach(b=>b.onclick=()=>openGuestAuth(b.dataset.guestAuth));
  document.querySelectorAll('[data-password-toggle]').forEach(b=>b.onclick=()=>{
    const field=$(b.dataset.passwordToggle);if(!field)return;
    field.type=field.type==='password'?'text':'password';
    b.textContent=field.type==='password'?'Show':'Hide';b.setAttribute('aria-pressed',String(field.type==='text'));
  });
  presentation.mountReferenceUI(document,catalog,{root:true});
  $('guest-lobby').querySelector('.reference-categories')?.after(
    presentation.roundPicker(document,(id,seconds)=>openGuestAuth('login','game:'+id,seconds))
  );
  window.addEventListener('hashchange',()=>{
    if(busy||api?.isSignedIn()||$('guest-lobby').hidden)return;
    const target=lobbyTarget(location.hash,location.search);
    if(!target||!guestDestination(target,catalog))return;
    history.replaceState(null,'','/');
    openGuestAuth('login',target);
  });
  if(initialReset)openGuestAuth('reset');
  else if(initialLobbyTarget&&guestDestination(initialLobbyTarget,catalog))openGuestAuth('login',initialLobbyTarget);
}

function signedOut(){
  memberObserver?.disconnect();memberObserver=null;
  playerCues?.silence();
  puzzleView=null;
  lastStoreRead=0;
  confirmEmail=undefined;recovery=false;securityOnly=false;staffVerified=false;
  if(staff){
    $('staff-continue').hidden=true;
    $('staff-note').textContent=$('factor-purpose').textContent='';
  }
  clearTimeout(signalTimer);reminder=nullifyReminder();cup=null;style=0;center=null;live=false;epoch++;challengeEpoch++;duel=watchKey=null;pick=undefined;level='easy';activity=data=factor=retry=selected=null;page=0;tab=sections[0];
  document.body.classList.remove('night','reduced','light');roomScreen(false);
  for(const el of document.forms)el.reset();
  $('content').replaceChildren();$('setup').textContent='';$('setup').hidden=true;
  $('workspace').hidden=$('exit').hidden=$('factor').hidden=true;
  $('intro').hidden=$('access').hidden=false;
  $('access-options').hidden=false;
  const previousAuthMode=guestAuthMode;
  mode('login');
  guestAuthMode=previousAuthMode;
  if(!staff){
    arcadeLaunch=null;
    document.querySelectorAll('[data-password-toggle]').forEach(b=>{const field=$(b.dataset.passwordToggle);if(field)field.type='password';b.textContent='Show';b.setAttribute('aria-pressed','false');});
    if(guestAuthMode||requestedWallet||requestedGame||requestedSection||requestedArcade)openGuestAuth(guestAuthMode||'login');
    else showGuestLobby();
  }
}
function mode(name){
  if(name!=='change')api?.cancelRecovery();
  if(name!=='confirm'){confirmEmail=undefined;recovery=false;}
  if(name==='login'||name==='reset'||name==='signup')$('change')?.reset();
  for(const id of ['login','signup','reset','confirm','change'])if($(id))$(id).hidden=name!==id;
  $('screen-title').textContent=({login:'Sign in',signup:'Create an account',reset:'Reset password',confirm:'Enter verification code',change:'Reset your password'})[name];
  document.querySelectorAll('#access [data-mode]').forEach(el=>el.hidden=el.dataset.mode===name);
  if(staff){
    $('security-tools').open=false;
    $('security-tools').hidden=name!=='login';
  }else guestAuthMode=name;
}
function fill(row){
  profile.reset();const el=profile.elements;
  el.display_name.value=row?.display_name||'';el.locale.value=row?.locale||'en';playerLocale=el.locale.value;
  el.reduced_motion.checked=row?.reduced_motion??false;el.sound_enabled.checked=row?.sound_enabled??true;
  document.body.classList.toggle('reduced',el.reduced_motion.checked);
}
async function run(work){
  if(busy||!api)return;
  foreground++;busy=true;document.querySelector('main').inert=true;
  const loading=setTimeout(()=>document.body.classList.add('loading'),180);message('Working…');
  try{await work();if(status.textContent==='Working…')message('');}
  catch(error){
    if(!api.isSignedIn()&&$('access').hidden)signedOut();
    else if($('access').hidden&&$('workspace').hidden&&$('factor').hidden){
      await api.signOut().catch(()=>{});signedOut();
    }
    message(error.status===403?'Access unavailable. Check account permissions and verification.':error.message||'Please retry.',true);
  }finally{clearTimeout(loading);document.body.classList.remove('loading');busy=false;document.querySelector('main').inert=false;}
}
function bind(id,fn){$(id)?.addEventListener('submit',event=>{
  event.preventDefault();if(busy||!api)return;
  const fields=Object.fromEntries(new FormData(event.target));
  const setupOnly=staff&&id==='login'&&event.submitter?.id==='security-setup';
  if(id!=='profile')event.target.reset();run(()=>fn(fields,setupOnly));
});}
function showFactor(id,secret){
  if(staff){
    staffVerified=false;
    $('staff-continue').hidden=true;
    $('factor-purpose').textContent=securityOnly?'Setup only. The admin panel will stay closed.':'Verify your code to open the admin panel.';
  }
  factor=id;$('intro').hidden=$('workspace').hidden=$('access').hidden=true;
  if(!staff)$('guest-lobby').hidden=$('guest-actions').hidden=true;
  $('factor').hidden=$('exit').hidden=false;
  const setup=$('setup');setup.hidden=!secret;setup.replaceChildren();
  if(secret){
    const show=document.createElement('button'),value=document.createElement('code');
    show.type='button';show.className='secondary';show.textContent='Show setup key';
    value.hidden=true;show.setAttribute('aria-expanded','false');
    show.onclick=()=>{
      value.hidden=!value.hidden;
      value.textContent=value.hidden?'':secret;
      show.textContent=value.hidden?'Show setup key':'Hide setup key';
      show.setAttribute('aria-expanded',String(!value.hidden));
    };
    setup.append('In Google Authenticator, tap + and choose Enter a setup key. Select Time based. Keep this key private. ',show,value);
    if(staff){
      const scan=document.createElement('button'),canvas=document.createElement('canvas');
      scan.type='button';scan.className='secondary';scan.textContent='Show QR code';
      canvas.hidden=true;canvas.setAttribute('aria-label','Private authenticator setup QR code');
      scan.onclick=async()=>{
        if(!canvas.hidden){canvas.hidden=true;canvas.width=0;scan.textContent='Show QR code';return;}
        scan.disabled=true;
        try{
          const {matrix}=await import('./auth-qr.mjs');
          if(!scan.isConnected||factor!==id)return;
          const {size,data}=matrix('otpauth://totp/Aurum%20Play:Staff-'+id.slice(0,6)+'?secret='+encodeURIComponent(secret)+'&issuer=Aurum%20Play&digits=6&period=30');
          const scale=Math.max(3,Math.floor(238/(size+8)));
          canvas.width=canvas.height=(size+8)*scale;
          const ctx=canvas.getContext('2d');
          ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);
          ctx.fillStyle='#000';
          data.forEach((dark,i)=>{if(dark)ctx.fillRect((i%size+4)*scale,(Math.floor(i/size)+4)*scale,scale,scale);});
          canvas.hidden=false;scan.textContent='Hide QR code';
        }catch{message('Use the manual setup key instead.',true);}
        finally{scan.disabled=false;}
      };
      setup.append(' Or scan this QR code on your own phone. ',scan,canvas);
    }
  }
}
async function load(){
  if(staff&&!staffVerified)throw new Error('Authenticator verification required.');
  $('factor').hidden=$('setup').hidden=true;$('setup').textContent='';
  $('access').hidden=$('intro').hidden=true;$('exit').hidden=false;
  if(!staff)$('guest-lobby').hidden=$('guest-actions').hidden=true;
  try{
    const snapshot=await api.hub('read',{},undefined,staff?'staff':'player');
    if(!render){
      const [panel,shared,module]=await Promise.all([import('./panel.mjs'),import('./shared.mjs'),staff?null:import('./practice.mjs')]);
      ({render,sections}=panel);({centerPanel,hundredths}=shared);practice=module;
    }
    if(!api.isSignedIn())throw new Error('Session expired. Sign in again.');
    data=snapshot;
  }
  catch(err){
    // A verified staff read is handled by openStaff. Player failures stay unchanged.
    if(!staff){await api.signOut().catch(()=>{});signedOut();}
    throw err;
  }
  if(!staff&&!data.needsAcceptance){
    let row=await api.readProfile();
    if(!row&&api.initialPreferences()){
      try{row=await api.saveProfile(api.initialPreferences());}
      catch{row=api.initialPreferences();}
    }
    fill(row);
    if(!data.settings.maintenance&&!(Date.parse(data.player.excluded_until)>Date.now()))data=await api.hub('checkin');
    api.live(signal,updateNetwork);
    if(requestedSection){
      const destination=requestedSection;requestedSection=null;
      if(['Activity','Settings'].includes(destination)){try{activity=await api.activity();tab=destination;}catch{tab='Home';}}
      else tab=destination;
    }
    if(requestedWallet){tab='Wallet';requestedWallet=false;}
    if(requestedGame){
      tab=requestedGame==='tictactoe'?'Friends':'Games';
      selected=tab==='Games'?requestedGame:null;
      requestedGame=null;
    }
    if(requestedArcade){arcadeLaunch=requestedArcade;requestedArcade=null;tab='Games';selected=null;}
    guestAuthMode=null;
  }
  draw();
}
async function requireStaff(){
  if(await api.staffEligible()!==true)throw Object.assign(new Error('Staff account required.'),{status:403});
}
async function closeStaff(){
  const logout=api.signOut();
  signedOut();
  await logout.catch(()=>{});
}
function showStaffContinue(retry){
  $('staff-note').textContent=retry
    ?'The server could not finish checking access. Retry here without entering another code.'
    :'Setup is complete. You can sign out or continue to the admin panel with this verified session.';
  $('open-staff').textContent=retry?'Retry access check':'Open admin panel';
  $('staff-continue').hidden=false;
}
async function openStaff(){
  if(!staff||!staffVerified||!api.isSignedIn()||!$('workspace').hidden)return;
  $('staff-continue').hidden=true;
  try{
    await requireStaff();
    if(securityOnly){securityOnly=false;showStaffContinue(false);return;}
    await load();
    staffVerified=false;
  }catch(err){
    // Retry only a read after a successful challenge. Never replay a password, OTP or mutation.
    if(staffVerified&&api.isSignedIn()&&$('workspace').hidden&&
       (err.transient||err.status===429||err.status>=500)){
      showStaffContinue(true);return;
    }
    await closeStaff();
    throw err;
  }
}
if(staff)$('open-staff').onclick=()=>run(async()=>{
  if($('staff-continue').hidden||!staffVerified)return;
  if(!api.isSignedIn()){signedOut();message('Session expired. Sign in again.',true);return;}
  await openStaff();
});
bind('login',async({email,password},setupOnly)=>{
  const user=await api.signIn(email,password);
  securityOnly=setupOnly;
  if(user.factor)return showFactor(user.factor);
  if(!staff)return load();
  try{
    if(!securityOnly)await requireStaff();
    const enrollment=await api.enroll();
    showFactor(enrollment.id,enrollment.secret);
  }catch(err){await closeStaff();throw err;}
});
bind('factor',async({code})=>{
  await api.verifyFactor(factor,code);
  if(!staff)return load();
  staffVerified=true;
  factor=null;
  $('factor').hidden=$('setup').hidden=true;
  $('setup').replaceChildren();
  await openStaff();
});
bind('profile',async values=>{
  fill(await api.saveProfile({...values,reduced_motion:!!values.reduced_motion,sound_enabled:!!values.sound_enabled}));
  if(!staff&&tab==='Settings')draw();
  message('Preferences saved.');
});
for(const id of ['signup','reset'])bind(id,async({email,password,display_name,accepted})=>{
  const isRecovery=id==='reset';
  if(isRecovery)await api.sendReset(email);else await api.register(email,password,hasSignupConsent(accepted),display_name);
  recovery=isRecovery;confirmEmail=email;
  mode('confirm');
  message('If eligible, check your inbox and spam folder. Enter the email code here. If you receive a link during setup, open it in this browser.');
});
async function resetForm(){
  const required=await api.prepareRecovery();
  const input=$('change').elements.authenticator;
  input.disabled=!required;input.required=required;input.closest('label').hidden=!required;
  mode('change');message('Choose a new password within ten minutes.'+(required?' Enter your current Google Authenticator code too.':''));
}
bind('change',async({password,again,authenticator})=>{
  await api.finishRecovery(matchingPassword(password,again),authenticator);
  mode('login');message('Password updated. Sign in again.'+(staff?' Staff authorization and Google Authenticator are still required.':''));
});
bind('confirm',async({code})=>{
  if(!confirmEmail)throw new Error('Request a new email before entering a code.');
  if(recovery){
    await api.beginRecoveryCode(confirmEmail,code);
    return resetForm();
  }
  if(staff)throw new Error('Use the player site to register.');
  const user=await api.confirmCode(confirmEmail,code);
  confirmEmail=undefined;recovery=false;
  if(user.factor){showFactor(user.factor);return;}
  await load();
  message('Account verified. Welcome to Aurum Play.');
});
document.querySelectorAll('#access [data-mode]').forEach(el=>el.onclick=()=>{mode(el.dataset.mode);message('');});
$('others').onclick=()=>run(async()=>{await api.signOutOthers();message('Signed out other devices.');});
$('enroll').onclick=()=>run(async()=>{const f=await api.enroll();showFactor(f.id,f.secret);});
$('exit').onclick=$('signout').onclick=()=>run(async()=>{if(puzzleView&&!puzzleView.guard())return;try{await api.signOut();}finally{guestAuthMode=null;requestedWallet=false;requestedGame=requestedSection=requestedArcade=null;signedOut();}});
const compact=matchMedia('(max-width: 1010px)');
compact.addEventListener('change',()=>{if(data)navigation();});
function navigation(){
  const items=data.needsAcceptance?[]:sections.filter(name=>!staff||name==='Overview'||name==='Customers'||(['Rooms','Review'].includes(name)&&['super','moderator'].includes(data.role))||((name==='Control'||name==='Rules'||name==='Audit'||name==='Staff')&&data.role==='super')||(['Requests','Settlements','Payments'].includes(name)&&['super','finance'].includes(data.role))||(name==='Support'&&['super','moderator','support'].includes(data.role)));
  const tabs=$('tabs');
  const previous=tabs.contains(document.activeElement)?document.activeElement?.dataset.navSection:null;
  const mobile=!staff&&compact.matches&&items.length>0&&Boolean(lobbyPresentation);
  tabs.classList.toggle('mobile-player-nav',mobile);
  const buttons=items.map(name=>{
    const b=document.createElement('button');b.type='button';b.textContent=name;b.className=tab===name?'':'secondary';
    b.dataset.navSection=name;
    b.setAttribute('aria-current',tab===name?'page':'false');
    b.onclick=()=>{selected=null;message('');go(name);};return b;
  });
  const restore=()=>{
    if(!previous)return;
    const next=[...tabs.querySelectorAll('button')].find(b=>b.dataset.navSection===previous&&!b.closest('[hidden]'))||
      tabs.querySelector('[data-nav-section="__more"]');
    next?.focus({preventScroll:true});
  };
  if(!mobile){tabs.onkeydown=null;tabs.replaceChildren(...buttons);restore();return;}
  const plan=lobbyPresentation.compactNavPlan(items,tab);
  const icons={Home:'home',Games:'grid',Friends:'discover',Wallet:'account'};
  const byName=new Map(buttons.map(b=>[b.dataset.navSection,b]));
  const primary=plan.primary.map(name=>{
    const b=byName.get(name),icon=document.createElement('span');
    icon.className='mobile-nav-icon';icon.setAttribute('aria-hidden','true');icon.innerHTML=lobbyPresentation.referenceIcon(icons[name]);
    const label=document.createElement('span');label.textContent=name;b.replaceChildren(icon,label);return b;
  });
  const more=document.createElement('button'),menu=document.createElement('div');
  more.type='button';more.className='secondary';more.dataset.navSection='__more';
  more.dataset.active=String(plan.moreActive);more.setAttribute('aria-controls','more-sections');
  const symbol=document.createElement('span'),label=document.createElement('span');
  symbol.className='mobile-nav-icon mobile-nav-more';symbol.setAttribute('aria-hidden','true');symbol.textContent='···';
  more.append(symbol,label);
  menu.id='more-sections';menu.setAttribute('role','group');menu.setAttribute('aria-label','More account sections');
  menu.replaceChildren(...plan.more.map(name=>byName.get(name)));
  function expand(open){
    menu.hidden=!open;label.textContent=open?'Close':'More';
    more.setAttribute('aria-expanded',String(open));
  }
  expand(false);more.onclick=()=>expand(menu.hidden);
  tabs.onkeydown=e=>{if(!menu.hidden&&e.key==='Escape'){expand(false);more.focus();}};
  tabs.replaceChildren(...primary,more,menu);restore();
}
function draw(){
  memberObserver?.disconnect();memberObserver=null;
  puzzleView=null;
  $('workspace').hidden=false;
  navigation();
  $('settings').hidden=tab!=='Settings';roomPanel.hidden=tab!=='Friends';
  const el=$('content');
  updateNetwork(live);
  el.innerHTML=['Inbox','Control'].includes(tab)?centerPanel(center,staff,data.player?.code):render(data,tab,selected,page,activity,duel,level,pick,style,cup,playerLocale,api.serverTime());
  if(!staff&&!data.needsAcceptance&&tab==='Games'&&!selected&&arcadeLaunch){
    const game=guestCatalog.find(g=>g.id===arcadeLaunch);
    if(game){
      const panel=document.createElement('section'),title=document.createElement('h2'),link=document.createElement('a');
      panel.className='panel arcade-ready';title.textContent='Ready to play '+game.name;
      link.href='/arcade/#game='+game.id;link.target='_blank';link.rel='noopener';link.className='arcade-link';link.textContent='Open '+game.name;
      panel.append(title,link);el.prepend(panel);
    }
  }
  if(!staff&&!data.needsAcceptance&&tab==='Games'&&!selected)mountMemberLibrary(el);
  const duration=el.querySelector('select[name=seconds]');
  function setPace(value){
    if(!duration)return;
    duration.value=value;
    const timed=Number(value)>0;
    duration.form.querySelector('button:not([type])').textContent=timed?'Lock timed pick':'Play round';
    $('timer-hint').hidden=!timed;
    const readout=$('pace-readout');
    if(readout)readout.textContent=timed?[Math.floor(Number(value)/60),Number(value)%60].map(n=>String(n).padStart(2,'0')).join(':'):'Instant';
    el.querySelectorAll('[data-pace]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.pace===value));
  }
  if(duration)duration.onchange=()=>setPace(duration.value);
  if(!staff&&tab==='Games'&&selected&&!data.needsAcceptance&&requestedPace){
    if(duration&&practice.durations[selected]?.includes(requestedPace))setPace(String(requestedPace));
    requestedPace=0;
  }
  el.querySelectorAll('[data-pace]').forEach(b=>b.onclick=()=>setPace(b.dataset.pace));
  function switchStyle(value,quick){
    const seconds=duration?.value;
    style=Number(value);pick=quick===undefined?undefined:Number(quick);draw();
    const current=el.querySelector('select[name=seconds]');
    if(current&&seconds){current.value=seconds;current.onchange()}
    el.querySelector(quick===undefined?'.choice-tabs [aria-pressed=true]':'.pick-grid input:checked')?.focus({preventScroll:true});
  }
  if($('play-style'))$('play-style').onchange=e=>switchStyle(e.target.value);
  el.querySelectorAll('[data-mode]').forEach(b=>b.onclick=()=>switchStyle(b.dataset.mode,b.dataset.quick));
  const random=el.querySelector('[data-random-pick]');
  if(random)random.onclick=()=>{
    const picks=el.querySelectorAll('.pick-grid input');
    const input=picks[Math.floor(Math.random()*picks.length)];
    input?.click();input?.focus({preventScroll:true});
  };
  el.querySelectorAll('[data-recap]').forEach(b=>b.onclick=()=>{
    el.querySelectorAll('[data-recap]').forEach(t=>t.setAttribute('aria-pressed',t===b));
    el.querySelectorAll('[data-view]').forEach(t=>t.hidden=t.dataset.view!==b.dataset.recap);
    globalThis.aurumFX?.enter(el.querySelector('[data-view]:not([hidden])'));
  });
  if(!staff&&tab==='Compound')practice.wireAllocation(el,data);
  if(!staff&&tab==='Games'&&selected==='sum')practice.wireSprint(el);
  el.querySelectorAll('[data-tab]').forEach(b=>b.onclick=()=>{
    const fromTask=b.closest('.daily-card');
    go(b.dataset.tab);
    if(fromTask)el.scrollIntoView({block:'start'});
  });
  if(!staff&&$('payment-history'))$('payment-history').onclick=()=>paymentPage({},[],null,true);
  if(staff)el.querySelectorAll('[data-monitor]').forEach(b=>b.onclick=()=>monitorPlayer(b.dataset.monitor));
  el.querySelectorAll('[data-game]').forEach(b=>b.onclick=()=>{
    style=0;selected=b.dataset.game;pick=undefined;tab='Games';draw();
    globalThis.aurumFX?.panel(el.querySelector('.arena .game-title'));
    el.querySelector('.arena')?.scrollIntoView({block:'start'});
  });
  el.querySelectorAll('[data-room]').forEach(b=>b.onclick=()=>roomRun(b.dataset.room,{[b.dataset.room==='get'?'roomId':'invite']:b.value}));
  if(!staff)el.querySelectorAll('form[data-store]').forEach(form=>form.onsubmit=e=>{
    e.preventDefault();
    const action=form.dataset.store,fields=Object.fromEntries(new FormData(form));
    run(async()=>{
      let payload={};
      if(action==='start_skill'){
        if(!fields.consent)throw new Error('Confirm fixed skill access first.');
        payload={consent:'fixed-skill-access-v1'};
      }else if(action==='finish_skill'){
        const answers=Array.from({length:10},(_,i)=>fields['answer'+i]);
        if(answers.some(v=>!(/^\d{1,3}$/).test(v||'')))throw new Error('Enter ten whole-number answers.');
        payload={id:fields.id,answers:answers.map(Number)};
      }else if(action!=='read')throw new Error('Invalid command.');
      const fingerprint=JSON.stringify(['store',action,payload]);
      if(retry?.fingerprint!==fingerprint)retry={fingerprint,key:crypto.randomUUID()};
      data=action==='read'?await syncWallet():await api.hub(action,payload,retry.key,'store');retry=null;lastStoreRead=Date.now();page=0;
      draw();message(action==='read'?'Purchased balance refreshed.':'Saved.');
    });
  });
  el.querySelectorAll('form[data-act]').forEach(form=>form.onsubmit=e=>{
    e.preventDefault();
    const fields=Object.fromEntries(new FormData(form));
    let action=e.submitter?.value||form.dataset.act;
    if((action==='play'||action==='timer_end')&&soundReady())(playerCues??=practice.makeCues()).unlock();
    if(action==='play'&&Number(fields.seconds)>0)action='timer_start';
    else if(action==='play')delete fields.seconds;
    run(async()=>{
      if(!staff&&['claim','allocate'].includes(action)&&Date.parse(data.reset)<=api.serverTime()){
        data=await api.hub('read');draw();message('The task day changed. Review today’s progress.');return;
      }
      if(fields.amount!==undefined){
        if(!/^\d{1,11}(\.\d{1,2})?$/.test(fields.amount))throw new Error('Use up to two decimal places.');
        fields.amount=hundredths(fields.amount);
        if(!staff&&action==='allocate'&&(fields.amount>data.player.practice||fields.amount+data.player.compound>1e12))
          throw new Error('Not enough available practice points.');
      }
      if(tab==='Games'&&action==='puzzle')level=fields.level;
      if(tab==='Games'&&action==='play')pick=Number(fields.pick);
      if(action==='rules'){fields.paused=!!fields.paused;fields.maintenance=!!fields.maintenance;}
      if(action==='review')fields.status=e.submitter.dataset.status;
      if(action==='toggle')fields.enabled=fields.enabled==='true';
      const scope=staff&&tab==='Staff'?'directory':tab==='Daily Cup'?'cup':['Control','Inbox'].includes(tab)?'center':tab==='Challenges'?'challenge':staff?'staff':'player';
      const fingerprint=JSON.stringify([scope,action,fields]);
      if(retry?.fingerprint!==fingerprint)retry={fingerprint,key:crypto.randomUUID()};
      const next=await api.hub(action,fields,retry.key,scope);
      retry=null;
      if(action==='timer_end'){
        selected=data.timer.selection.game;style=0;pick=undefined;
      }
      if(scope==='directory')data.directory=next;
      else if(scope==='cup')cup=next;
      else if(scope==='center')center=next;
      else if(scope==='challenge'){
        challengeEpoch++;duel=next;watchKey=action==='watch'?fields.viewer:null;
      }else{data=next;page=Number(fields.page||0);}
      if(action==='invite'&&tab==='Activity')tab='Friends';
      if(action==='accept'){await load();$('welcome')?.showModal();return;}
      draw();
      if(!staff&&action==='claim'&&data.today?.paid_at){
        message(playerLocale==='hi'?'आज के गेम पॉइंट मिल गए।':'Daily game points credited.');return;
      }
      message(action==='read'?'Updated.':action==='play'||action==='puzzle'||action==='start'?'':'Saved.');
      if(action==='timer_start')el.querySelector('.timer-panel')?.scrollIntoView({block:'nearest'});
      if(tab==='Games'&&['play','timer_end'].includes(action)){
        const result=el.querySelector('.round-end');
        result?.scrollIntoView({block:'nearest'});
        if(result){
          globalThis.aurumFX?.enter(result);
          if(data.games?.[0]?.won)globalThis.aurumFX?.score(result,true);
          else globalThis.aurumFX?.impact(result.firstElementChild);
        }
        if(profile.elements.sound_enabled.checked)playTone(data.games?.[0]?.won);
      }
    });
  });
  $('welcome-skip')?.addEventListener('click',()=>$('welcome').close());
  $('welcome-add')?.addEventListener('click',()=>go('Wallet'));
  if(staff&&tab==='Settlements'&&data.report){
    const rows=data.report.rows.slice(0,25);
    $('latest-settlements').onclick=()=>reviewPage();
    if($('older-settlements'))$('older-settlements').onclick=()=>reviewPage(rows.at(-1).id);
    if($('export-settlements'))$('export-settlements').onclick=()=>{
      const columns=['id','kind','code','coins','settlement_id','approved_at','original_purchase_id'];
      const csv=[columns.join(','),...rows.map(r=>columns.map(k=>{
        const value=String(r[k]??'');
        if(k==='coins')return String(Number(r[k]));
        return /^[a-zA-Z0-9][a-zA-Z0-9:.+_-]*$/.test(value)?value:'';
      }).join(','))].join('\n');
      const link=document.createElement('a');
      link.href=URL.createObjectURL(new Blob([csv],{type:'text/csv'}));
      link.download='approved-entitlements.csv';link.click();
      setTimeout(()=>URL.revokeObjectURL(link.href),1000);
    };
  }
  $('export-games')?.addEventListener('click',()=>{
    const lines=['game,players,rounds,wins',...(center.report||[]).filter(r=>/^[a-z0-9]+$/.test(r.game)).map(r=>[r.game,+r.players,+r.rounds,+r.wins].join(','))];
    const link=document.createElement('a');link.href=URL.createObjectURL(new Blob([lines.join('\n')],{type:'text/csv'}));
    link.download='solo-seven-days.csv';link.click();setTimeout(()=>URL.revokeObjectURL(link.href),1000);
  });
  $('export')?.addEventListener('click',()=>{
    const csv=['metric,value',...Object.entries(data.metrics).map(([key,n])=>key+','+Number(n))].join('\n');
    const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([csv],{type:'text/csv'}));
    a.download='practice-summary.csv';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);
  });
  if($('theme'))$('theme').onclick=()=>document.body.classList.toggle('light');
  const remind=$('remind');
  if(remind){
    const label=()=>{
      remind.setAttribute('aria-pressed',String(!!reminder));
      remind.textContent=reminder?'Turn off break reminders':'Remind me every 20 minutes';
    };
    label();
    remind.onclick=()=>{
      reminder=reminder?nullifyReminder():setInterval(()=>message('You’ve played another 20 minutes. Take a break and stretch.'),1200000);
      label();message(reminder?'Break reminders are on for this session.':'Break reminders are off.');
    };
  }
  countdown();
}
async function pollChallenge(){
  if(document.hidden||busy||polling||tab!=='Challenges'||!duel||!api?.isSignedIn())return;
  if($('more-sections')&&!$('more-sections').hidden)return;
  const version=challengeEpoch,current=duel.current;
  if(current?.phase==='closed')return;
  polling=true;
  try{
    const updated=await api.hub(watchKey?'watch':'read',watchKey?{viewer:watchKey}:current?{id:current.id}:{},undefined,'challenge');
    if(version!==challengeEpoch||busy||tab!=='Challenges'||JSON.stringify(updated)===JSON.stringify(duel))return;
    if(document.activeElement?.matches('input,select')&&!watchKey)return;
    duel=updated;draw();
  }catch(err){
    if(version!==challengeEpoch||busy)return;
    if(!api.isSignedIn())signedOut();
    else if(err.status&&err.status!==429){
      duel={rooms:[],current:null};watchKey=null;draw();message('Room unavailable. Refresh the room list.',true);
    }else message('Reconnecting to practice…');
  }finally{polling=false;}
}
function updateNetwork(connected){
  live=connected;
  const el=$('network');if(!el)return;
  el.hidden=!['Friends','Challenges','Inbox'].includes(tab);
  el.dataset.live=String(connected&&!(tab==='Challenges'&&watchKey));
  el.textContent=connected&&!(tab==='Challenges'&&watchKey)?'Live updates':'Periodic updates';
}
function signal(){
  clearTimeout(signalTimer);
  signalTimer=setTimeout(async()=>{
    if(!api.isSignedIn()||document.hidden)return;
    if(roomBusy||busy||polling)return signal();
    if($('more-sections')&&!$('more-sections').hidden)return;
    if(tab==='Challenges')pollChallenge();
    if(tab==='Friends'){
      if(room)roomRun('get',{roomId:room.id},true);
      refresh();
    }
    if(tab==='Inbox'){
      const version=epoch;
      try{
        const next=await api.hub('read',{},undefined,'center');
        if(version===epoch&&!busy&&tab==='Inbox'&&!$('content').contains(document.activeElement)){center=next;draw();}
      }catch{if(!api.isSignedIn())signedOut();}
    }
  },160);
}
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&!staff)signal();});
setInterval(()=>{if(!live||watchKey)pollChallenge();},6500);
setInterval(()=>{if(!staff&&['Challenges','Friends','Inbox'].includes(tab))signal();},30000);
window.addEventListener('online',pollChallenge);
let playerCues;
function soundReady(){
  return !staff&&practice&&profile.elements.sound_enabled.checked&&!document.hidden;
}
function playTone(won){
  if(soundReady())(playerCues??=practice.makeCues()).play(won?'finish':'retry');
}
document.addEventListener('visibilitychange',()=>{if(document.hidden)playerCues?.silence()});
function clock(el,expires,buttons){
  if(!el)return;
  const seconds=Math.max(0,Math.ceil((Date.parse(expires)-api.serverTime())/1000));
  el.textContent=seconds?Math.floor(seconds/60)+'∶'+String(seconds%60).padStart(2,'0')+' remaining':'Time expired · no winner';
  el.dataset.urgent=String(seconds<=15);
  if(!seconds&&el.id==='cup-time')el.textContent='Time expired · try again tomorrow';
  if(!seconds)document.querySelectorAll(buttons).forEach(b=>b.disabled=true);
}
function countdown(){
  if(tab==='Games'&&data?.puzzle?.expires&&$('sum-clock')){
    clock($('sum-clock'),data.puzzle.expires,'.arena-sum [data-act=play] button');
    if(Date.parse(data.puzzle.expires)<=api.serverTime())$('sum-clock').textContent=playerLocale==='hi'?'समय खत्म · नया सवाल चुनें':'Time’s up · start a new puzzle';
  }
  if(tab==='Games'&&data?.timer&&$('round-time')){
    const left=Math.ceil((Date.parse(data.timer.ready_at)-api.serverTime())/1000);
    $('round-time').dataset.urgent=String(left>0&&left<=10);
    if($('round-meter')&&data.timer.seconds)$('round-meter').value=Math.max(0,data.timer.seconds-left);
    $('round-time').textContent=left>0?Math.floor(left/60)+'∶'+String(left%60).padStart(2,'0')+' remaining':'Ready to reveal';
    document.querySelector('[data-act=timer_end] button').disabled=left>0;
  }
  if(tab==='Daily Cup'&&cup){
    if(cup.prompts)clock($('cup-time'),cup.deadline,'[data-act=submit] button');
    const start=document.querySelector('[data-act=start] button');
    if(start&&Date.parse(cup.reset)-api.serverTime()<=90000){start.disabled=true;start.textContent='Day closing · refresh at reset';}
  }
  if(room?.status==='active')clock($('turn-time'),room.expires_at,'#room-board button');
  if(duel?.current?.phase==='active')clock($('pick-time'),duel.current.expires,'[data-act=pick] button');
  if(!$('countdown'))return;
  if(!staff&&practice){
    const now=api.serverTime();
    $('countdown').textContent=practice.resetText(data.reset,now,playerLocale);
    if(Date.parse(data.reset)<=now){
      const submit=document.querySelector('[data-act=claim] button');
      if(submit)submit.disabled=true;
    }
  }
}
function nullifyReminder(){clearInterval(reminder);return null;}
async function refresh(){
  const current=epoch,sequence=foreground,view=tab;
  if(!api?.isSignedIn()||!data||busy||data.needsAcceptance||staff||!['Home','Friends','Wallet','Compound'].includes(view))return;
  if(refreshing?.epoch===epoch&&refreshing.foreground===foreground)return;
  const request=refreshing={epoch,foreground};
  try{
    const next=await api.hub('read',{page,...(staff&&tab==='Rooms'?{monitor:true}:{})},undefined,staff?'staff':'player');
    if(current===epoch&&sequence===foreground&&tab===view&&!busy){
      if($('content').contains(document.activeElement)&&document.activeElement.matches('input,select,textarea'))return;
      data=next;
      if(!staff&&['Home','Friends','Wallet','Compound'].includes(tab))draw();
    }
  }catch{if(current===epoch&&!api.isSignedIn())signedOut();}
  finally{if(refreshing===request)refreshing=null;}
}
setInterval(()=>{if(!$('exit').hidden&&!api?.isSignedIn()){signedOut();message('Session expired. Sign in again.');}countdown();},1000);
setInterval(()=>{
  if(!document.hidden&&!staff&&data?.reset&&Date.parse(data.reset)<=api.serverTime()&&['Home','Compound'].includes(tab))refresh();
},30000);
window.addEventListener('online',()=>{refresh();if(room)roomRun('get',{roomId:room.id});});
const roomPanel=document.querySelector('#online-room'),roomDetail=document.querySelector('#room-detail'),roomBoard=document.querySelector('#room-board'),roomError=document.querySelector('#room-error');
let room=null,roomBusy=false,roomEpoch=0;
function roomScreen(signedIn){roomPanel.hidden=!signedIn;if(!signedIn){room=null;roomEpoch++;roomPanel.querySelectorAll('form').forEach(form=>form.reset());roomError.textContent='';renderRoom();}}
function renderRoom(){
  if($('turn-time'))$('turn-time').hidden=room?.status!=='active';
  roomDetail.hidden=!room;roomPanel.querySelectorAll('button,input').forEach(el=>el.disabled=roomBusy);
  if(!room){roomBoard.replaceChildren();for(const id of ['room-id','room-invite','room-state'])document.getElementById(id).textContent='';return;}
  const open=['waiting','active'].includes(room.status),turn=room.status==='active'&&room.mark===room.next_mark;
  document.querySelector('#room-id').textContent='Room ID: '+room.id;
  document.querySelector('#room-invite').textContent=room.invite?'Invitation code: '+room.invite:'';
  document.querySelector('#room-state').textContent=room.status==='waiting'?'Waiting for your friend. You are X.':room.status==='active'?(turn?'Your turn ('+room.mark+')':'Friend’s turn. You are '+room.mark):room.status==='finished'?(room.winner==='draw'?'Draw.':room.winner===room.mark?'You won.':'Your friend won.'):'Room closed.';
  document.querySelector('#room-cancel').disabled=roomBusy||!open;
  const old=Array.from(roomBoard.children,b=>b.dataset.mark);
  roomBoard.replaceChildren(...Array.from(room.board,(mark,index)=>{const b=document.createElement('button');b.type='button';b.dataset.mark=mark;b.textContent=mark==='.'?'—':mark;b.setAttribute('aria-label','Cell '+(index+1)+(mark==='.'?', empty':', '+mark));b.disabled=roomBusy||!turn||mark!=='.';b.addEventListener('click',()=>roomRun('move',{roomId:room.id,cell:index+1,revision:room.revision}));return b;}));
  if(!roomBusy&&old.length===9&&!document.body.classList.contains('reduced')&&!matchMedia('(prefers-reduced-motion: reduce)').matches){
    Array.from(roomBoard.children).forEach((b,i)=>{
      if(old[i]==='.'&&b.dataset.mark!=='.')b.animate?.([{transform:'scale(.88)',opacity:.55},{transform:'scale(1.04)',offset:.66},{transform:'none',opacity:1}],{duration:180,easing:'ease-out'});
    });
  }
  countdown();
}
async function roomRun(action,args={},quiet=false){
  if(roomBusy||!api?.isSignedIn())return;
  const epoch=roomEpoch;roomBusy=true;roomError.textContent='';renderRoom();
  if(action==='move'&&soundReady())(playerCues??=practice.makeCues()).unlock();
  try{
    const next=await api.roomAction(action,args);
    if(epoch===roomEpoch&&api.isSignedIn()){
      const prev=room;
      room=next;
      if(!roomPanel.hidden&&prev?.id===next.id&&prev.board!==next.board&&soundReady()){
        const cue=next.status!=='finished'?'tile':next.winner==='draw'?'round':next.winner===next.mark?'finish':'retry';
        (playerCues??=practice.makeCues()).play(cue,'Board');
      }
      if(action==='move'||action==='cancel')refresh();
    }
  }
  catch(error){if(epoch===roomEpoch){if(!api.isSignedIn())signedOut();else if(!quiet)roomError.textContent=error.message+' Refresh before retrying.';}}
  finally{roomBusy=false;if(epoch===roomEpoch)renderRoom();}
}
document.querySelector('#room-create').addEventListener('click',()=>roomRun('create'));
for(const [id,action,field] of [['room-join','join','invite'],['room-reopen','get','roomId']])document.querySelector('#'+id).addEventListener('submit',event=>{event.preventDefault();const form=event.currentTarget;roomRun(action,{[field]:String(new FormData(form).get(field)).trim()});});
document.querySelector('#room-refresh').addEventListener('click',()=>room&&roomRun('get',{roomId:room.id}));
document.querySelector('#room-cancel').addEventListener('click',()=>room&&roomRun('cancel',{roomId:room.id,revision:room.revision}));
setInterval(()=>{if(!live&&!document.hidden&&!roomPanel.hidden&&room&&['waiting','active'].includes(room.status)&&!roomBusy&&!busy)roomRun('get',{roomId:room.id},true);},5000);
// Account availability must not delay a guest's first game.
const configuration=fetch('/config.json',{cache:'no-store',redirect:'error'}).catch(()=>null);
if(!staff){
  try{initGuestLobby(await import('./catalog.mjs'));}
  catch{$('guest-count').textContent='Game catalog unavailable. Refresh to retry.';}
}
try{
  const response=await configuration;
  if(!response?.ok)throw new Error();
  api=createProfileApi(await response.json());$('configuration-note').hidden=true;signedOut();
  if(!staff){try{emailRedirectOrigin(location.origin);}catch{$('public-auth-note').hidden=false;}}
  if(callback.invalid){if(!staff)openGuestAuth('login');message('Invalid or expired email link. Request a new email from this browser.',true);}
  if(callback.code){if(!staff)openGuestAuth('login');await run(async()=>{
    const kind=await api.exchangeEmailLink(callback.code);
    if(kind==='recover')return resetForm();
    mode('login');
    message('Email verified. Sign in with your password.');
  });}
}catch{$('configuration-note').textContent='Online account services are unavailable. Sign-in is disabled until configuration is verified.';message('Account services are temporarily unavailable.',true);}
if(!staff&&'serviceWorker' in navigator&&location.protocol==='https:')navigator.serviceWorker.register('/sw.js').catch(()=>{});
