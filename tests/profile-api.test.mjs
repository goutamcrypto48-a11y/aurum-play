import test from 'node:test';
import assert from 'node:assert/strict';
import {createProfileApi,normalizePreferences,STAGING_ORIGIN,PUBLIC_ORIGIN,emailRedirectOrigin} from '../account-staging/profile-api.mjs';
const uid='6b729dd2-ea61-4ea7-9951-a2960ac4f5e9', other='d07f2f0e-5256-402a-a65a-47276f156747';
const key='sb_publishable_mock_only_0123456789';
const prefs={display_name:'Player One',locale:'en',reduced_motion:false,sound_enabled:true};
const auth={access_token:'mock-access-token',expires_in:3600,refresh_token:'never-store'};
const verified={id:uid,is_anonymous:false,email_confirmed_at:'2026-12-12T00:00:00Z'};
const row={user_id:uid,...prefs,created_at:'2026-12-12T00:00:00Z'};
function mock(steps){const calls=[];let now=0;const fetcher=async(url,init)=>{calls.push({url,...init});assert.ok(steps.length,'unexpected request');const [status,data]=steps.shift();return new Response(status===204?null:JSON.stringify(data),{status,headers:{'Content-Type':'application/json'}});};const api=createProfileApi({publishableKey:key,fetcher,clock:()=>now});return{api,calls,steps,expire:()=>now=3600001};}
test('rejects foreign project and privileged key',()=>{assert.throws(()=>createProfileApi({origin:'https://example.org',publishableKey:key}));assert.throws(()=>createProfileApi({publishableKey:'sb_secret_never_allowed'}));});
test('validates and allowlists preference fields',()=>{assert.deepEqual(normalizePreferences({...prefs,display_name:' Player One ',user_id:other,role:'admin',balance:999}),prefs);assert.throws(()=>normalizePreferences({...prefs,locale:'xx'}));assert.throws(()=>normalizePreferences({...prefs,display_name:'A'}));});
test('requires sign-in before profile access',async()=>{const {api,calls}=mock([]);await assert.rejects(api.readProfile(),/Sign in again/);assert.equal(calls.length,0);});
test('verified sign-in; inserts own profile and excludes unauthorized fields',async()=>{const {api,calls,steps}=mock([[200,auth],[200,verified],[200,[]],[201,[row]]]);assert.deepEqual(await api.signIn('test@example.invalid','mock-password'),{id:uid});assert.deepEqual(await api.saveProfile({...prefs,user_id:other,role:'admin',balance:999}),row);assert.equal(calls[0].url,STAGING_ORIGIN+'/auth/v1/token?grant_type=password');assert.equal(calls[0].headers.Authorization,undefined);assert.equal(calls[1].headers.Authorization,'Bearer mock-access-token');assert.deepEqual(JSON.parse(calls[3].body),{user_id:uid,...prefs});assert.equal(calls[3].redirect,'error');assert.equal(steps.length,0);});
test('updates existing profile without rewriting identity',async()=>{const {api,calls}=mock([[200,auth],[200,verified],[200,[row]],[200,[row]]]);await api.signIn('test@example.invalid','mock-password');await api.saveProfile({...prefs,user_id:other});assert.equal(calls[3].method,'PATCH');assert.ok(calls[3].url.includes('user_id=eq.'+uid));assert.deepEqual(JSON.parse(calls[3].body),prefs);});
test('recovers from duplicate insert race',async()=>{const {api,calls}=mock([[200,auth],[200,verified],[200,[]],[409,{}],[200,[row]]]);await api.signIn('test@example.invalid','mock-password');assert.deepEqual(await api.saveProfile(prefs),row);assert.equal(calls[4].method,'PATCH');});
test('rejects anonymous and unverified users',async()=>{for(const user of [{...verified,is_anonymous:true},{...verified,email_confirmed_at:null}]){const {api}=mock([[200,auth],[200,user]]);await assert.rejects(api.signIn('test@example.invalid','mock-password'),/verified/);assert.equal(api.isSignedIn(),false);}});
test('rejects wrong-user or empty update response',async()=>{for(const rows of [[{...row,user_id:other}],[]]){const {api}=mock([[200,auth],[200,verified],[200,[row]],[200,rows]]);await api.signIn('test@example.invalid','mock-password');await assert.rejects(api.saveProfile(prefs),/Invalid profile response/);}});
test('server 401 and expiry clear local session',async()=>{const a=mock([[200,auth],[200,verified],[401,{}]]);await a.api.signIn('test@example.invalid','mock-password');await assert.rejects(a.api.readProfile(),/expired/);assert.equal(a.api.isSignedIn(),false);const b=mock([[200,auth],[200,verified]]);await b.api.signIn('test@example.invalid','mock-password');b.expire();await assert.rejects(b.api.readProfile(),/Sign in again/);assert.equal(b.calls.length,2);});
test('sign-out clears session even if network or server rejects logout',async()=>{const {api,calls}=mock([[200,auth],[200,verified],[500,{}]]);await api.signIn('test@example.invalid','mock-password');await assert.rejects(api.signOut());assert.equal(api.isSignedIn(),false);assert.equal(calls[2].url,STAGING_ORIGIN+'/auth/v1/logout?scope=local');await assert.rejects(api.readProfile(),/Sign in again/);});
const room={id:other,mark:'X',board:'.........',next_mark:'X',status:'waiting',winner:null,revision:0,expires_at:'2026-12-14T00:00:00Z',invite:uid};
test('online rooms require an authenticated verified session',async()=>{const {api,calls}=mock([]);await assert.rejects(api.roomAction('create'),/Sign in again/);assert.equal(calls.length,0);});
test('room creation and moves use fixed RPC, session token and revision',async()=>{const {api,calls}=mock([[200,auth],[200,verified],[200,room],[200,{...room,status:'active',board:'X........',next_mark:'O',revision:2,invite:null}]]);await api.signIn('test@example.invalid','mock-password');assert.deepEqual(await api.roomAction('create'),room);const moved=await api.roomAction('move',{roomId:other,cell:1,revision:1});assert.equal(moved.board,'X........');assert.equal(calls[3].url,STAGING_ORIGIN+'/rest/v1/rpc/practice_room_action');assert.equal(calls[3].headers.Authorization,'Bearer mock-access-token');assert.deepEqual(JSON.parse(calls[3].body),{p_action:'move',p_room_id:other,p_invite:null,p_cell:1,p_revision:1});});
test('invalid room commands are rejected without sending a request',async()=>{const {api,calls}=mock([]);for(const [action,args] of [['admin',{}],['join',{invite:'bad'}],['move',{roomId:other,cell:10,revision:0}],['cancel',{roomId:other,revision:-1}]])await assert.rejects(api.roomAction(action,args));assert.equal(calls.length,0);});
test('room adapter rejects malformed and wrong-room responses',async()=>{for(const data of [{...room,id:uid},{...room,board:'invalid!!'},{...room,invite:uid,status:'active'}]){const {api}=mock([[200,auth],[200,verified],[200,data]]);await api.signIn('test@example.invalid','mock-password');await assert.rejects(api.roomAction('get',{roomId:other}),/Invalid room response/);}});
test('registration requires explicit consent and recovery codes stay outside the player session',async()=>{
 const {api,calls}=mock([[200,{}],[200,{}],[200,auth],[200,{}],[204]]);
 await assert.rejects(api.register('example@example.invalid','secure fixture',false));assert.equal(calls.length,0);
 await api.register('example@example.invalid','secure fixture',true);
 await api.sendReset('example@example.invalid');
 await api.confirmCode('example@example.invalid','123456','new fixture secret');
 assert.equal(api.isSignedIn(),false);assert.equal(calls[3].method,'PUT');
 assert.ok(calls[4].url.endsWith('scope=global'));assert.equal(JSON.parse(calls[2].body).type,'recovery');
});
test('MFA challenge uses a new access token only after successful verification',async()=>{
 const {api,calls}=mock([[200,auth],[200,{...verified,factors:[{factor_type:'totp',status:'verified',id:uid}]}],[200,{id:other}],[200,{...auth,access_token:'upgraded'}],[200,{role:'finance'}]]);
 const login=await api.signIn('user@example.invalid','fixture');
 assert.equal(login.factor,uid);await api.verifyFactor(uid,'123456');
 await api.hub('read',{},other,'staff');
 assert.equal(calls.at(-1).headers.Authorization,'Bearer upgraded');
 assert.ok(calls.at(-1).url.endsWith('/staff_hub'));
 await assert.rejects(api.hub('read',{},other,'unknown'));
});
test('hub fixes the endpoint and does not authorize malformed responses',async()=>{
 const {api,calls}=mock([[200,auth],[200,verified],[200,{player:{code:uid}}],[200,{role:'owner'}],[200,{controlled:false}]]);
 await api.signIn('user@example.invalid','fixture');
 await api.hub('read',{},uid);
 assert.deepEqual(JSON.parse(calls.at(-1).body),{act:'read',p:{},k:uid});
 const prior=calls.length;
 await assert.rejects(api.hub('topup',{amount:10000},uid),/Invalid command/);
 await assert.rejects(api.hub('convert',{amount:10000},uid),/Invalid command/);
 await assert.rejects(api.hub('read',{},uid,'demo'),/Invalid command/);
 assert.equal(calls.length,prior);
 await assert.rejects(api.hub('read',{},uid,'staff'));
 await assert.rejects(api.hub('read',{},uid,'demo'));
});

