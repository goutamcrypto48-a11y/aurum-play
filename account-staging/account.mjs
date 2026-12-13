import {createProfileApi} from './profile-api.mjs';
const login=document.querySelector('#login'),profile=document.querySelector('#profile');
const title=document.querySelector('#screen-title'),note=document.querySelector('#configuration-note'),status=document.querySelector('#status');
let api,busy=false;
function message(text,error=false){status.textContent=text;status.dataset.error=String(error);}
function screen(signedIn){login.hidden=signedIn;profile.hidden=!signedIn;title.textContent=signedIn?'Your preferences':'Sign in';if(!signedIn)login.reset();roomScreen(signedIn);}
function fill(row){profile.reset();profile.elements.display_name.value=row?.display_name||'';profile.elements.locale.value=row?.locale||'en';profile.elements.reduced_motion.checked=row?.reduced_motion??false;profile.elements.sound_enabled.checked=row?.sound_enabled??true;}
async function run(work){if(busy||!api)return;busy=true;document.querySelectorAll('form button').forEach(button=>button.disabled=true);message('Working…');try{await work();}catch(error){if(!api.isSignedIn())screen(false);message(error.message||'Request failed.',true);}finally{busy=false;document.querySelectorAll('form button').forEach(button=>button.disabled=false);}}
login.addEventListener('submit',event=>{event.preventDefault();run(async()=>{const values=new FormData(login);const email=String(values.get('email')),password=String(values.get('password'));login.elements.password.value='';await api.signIn(email,password);login.reset();fill(null);screen(true);fill(await api.readProfile());message('Signed in. Your account preferences are separate from practice credits.');});});
profile.addEventListener('submit',event=>{event.preventDefault();run(async()=>{const data=new FormData(profile);const row=await api.saveProfile({display_name:String(data.get('display_name')),locale:String(data.get('locale')),reduced_motion:data.has('reduced_motion'),sound_enabled:data.has('sound_enabled')});fill(row);message('Preferences saved.');});});
document.querySelector('#signout').addEventListener('click',()=>run(async()=>{try{await api.signOut();message('Signed out.');}catch{message('Local session cleared; remote logout could not be confirmed.',true);}finally{profile.reset();screen(false);}}));
const roomPanel=document.querySelector('#online-room'),roomDetail=document.querySelector('#room-detail'),roomBoard=document.querySelector('#room-board'),roomError=document.querySelector('#room-error');
let room=null,roomBusy=false,roomEpoch=0;
function roomScreen(signedIn){roomPanel.hidden=!signedIn;if(!signedIn){room=null;roomEpoch++;roomPanel.querySelectorAll('form').forEach(form=>form.reset());roomError.textContent='';renderRoom();}}
function renderRoom(){
  roomDetail.hidden=!room;roomPanel.querySelectorAll('button,input').forEach(el=>el.disabled=roomBusy);
  if(!room){roomBoard.replaceChildren();return;}
  const open=['waiting','active'].includes(room.status),turn=room.status==='active'&&room.mark===room.next_mark;
  document.querySelector('#room-id').textContent='Room ID: '+room.id;
  document.querySelector('#room-invite').textContent=room.invite?'Invitation code: '+room.invite:'';
  document.querySelector('#room-state').textContent=room.status==='waiting'?'Waiting for your friend. You are X.':room.status==='active'?(turn?'Your turn ('+room.mark+')':'Friend’s turn. You are '+room.mark):room.status==='finished'?(room.winner==='draw'?'Draw.':room.winner===room.mark?'You won.':'Your friend won.'):'Room closed.';
  document.querySelector('#room-cancel').disabled=roomBusy||!open;
  roomBoard.replaceChildren(...Array.from(room.board,(mark,index)=>{const b=document.createElement('button');b.type='button';b.textContent=mark==='.'?'—':mark;b.setAttribute('aria-label','Cell '+(index+1)+(mark==='.'?', empty':', '+mark));b.disabled=roomBusy||!turn||mark!=='.';b.addEventListener('click',()=>roomRun('move',{roomId:room.id,cell:index+1,revision:room.revision}));return b;}));
}
async function roomRun(action,args={},quiet=false){
  if(roomBusy||!api?.isSignedIn())return;
  const epoch=roomEpoch;roomBusy=true;roomError.textContent='';renderRoom();
  try{const next=await api.roomAction(action,args);if(epoch===roomEpoch&&api.isSignedIn()){room=next;}}
  catch(error){if(epoch===roomEpoch){if(!api.isSignedIn())screen(false);else if(!quiet)roomError.textContent=error.message+' Refresh before retrying.';}}
  finally{roomBusy=false;if(epoch===roomEpoch)renderRoom();}
}
document.querySelector('#room-create').addEventListener('click',()=>roomRun('create'));
for(const [id,action,field] of [['room-join','join','invite'],['room-reopen','get','roomId']])document.querySelector('#'+id).addEventListener('submit',event=>{event.preventDefault();const form=event.currentTarget;roomRun(action,{[field]:String(new FormData(form).get(field)).trim()});});
document.querySelector('#room-refresh').addEventListener('click',()=>room&&roomRun('get',{roomId:room.id}));
document.querySelector('#room-cancel').addEventListener('click',()=>room&&roomRun('cancel',{roomId:room.id,revision:room.revision}));
setInterval(()=>{if(!document.hidden&&room&&['waiting','active'].includes(room.status)&&!roomBusy&&!busy)roomRun('get',{roomId:room.id},true);},5000);
try{const response=await fetch('/config.json',{cache:'no-store',redirect:'error'});if(!response.ok)throw new Error('Staging configuration unavailable.');const config=await response.json();api=createProfileApi(config);note.hidden=true;screen(false);}catch{note.textContent='Not configured. Start the local server with the new staging project publishable key. No credentials are collected until configured.';}
