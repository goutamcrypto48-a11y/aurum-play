// Independent account-settings adapter. No game balances, payments or privileged keys.
export const STAGING_ORIGIN = 'https://xjhikjtwxucpzewlferh.supabase.co';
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
  let session=null, generation=0;
  function clear(){session=null;generation++;}
  function requireSession(){if(!session || clock()>=session.expiresAt){clear();throw new Error('Sign in again to continue.');}return session;}
  async function request(path,{method='GET',body,token,prefer}={}){
    const headers={apikey:publishableKey,Accept:'application/json'};
    if(token)headers.Authorization='Bearer '+token;
    if(body!==undefined)headers['Content-Type']='application/json';
    if(prefer)headers.Prefer=prefer;
    let response;
    try{response=await fetcher(origin+path,{method,headers,body:body===undefined?undefined:JSON.stringify(body),credentials:'omit',cache:'no-store',redirect:'error',signal:AbortSignal.timeout(12000)});}catch{throw new Error('Account service unavailable. Please retry.');}
    if(response.status===401){throw Object.assign(new Error('Authentication failed or session expired.'),{status:401});}
    if(!response.ok){throw Object.assign(new Error(response.status===429?'Too many requests. Please try later.':'Account request could not be completed.'),{status:response.status});}
    if(response.status===204)return null;
    try{return await response.json();}catch{throw new Error('Invalid account service response.');}
  }
  async function signIn(email,password){
    clear();const attempt=generation;
    email=typeof email==='string'?email.trim():'';
    if(!email||email.length>254||!email.includes('@')||typeof password!=='string'||password.length<1||password.length>1024)throw new Error('Enter a valid email and password.');
    const data=await request('/auth/v1/token?grant_type=password',{method:'POST',body:{email,password}});
    if(!data || typeof data.access_token!=='string'||data.access_token.length>8192||!Number.isFinite(data.expires_in)||data.expires_in<=0)throw new Error('Invalid authentication response.');
    const user=await request('/auth/v1/user',{token:data.access_token});
    if(attempt!==generation)throw new Error('Sign-in cancelled.');
    if(!user||!uuid.test(user.id)||user.is_anonymous!==false||!user.email_confirmed_at)throw new Error('A verified, non-anonymous account is required.');
    session={token:data.access_token,userId:user.id,expiresAt:clock()+Math.min(data.expires_in,3600)*1000};
    return {id:user.id};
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
  async function signOut(){const old=session;clear();if(old)await request('/auth/v1/logout?scope=local',{method:'POST',token:old.token});}
  return Object.freeze({signIn,readProfile,saveProfile,roomAction,signOut,isSignedIn:()=>!!session&&clock()<session.expiresAt});
}