test('skill entitlement adapter has no gateway sync or credit-issuing command',async()=>{
 const value={player:{code:uid,coins:0},store_enabled:false};
 const {api,calls}=mock([[200,auth],[200,verified],[200,value],[200,{...value,store_enabled:true}]]);
 await api.signIn('user@example.invalid','fixture');
 assert.deepEqual(await api.hub('read',{},uid,'store'),value);assert.ok(calls.at(-1).url.endsWith('/practice_store'));
 const prior=calls.length;
 for(const act of ['sync','purchase','credit','topup','convert'])await assert.rejects(api.hub(act,{},uid,'store'),/Invalid command/);
 assert.equal(calls.length,prior);
 await assert.rejects(api.hub('read',{},uid,'store'),/Invalid service response/);
});
test('a revoked player or staff workspace clears that session on a denied read',async()=>{
 for(const scope of ['player','staff']){
  const {api}=mock([[200,auth],[200,verified],[403,{}]]);
  await api.signIn('test@example.invalid','mock-password');
  await assert.rejects(api.hub('read',{},uid,scope),e=>e.status===403);
  assert.equal(api.isSignedIn(),false);
 }
});
test('an unrelated role restriction does not invalidate a player session',async()=>{
 const {api}=mock([[200,auth],[200,verified],[403,{}]]);
 await api.signIn('test@example.invalid','mock-password');
 await assert.rejects(api.hub('review',{},uid,'club'),e=>e.status===403);
 assert.equal(api.isSignedIn(),true);
});
test('no player or staff client command can submit a receipt, approve, synchronize or refund',async()=>{
 const {api,calls}=mock([[200,auth],[200,verified]]);
 await api.signIn('test@example.invalid','mock-password');
 for(const scope of ['payments','store','review']){
  for(const action of ['approve','sync','post','submit','order','refund','credit','purchase','settle','reconcile','reverse']){
   await assert.rejects(api.hub(action,{},uid,scope),/Invalid command/);
  }
 }
 assert.equal(calls.length,2);
});

