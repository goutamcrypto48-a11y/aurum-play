import {games} from './catalog.js';
import {getState,updateState,subscribe,isPersistent} from './store.js';
import {icon,esc,format,toast,openModal,closeActiveModal} from './ui.js';
import {mountHome,mountCatalog} from './home.js';
import {mountGame} from './games.js';
import {mountPage} from './pages.js';
import {mountWorkflow} from './workflows.js';
import {recoverInterruptedRounds} from './game-rules.js';

let cleanup=()=>{};
let route={name:'home',params:{}};
const asset=id=>typeof window.AURUM_ASSETS==='object'&&window.AURUM_ASSETS[id]?window.AURUM_ASSETS[id]:`./assets/${id}.webp`;
const main=document.querySelector('#main');
const workflowRoutes=new Set(['login','signup','match-rooms','tasks','compound']);
const ctx={getState,updateState,icon,esc,format,toast,openModal,navigate,games,asset,isSignedIn,signIn,signOut,requestSignIn};
function isSignedIn(){return getState().previewSession?.active===true;}
function signIn(displayName){return updateState(s=>({...s,profile:{...s.profile,name:String(displayName||s.profile.name).trim().slice(0,32)||'Player One'},previewSession:{active:true,startedAt:new Date().toISOString()}}));}
function signOut(){updateState(s=>({...s,previewSession:{active:false,startedAt:null}}));navigate('home');toast('You left the preview profile. Your practice progress is saved on this device.');}
function requestSignIn(nextName='account',params={}){
 const safeNext=['game','account','wallet','match-rooms','compound','tasks','home'].includes(nextName)?nextName:'account';
 openModal({title:'Make it your space',html:'<div class="auth-modal-host"></div>',onMount:dialog=>mountWorkflow(dialog.querySelector('.auth-modal-host'),{name:'login',params:{...params,next:safeNext}},ctx)});
}
function navigate(name,params={}){
 if(name==='game'&&!isSignedIn()){requestSignIn('game',params);return;}
 const next=new URLSearchParams(params);const target=`#/${name}${next.size?'?'+next.toString():''}`;
 if(location.hash===target){renderRoute();return;}
 location.hash=target;
}
function readRoute(){
 const raw=location.hash.replace(/^#\/?/,'')||'home';const [name,search='']=raw.split('?');
 return {name:/^[a-z-]+$/.test(name)?name:'home',params:Object.fromEntries(new URLSearchParams(search))};
}
function activeSection(){
 if(['catalog','game'].includes(route.name))return 'catalog';
 if(['match-rooms','promotion','invitation','team','commission'].includes(route.name))return 'match-rooms';
 if(['activity','rewards','attendance','gifts','bonus-details','rebate'].includes(route.name))return 'activity';
 return route.name==='home'?'home':'account';
}
function renderHeader(){
 const header=document.querySelector('#header');header.hidden=route.name==='game';if(header.hidden)return;
 const state=getState(),hi=state.preferences.language==='hi';
 header.innerHTML=`<div class="topbar"><button class="brand mobile-brand" data-shell="home" aria-label="Aurum Play home"><img src="./assets/aurum-mark.svg" alt=""><span>AURUM<small>PLAY</small></span></button><form class="global-search" role="search"><label class="sr-only" for="global-search-input">Find a game</label>${icon('search',20)}<input id="global-search-input" type="search" placeholder="${hi?'अपना अगला गेम खोजें':'Find your next game'}" autocomplete="off" maxlength="60" value="${route.name==='catalog'?esc(route.params.q||''):''}"><button type="submit" aria-label="Search games">${icon('chevron',17)}</button></form><div class="topbar-actions"><button class="language-button" aria-label="Choose language">${hi?'हिंदी':'EN'}</button>${isSignedIn()?`<button class="header-wallet" data-shell="wallet" aria-label="Open practice wallet">${icon('wallet',19)}<span class="js-balance">${format(state.balance)}</span><small>Practice credits</small></button><button class="profile-button" data-shell="account" aria-label="Open account">${esc(state.profile.name.charAt(0).toUpperCase())}</button>`:`<button class="button header-login" data-shell="login">${hi?'लॉग इन':'Log in'}</button><button class="button primary header-signup" data-shell="signup">${hi?'साइन अप':'Sign up'}</button>`}</div></div>`;
 header.querySelectorAll('[data-shell]').forEach(b=>b.addEventListener('click',()=>navigate(b.dataset.shell)));
 header.querySelector('.global-search').addEventListener('submit',e=>{e.preventDefault();navigate('catalog',{q:header.querySelector('input').value.trim()});});
 header.querySelector('.language-button').addEventListener('click',()=>openModal({title:'Choose language',html:'<p class="muted">English or Hindi for the main navigation. Game controls are currently in English.</p>',actions:[{label:'English',onClick:close=>{updateState(s=>({...s,preferences:{...s.preferences,language:'en'}}));close();renderRoute();}},{label:'हिंदी',primary:true,onClick:close=>{updateState(s=>({...s,preferences:{...s.preferences,language:'hi'}}));close();renderRoute();}}]}));
}
function renderNav(){
 const hi=getState().preferences.language==='hi',active=activeSection();
 const items=[['home','home',hi?'होम':'Home'],['catalog','grid',hi?'गेम्स':'Games'],['match-rooms','friends',hi?'दोस्त':'Friends'],['activity','gift',hi?'रिवॉर्ड्स':'Rewards'],['account','account',hi?'अकाउंट':'Account']];
 const navMarkup=items.map(([name,ico,label])=>`<button class="nav-item ${active===name?'active':''}" data-nav="${name}" ${active===name?'aria-current="page"':''}>${icon(ico,23)}<span>${label}</span></button>`).join('');
 const side=document.querySelector('#side-nav');side.innerHTML=`<button class="brand sidebar-brand" data-nav="home" aria-label="Aurum Play home"><img src="./assets/aurum-mark.svg" alt=""><span>AURUM<small>PLAY</small></span></button><div class="sidebar-links">${navMarkup}</div><div class="sidebar-bottom"><div class="sidebar-note"><span class="eyebrow">YOUR SPACE TO PLAY</span><p>Find a favourite.<br>Make a little time.</p><span class="practice-label">Practice preview</span></div><button class="nav-item" data-nav="support">${icon('help',23)}<span>${hi?'मदद':'Help & support'}</span></button></div>`;
 const bottom=document.querySelector('#bottom-nav');bottom.hidden=route.name==='game'||['login','signup'].includes(route.name);bottom.innerHTML=navMarkup;
 [side,bottom].forEach(el=>el.querySelectorAll('[data-nav]').forEach(b=>b.addEventListener('click',()=>navigate(b.dataset.nav))));
}
function renderRoute(){
 closeActiveModal();cleanup?.();cleanup=()=>{};route=readRoute();
 if(route.name==='game'&&!isSignedIn())route={name:'login',params:{...route.params,next:'game'}};
 renderHeader();renderNav();main.innerHTML='';
 document.documentElement.lang=getState().preferences.language;
 document.documentElement.classList.toggle('reduce-motion',getState().preferences.reducedMotion);
 document.querySelector('#app').classList.toggle('in-game',route.name==='game');
 try{
  if(route.name==='home')cleanup=mountHome(main,ctx);
  else if(route.name==='catalog')cleanup=mountCatalog(main,route.params,ctx);
  else if(workflowRoutes.has(route.name))cleanup=mountWorkflow(main,route,ctx);
  else if(route.name==='game'){
   const game=games.find(g=>g.id===route.params.id);
   if(!game){navigate('catalog');return;}
   const requested=Number(route.params.duration);const duration=game.durations.includes(requested)?requested:game.durations[0];
   cleanup=mountGame(main,{gameId:game.id,duration},ctx);
  }else cleanup=mountPage(main,route,ctx);
 }catch(error){console.error('Page could not render',error);main.innerHTML=`<section class="empty-state"><h1>Let’s try that again</h1><p>This page could not open. Your saved practice progress is safe.</p><button class="button primary" id="recover-home">Back to Home</button></section>`;main.querySelector('button').addEventListener('click',()=>navigate('home'));}
 window.scrollTo({top:0,behavior:'instant'});main.focus({preventScroll:true});
 document.title=`${route.name==='home'?'Your next great game':route.name==='game'?games.find(g=>g.id===route.params.id)?.title:route.name.replaceAll('-',' ')} · Aurum Play`;
}
subscribe((state,previous)=>{
 document.querySelectorAll('.js-balance').forEach(el=>el.textContent=format(state.balance));
 document.documentElement.classList.toggle('reduce-motion',state.preferences.reducedMotion);
 document.documentElement.lang=state.preferences.language;
 if(state.preferences.language!==previous.preferences.language||state.previewSession.active!==previous.previewSession?.active||state.profile.name!==previous.profile.name){renderHeader();renderNav();}
});
window.addEventListener('hashchange',renderRoute);
document.querySelector('.skip-link').addEventListener('click',event=>{event.preventDefault();main.focus();});
window.addEventListener('beforeunload',()=>cleanup?.());
updateState(recoverInterruptedRounds);
setInterval(()=>{const now=Date.now();if(getState().history.some(row=>row.status==='pending'&&(!Number.isFinite(row.recoveryAfter)||row.recoveryAfter<=now)))updateState(state=>recoverInterruptedRounds(state,now));},5000);
renderRoute();
if(!isPersistent())toast('Storage is unavailable. Progress will last for this session.');
