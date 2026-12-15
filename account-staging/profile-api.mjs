// Verified client. Only publishable configuration, in-memory sessions and fixed RPCs.
import {subscribe} from './live.mjs';
export const STAGING_ORIGIN = 'https://xjhikjtwxucpzewlferh.supabase.co';
export const PUBLIC_ORIGIN = 'https://aurum-play.vercel.app';
export const ADMIN_ORIGIN='https://aurum-play-admin.vercel.app';
export function emailRedirectOrigin(origin,kind='signup'){
  if(kind==='recover'&&origin===ADMIN_ORIGIN)return origin;
  if(origin===undefined)return null;
  if(origin===PUBLIC_ORIGIN||/^http:\/\/127\.0\.0\.1:\d+$/.test(origin))return origin;
  throw new Error('Open the public Aurum Play website to register or reset your password: '+PUBLIC_ORIGIN);
}
function signupPreferences(value){
  try{return normalizePreferences({display_name:value,locale:'en',reduced_motion:false,sound_enabled:true});}
  catch{return null;}
}
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const fields = 'user_id,display_name,locale,reduced_motion,sound_enabled,created_at';
export function normalizePreferences(value) {
  const display_name = typeof value?.display_name === 'string' ? value.display_name.trim() : '';
  if ([...display_name].length < 2 || [...display_name].length > 48 || /[\x00-\x1f\x7f]/.test(display_name)) throw new Error('Use a display name of 2–48 characters.');
  if (!['en','hi'].includes(value.locale) || typeof value.reduced_motion !== 'boolean' || typeof value.sound_enabled !== 'boolean') throw new Error('Invalid preferences.');
  return {display_name, locale:value.locale, reduced_motion:value.reduced_motion, sound_enabled:value.sound_enabled};
}
export function createProfileApi({origin=STAGING_ORIGIN, publishableKey, fetcher=globalThis.fetch, clock=Date.now}={}) {
  if(origin !== STAGING_ORIGIN || typeof publishableKey !== 'string' || !/^sb_publishable_[A-Za-z0-9_-]{16,}$/.test(publishableKey)) throw new Error('Configure the isolated staging project with its publishable key.');
  let session=null, generation=0,stop,offset=0;
  function clear(){stop?.();stop=null;session=null;recoverySession=null;generation++;}
  function requireSession(){if(!session || clock()>=session.expiresAt){clear();throw new Error('Sign in again to continue.');}return session;}
  async function request(path,{method='GET',body,token,prefer}={}){
    const headers={apikey:publishableKey,Accept:'application/json'};
    if(token)headers.Authorization='Bearer '+token;
    if(body!==undefined)headers['Content-Type']='application/json';
    if(prefer)headers.Prefer=prefer;
    let response;
    try{response=await fetcher(origin+path,{method,headers,body:body===undefined?undefined:JSON.stringify(body),credentials:'omit',cache:'no-store',redirect:'error',signal:AbortSignal.timeout(12000)});}catch{throw new Error('Account service unavailable. Please retry.');}
    const serverTime=Date.parse(response.headers?.get?.('date'));
    if(Number.isFinite(serverTime))offset=serverTime+500-clock();
    if(response.status===401){throw Object.assign(new Error('Authentication failed or session expired.'),{status:401});}
    if(!response.ok && response.status!==429 && path.endsWith('/verify')){
      throw new Error(path.includes('/factors/')?'Invalid or expired authenticator code. Try the current six digits.':'Invalid or expired email code. Use the latest code or request another email.');
    }
    if(!response.ok){throw Object.assign(new Error(response.status===429?'Too many requests. Please try later.':'Account request could not be completed.'),{status:response.status});}
    if(response.status===204)return null;
    try{return await response.json();}catch{throw new Error('Invalid account service response.');}
  }
  async function signIn(email,password){
    clear();const attempt=generation;
    email=typeof email==='string'?email.trim():'';
    if(!email||email.length>254||!email.includes('@')||typeof password!=='string'||password.length<1||password.length>1024)throw new Error('Enter a valid email and password.');
    const data=await request('/auth/v1/token?grant_type=password',{method:'POST',body:{email,password}});
    return adoptVerifiedSession(data,attempt);
  }
  async function adoptVerifiedSession(data,attempt){
    if(!data || typeof data.access_token!=='string'||data.access_token.length>8192||!Number.isFinite(data.expires_in)||data.expires_in<=0)throw new Error('Invalid authentication response.');
    const user=await request('/auth/v1/user',{token:data.access_token});
    if(attempt!==generation)throw new Error('Sign-in cancelled.');
    if(!user||!uuid.test(user.id)||user.is_anonymous!==false||!user.email_confirmed_at)throw new Error('A verified, non-anonymous account is required.');
    session={token:data.access_token,userId:user.id,expiresAt:clock()+Math.min(data.expires_in,3600)*1000,
      initialPreferences:signupPreferences(user.user_metadata?.display_name)};
    const factor=user.factors?.find(f=>f.factor_type==='totp'&&f.status==='verified');
    return factor?{id:user.id,factor:factor.id}:{id:user.id};
  }
  function profilePath(id){return '/rest/v1/practice_profiles?user_id=eq.'+encodeURIComponent(id)+'&select='+fields;}
  function assertCurrent(s){if(session!==s)throw new Error('Account session changed.');}
  function checkedRow(rows,id,allowEmpty=false){if(allowEmpty&&Array.isArray(rows)&&rows.length===0)return null;if(!Array.isArray(rows)||rows.length!==1||rows[0].user_id!==id)throw new Error('Invalid profile response.');const row=rows[0];return {user_id:id,...normalizePreferences(row),created_at:row.created_at};}
  async function authenticated(work){const s=requireSession();try{const result=await work(s);assertCurrent(s);return result;}catch(error){if(error.status===401&&session===s)clear();throw error;}}
  async function readProfile(){return authenticated(async s=>checkedRow(await request(profilePath(s.userId),{token:s.token}),s.userId,true));}
  async function saveProfile(value){const body=normalizePreferences(value);return authenticated(async s=>{
    const current=checkedRow(await request(profilePath(s.userId),{token:s.token}),s.userId,true);assertCurrent(s);
    const patch=()=>request(profilePath(s.userId),{method:'PATCH',body,token:s.token,prefer:'return=representation'});
    let rows;
    if(current)rows=await patch();else{
      try{rows=await request('/rest/v1/practice_profiles?select='+fields,{method:'POST',body:{user_id:s.userId,...body},token:s.token,prefer:'return=representation'});}
      catch(error){if(error.status!==409)throw error;assertCurrent(s);rows=await patch();}
    }
    return checkedRow(rows,s.userId);
  });}
  async function roomAction(action,{roomId=null,invite=null,cell=null,revision=null}={}){
    if(!['create','join','get','move','cancel'].includes(action))throw new Error('Invalid room action.');
    if(action==='join'&&!uuid.test(invite||''))throw new Error('Enter a valid invitation code.');
    if(['get','move','cancel'].includes(action)&&!uuid.test(roomId||''))throw new Error('Invalid room ID.');
    if(['move','cancel'].includes(action)&&(!Number.isSafeInteger(revision)||revision<0))throw new Error('Refresh the room first.');
    if(action==='move'&&(!Number.isInteger(cell)||cell<1||cell>9))throw new Error('Invalid cell.');
    const body={p_action:action,p_room_id:roomId,p_invite:invite,p_cell:cell,p_revision:revision};
    return authenticated(async s=>{
      const r=await request('/rest/v1/rpc/practice_room_action',{method:'POST',body,token:s.token});
      if(!r||!uuid.test(r.id||'')||(roomId&&r.id!==roomId)||!['X','O'].includes(r.mark)||!['X','O'].includes(r.next_mark)||!['waiting','active','finished','cancelled'].includes(r.status)||typeof r.board!=='string'||!/^[.XO]{9}$/.test(r.board)||!Number.isSafeInteger(r.revision)||r.revision<0||![null,'X','O','draw'].includes(r.winner)||!Number.isFinite(Date.parse(r.expires_at))||(r.invite!==null&&(!uuid.test(r.invite||'')||r.mark!=='X'||r.status!=='waiting')))throw new Error('Invalid room response.');
      return {id:r.id,mark:r.mark,board:r.board,next_mark:r.next_mark,status:r.status,winner:r.winner,revision:r.revision,expires_at:r.expires_at,invite:r.invite};
    });
  }
  function address(email){
    if(typeof email!=='string'||email.length>254||!/^\S+@\S+\.\S+$/.test(email.trim()))throw new Error('Enter a valid email.');
    return email.trim();
  }
  function passwordCheck(value){
    if(typeof value!=='string'||value.length<12||value.length>128)throw new Error('Use 12–128 characters for the new password.');
    return value;
  }
  function otp(value){
    if(!/^\d{6,10}$/.test(value))throw new Error('Enter the code from your email or authenticator.');
    return value;
  }
  // One in-flight email link per browser profile. No session, password or address on disk.
  const proofKey='aurum.email-proof.v1';
  let recoverySession=null;
  const base64url=bytes=>btoa(String.fromCharCode(...bytes)).replaceAll('+','-').replaceAll('/','_').replaceAll('=','');
  function forgetProof(){try{globalThis.localStorage?.removeItem(proofKey);}catch{}}
  function pendingProof(){
    let proof;
    try{proof=JSON.parse(globalThis.localStorage?.getItem(proofKey)||'null');}catch{}
    if(!proof||!['signup','recover'].includes(proof.kind)||!/^[a-zA-Z0-9_-]{43}$/.test(proof.verifier)||
       !Number.isSafeInteger(proof.until)||proof.until<=clock()){forgetProof();return null;}
    return proof;
  }
  async function emailRequest(kind,body){
    const origin=emailRedirectOrigin(globalThis.location?.origin,kind);
    const path='/auth/v1/'+kind;
    if(!origin){
      return request(path,{method:'POST',body});
    }
    const verifier=base64url(crypto.getRandomValues(new Uint8Array(32)));
    const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(verifier));
    const code_challenge=base64url(new Uint8Array(digest));
    try{localStorage.setItem(proofKey,JSON.stringify({kind,verifier,until:clock()+3600000}));}
    catch{throw new Error('Allow this site to store the temporary email verification proof.');}
    return request(path+'?redirect_to='+encodeURIComponent(origin+'/'),{
      method:'POST',body:{...body,code_challenge,code_challenge_method:'s256'}
    });
  }
  async function exchangeEmailLink(code){
    clear();
    const proof=pendingProof(),attempt=generation;
    if(!proof||(globalThis.location?.origin===ADMIN_ORIGIN&&proof.kind!=='recover')||typeof code!=='string'||!/^[-_a-zA-Z0-9.]{16,512}$/.test(code))
      throw new Error('Open the latest email link in the browser where you requested it.');
    const result=await request('/auth/v1/token?grant_type=pkce',{method:'POST',body:{auth_code:code,code_verifier:proof.verifier}});
    if(pendingProof()?.verifier!==proof.verifier||generation!==attempt)throw new Error('Email request changed.');
    forgetProof();
    const token=result?.access_token;
    if(typeof token!=='string'||!token||!Number.isFinite(result.expires_in)||result.expires_in<=0)
      throw new Error('Invalid email verification response.');
    if(proof.kind==='recover'){
      recoverySession={token,until:clock()+Math.min(600,result.expires_in)*1000};
      return 'recover';
    }
    await request('/auth/v1/logout?scope=local',{method:'POST',token});
    return 'signup';
  }
  // Recovery credentials never enter the player or staff session.
  async function beginRecoveryCode(email,code){
    clear();
    const attempt=generation;
    const result=await request('/auth/v1/verify',{method:'POST',body:{email:address(email),token:otp(code),type:'recovery'}});
    if(generation!==attempt||typeof result?.access_token!=='string'||!result.access_token||
      !Number.isFinite(result.expires_in)||result.expires_in<=0)throw new Error('Request another recovery code.');
    forgetProof();
    recoverySession={token:result.access_token,until:clock()+Math.min(600,result.expires_in)*1000};
  }
  function currentRecovery(){
    if(!recoverySession||recoverySession.until<=clock()){
      recoverySession=null;throw new Error('Recovery expired. Request a new email.');
    }
    return recoverySession;
  }
  async function prepareRecovery(){
    const pending=currentRecovery();
    const user=await request('/auth/v1/user',{token:pending.token});
    if(pending!==currentRecovery()||!user?.email_confirmed_at||user.is_anonymous!==false||!uuid.test(user.id))
      throw new Error('Verified account required.');
    const verified=(user.factors||[]).filter(f=>f.status==='verified');
    const factor=verified.find(f=>f.factor_type==='totp');
    if(verified.length&&!uuid.test(factor?.id))throw new Error('An authenticator is required for recovery.');
    pending.factor=factor?.id;
    pending.ready=true;
    return !!pending.factor;
  }
  async function finishRecovery(password,authenticatorCode){
    passwordCheck(password);
    if(!recoverySession||recoverySession.until<=clock()){
      recoverySession=null;throw new Error('Reset link expired. Request a new email.');
    }
    const pending=currentRecovery();
    if(!pending.ready)await prepareRecovery();
    let token=pending.token;
    if(pending.factor){
      const result=await challenge(pending,pending.factor,authenticatorCode,()=>{
        if(currentRecovery()!==pending)throw new Error('Recovery cancelled.');
      });
      token=result.access_token;
    }
    if(currentRecovery()!==pending)throw new Error('Recovery cancelled.');
    recoverySession=null;
    try{await request('/auth/v1/user',{method:'PUT',token,body:{password}});}
    finally{await request('/auth/v1/logout?scope=global',{method:'POST',token});}
  }
  async function register(email,password,accepted,displayName){
    if(accepted!==true)throw new Error('Read and accept the practice terms and privacy notice.');
    const prefs=displayName===undefined?null:signupPreferences(displayName);
    if(displayName!==undefined&&!prefs)throw new Error('Use a name of 2–48 characters.');
    clear();
    await emailRequest('signup',{email:address(email),password:passwordCheck(password),...(prefs?{data:{display_name:prefs.display_name}}:{})});
  }
  async function sendReset(email){
    clear();
    await emailRequest('recover',{email:address(email)});
  }
  async function confirmCode(email,code,password){
    clear();
    const recovery=password!==undefined,attempt=generation;
    if(recovery)passwordCheck(password);
    const data=await request('/auth/v1/verify',{method:'POST',body:{email:address(email),token:otp(code),type:recovery?'recovery':'signup'}});
    const token=data?.access_token;
    if(typeof token!=='string'||!token)throw new Error('Cannot verify the code.');
    forgetProof();
    if(!recovery)return adoptVerifiedSession(data,attempt);
    try{await request('/auth/v1/user',{method:'PUT',token,body:{password}});}
    finally{await request('/auth/v1/logout?scope=global',{method:'POST',token});}
  }
  async function enroll(){
    return authenticated(async s=>{
      const data=await request('/auth/v1/factors',{method:'POST',token:s.token,body:{factor_type:'totp',issuer:'Aurum Play',friendly_name:'Aurum '+crypto.randomUUID().slice(0,6)}});
      if(!uuid.test(data?.id)||!data?.totp?.secret)throw new Error('Unable to enroll this authenticator.');
      return {id:data.id,secret:data.totp.secret};
    });
  }
  async function verifyFactor(id,code){
    if(!uuid.test(id)||!/^\d{6}$/.test(code))throw new Error('Enter your six-digit authenticator code.');
    return authenticated(async s=>{
      const data=await challenge(s,id,code,()=>assertCurrent(s));
      s.token=data.access_token;s.expiresAt=clock()+Math.min(data.expires_in,3600)*1000;
    });
  }
  async function challenge(s,id,code,check){
    if(!uuid.test(id)||!/^\d{6}$/.test(code))throw new Error('Enter your six-digit authenticator code.');
    const path='/auth/v1/factors/'+id;
    const c=await request(path+'/challenge',{method:'POST',token:s.token,body:{}});
    check();
    if(!uuid.test(c?.id))throw new Error('Invalid challenge.');
    const data=await request(path+'/verify',{method:'POST',token:s.token,body:{challenge_id:c.id,code}});
    check();
    if(typeof data?.access_token!=='string'||!data.access_token||!Number.isFinite(data.expires_in)||data.expires_in<=0)throw new Error('Verification failed.');
    return data;
  }
  async function hub(action='read',payload={},key=crypto.randomUUID(),scope='player'){
    const path=new Map([['audit','review_coin_purchase'],['upi','practice_upi'],['utr','practice_utr_inquiry'],['oversight','staff_review'],['directory','staff_access'],['payments','practice_payments'],['refund','practice_refunds'],['club','practice_club'],['player','practice_hub'],['staff','staff_hub'],['cup','practice_cup'],['center','practice_center'],['challenge','practice_challenge'],['store','practice_store'],['review','staff_store_report']]).get(scope);
    if(!path||(scope==='audit'&&!['confirm','reject','revoke'].includes(action))||(scope==='upi'&&!['read','open','submit','cancel'].includes(action))||(scope==='utr'&&!['submit','read','matched','not_found'].includes(action))||(scope==='oversight'&&!['games','hold','release'].includes(action))||(scope==='directory'&&!['read','assign'].includes(action))||(scope==='payments'&&action!=='read')||(scope==='refund'&&(!['request','review'].includes(action)||!uuid.test(payload?.id)||typeof payload.reason!=='string'||payload.reason.trim().length<5||payload.reason.trim().length>220||/[0-9]{12}/.test(payload.reason)||(action==='request'&&Object.keys(payload).some(k=>!['id','reason'].includes(k)))||(action==='review'&&(!['reviewing','declined'].includes(payload.status)||Object.keys(payload).some(k=>!['id','reason','status'].includes(k))))))||(scope==='club'&&!['read','save','reset','review'].includes(action))||(scope==='review'&&action!=='read')||(scope==='store'&&!['read','start_skill','finish_skill'].includes(action)&&!(action==='sync'&&uuid.test(payload?.player)&&Object.keys(payload).length===1))||(scope==='player'&&['topup','convert'].includes(action))||!uuid.test(key)||!/^[_a-z]{1,24}$/.test(action))throw new Error('Invalid command.');
    return authenticated(async s=>{
      let r;
      try{r=await request('/rest/v1/rpc/'+path,{method:'POST',token:s.token,body:{act:action,k:key,p:scope==='club'&&action!=='review'?{...payload,trail:2}:payload}});}
      catch(e){
        // A refused primary workspace read invalidates the visible account, even for a still-unexpired token.
        if(e.status===403&&action==='read'&&['player','staff'].includes(scope)&&session===s)clear();
        throw e;
      }
      if(!r||typeof r!=='object'||(scope==='audit'&&(r.id!==payload.id||r.state!==({confirm:'approved',reject:'rejected',revoke:'reversed'})[action]||!Number.isSafeInteger(r.change)))||
        (scope==='refund'&&(r.id!==payload.id||!['requested','reviewing','declined','refund_recorded'].includes(r.status)))||
        (scope==='store'&&action==='sync'&&r.player?.code!==payload.player)||(scope==='player'&&!r.needsAcceptance&&!uuid.test(r.player?.code))||
        (scope==='oversight'&&(action==='games'?
          (r.code!==payload.code||!Array.isArray(r.rounds)||r.rounds.length>26||!Array.isArray(r.rooms)||r.rooms.length>30||
           !Array.isArray(r.puzzles)||r.puzzles.length>24||!Array.isArray(r.cups)||r.cups.length>30):
          (r.order_id!==payload.order_id||typeof r.held!=='boolean'||!Number.isSafeInteger(r.revision))))||
        (scope==='utr'&&(action==='read'?
          (typeof r.staff!=='boolean'||!Array.isArray(r.rows)||r.rows.length>26||r.rows.some(x=>
            !uuid.test(x.id)||!Number.isFinite(Date.parse(x.at))||!/^[0-9]{4}$/.test(x.ending)||
            !['pending','matched','not_found'].includes(x.result)||(r.staff?!uuid.test(x.player):x.player!==null))):
          (!uuid.test(r.id)||(action==='submit'?r.ending!==payload.utr.slice(-4):r.id!==payload.id||r.result!==action))))||
        (scope==='directory'&&(!Array.isArray(r.members)||r.members.some(x=>!uuid.test(x.id)||!Number.isInteger(x.revision)||!['support','finance','moderator','super'].includes(x.role)||typeof x.active!=='boolean'||typeof x.mfa!=='boolean')))||
        (scope==='club'&&(action==='review'?(!Array.isArray(r.flags)||!Array.isArray(r.summary)):
          (!Array.isArray(r.levels)||r.levels.length!==24||new Set(r.levels.map(l=>l.game+'-'+l.level)).size!==24||r.levels.some(l=>!['slide','sokoban','maze-escape','nonogram','sudoku','word-search','jigsaw','crossword'].includes(l.game)||
          ![1,2,3].includes(l.level)||!Number.isInteger(l.width)||l.width<3||l.width>9||typeof l.board!=='string'||l.board.length!==l.width*l.width||
          !Number.isSafeInteger(l.moves)||!Number.isSafeInteger(l.revision)||![l.rank,l.best].every(v=>v===null||Number.isSafeInteger(v))))))||
        (scope==='review'&&(r.enabled!==false||!Array.isArray(r.rows)||r.rows.length>26||r.rows.some(e=>!uuid.test(e.id)||!uuid.test(e.code)||!uuid.test(e.settlement_id)||!Number.isSafeInteger(e.coins)||!['purchase','reversal'].includes(e.kind))))||
        (scope==='store'&&(!uuid.test(r.player?.code)||!Number.isSafeInteger(r.player.coins)||r.player.coins<0||(r.store_enabled!==false&&!(r.store_enabled===true&&r.store_url===''))))||(scope==='staff'&&!['super','finance','moderator','support'].includes(r.role))||(scope==='challenge'&&(!('rooms' in r)||!('current' in r))))throw new Error('Invalid service response.');
      return r;
    });
  }
  const activity=()=>authenticated(async s=>{
    const result=await request('/rest/v1/rpc/practice_activity',{method:'POST',body:{},token:s.token});
    if(!Number.isSafeInteger(result?.streak)||!Array.isArray(result.sessions))throw new Error('Invalid activity response.');
    return result;
  });
  const signOutOthers=()=>authenticated(s=>request('/auth/v1/logout?scope=others',{method:'POST',token:s.token}));
  async function signOut(){const old=session;clear();if(old)await request('/auth/v1/logout?scope=local',{method:'POST',token:old.token});}
  pendingProof();
  const staffEligible=()=>authenticated(s=>request('/rest/v1/rpc/practice_staff_eligible',{method:'POST',body:{},token:s.token}));
  const ownerOverview=()=>authenticated(async s=>{
    const value=await request('/rest/v1/rpc/owner_practice_overview',{method:'POST',body:{},token:s.token});
    const fields=['players','recently_active','completed_rounds','active_rooms','open_support'];
    if(!value||typeof value!=='object'||!fields.every(k=>Number.isSafeInteger(value[k])&&value[k]>=0)||typeof value.maintenance!=='boolean')throw new Error('Invalid owner overview.');
    return Object.fromEntries([...fields,'maintenance'].map(k=>[k,value[k]]));
  });
  function live(refresh,status){
    const s=requireSession();stop?.();
    if(typeof WebSocket!=='function')return;
    stop=subscribe({origin,publishableKey,...s},()=>{if(session===s)refresh();},status);
  }
  return Object.freeze({serverTime:()=>clock()+offset,initialPreferences:()=>requireSession().initialPreferences,staffEligible,ownerOverview,live,exchangeEmailLink,beginRecoveryCode,prepareRecovery,cancelRecovery:()=>{recoverySession=null;},finishRecovery,register,sendReset,confirmCode,enroll,verifyFactor,signOutOthers,activity,hub,signIn,readProfile,saveProfile,roomAction,signOut,isSignedIn:()=>!!session&&clock()<session.expiresAt});
}