test('native store refresh accepts the empty in-app destination and rejects a redirected wallet',async()=>{
 const value={player:{code:uid,coins:500},store_enabled:true,store_url:''};
 const {api}=mock([[200,auth],[200,verified],[200,value],[200,{...value,store_url:'https://example.invalid'}]]);
 await api.signIn('user@example.invalid','fixture');
 assert.deepEqual(await api.hub('read',{},uid,'store'),value);
 await assert.rejects(api.hub('read',{},uid,'store'),/Invalid service response/);
});

test('signup name is normalized without accepting any user-selected role',async()=>{
 const {api,calls}=mock([[200,{}]]);
 await assert.rejects(api.register('p@example.invalid','secure password',true,' '),/name/);
 assert.equal(calls.length,0);
 await api.register('p@example.invalid','secure password',true,'  Player One  ');
 assert.deepEqual(JSON.parse(calls[0].body),{email:'p@example.invalid',password:'secure password',data:{display_name:'Player One'}});
});
test('signup OTP signs in only after server identity verification',async()=>{
 const {api,calls}=mock([[200,auth],[200,{...verified,user_metadata:{display_name:'Player One',role:'super'}}]]);
 assert.deepEqual(await api.confirmCode('p@example.invalid','123456'),{id:uid});
 assert.equal(api.isSignedIn(),true);
 assert.deepEqual(api.initialPreferences(),prefs);
 assert.equal(calls.length,2);
 const unverified=mock([[200,auth],[200,{...verified,email_confirmed_at:null}]]);
 await assert.rejects(unverified.api.confirmCode('p@example.invalid','123456'),/verified/);
 assert.equal(unverified.api.isSignedIn(),false);
});
test('email callback origin permits only the public app or local QA',()=>{
 assert.equal(emailRedirectOrigin(PUBLIC_ORIGIN),'https://aurum-play.vercel.app');
 assert.equal(emailRedirectOrigin('http://127.0.0.1:8080'),'http://127.0.0.1:8080');
 assert.throws(()=>emailRedirectOrigin('https://aurum-play-preview.vercel.app'),/public Aurum Play/);
 assert.throws(()=>emailRedirectOrigin('https://evil.invalid'),/public Aurum Play/);
});

test('owner overview requires a signed-in session and rejects invalid responses',async()=>{
 const denied=mock([]);await assert.rejects(denied.api.ownerOverview(),/Sign in again/);
 const value={players:3,recently_active:1,completed_rounds:2,active_rooms:0,open_support:0,maintenance:false};
 const {api,calls}=mock([[200,auth],[200,verified],[200,value],[200,{...value,players:-1}],[403,{}]]);
 await api.signIn('test@example.invalid','fixture');
 assert.deepEqual(await api.ownerOverview(),value);
 assert.equal(calls[2].url,STAGING_ORIGIN+'/rest/v1/rpc/owner_practice_overview');
 assert.equal(calls[2].headers.Authorization,'Bearer mock-access-token');
 await assert.rejects(api.ownerOverview(),/Invalid owner overview/);
 await assert.rejects(api.ownerOverview());
});
