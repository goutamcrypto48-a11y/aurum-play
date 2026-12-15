import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID,randomBytes} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {ADMIN_ORIGIN,createProfileApi,emailRedirectOrigin} from '../account-staging/profile-api.mjs';
import {matrix} from '../account-staging/upi-qr.mjs';
import {orderFor,settings,packets} from '../qa/payment-fixture.mjs';
import {createGamecoinReconciler} from '../server/gamecoin-review.mjs';
const factor=randomUUID(), email='staff@example.invalid';
const account={id:randomUUID(),is_anonymous:false,email_confirmed_at:new Date().toISOString(),
  factors:[{factor_type:'totp',status:'verified',id:factor}]};
const verified={access_token:'recovery-only',expires_in:3600};
function fixture(results){
  const calls=[];
  const api=createProfileApi({publishableKey:'sb_publishable_fixture_only_123456789',fetcher:async(url,init)=>{
    calls.push({url,...init});const [status,body]=results.shift();
    return new Response(status===204?null:JSON.stringify(body),{status});
  }});
  return {api,calls};
}
test('only the production admin origin can additionally request recovery',()=>{
  assert.equal(emailRedirectOrigin(ADMIN_ORIGIN,'recover'),ADMIN_ORIGIN);
  assert.throws(()=>emailRedirectOrigin(ADMIN_ORIGIN,'signup'));
  assert.throws(()=>emailRedirectOrigin(ADMIN_ORIGIN+'.example.invalid','recover'));
});
test('recovery with TOTP cannot change the password before verification or become a dashboard session',async()=>{
  const {api,calls}=fixture([[200,verified],[200,account],[200,{id:randomUUID()}],[200,{access_token:'verified-reset',expires_in:900}],[200,{}],[204]]);
  await api.beginRecoveryCode(email,'01234567');
  assert.equal(JSON.parse(calls[0].body).type,'recovery');
  assert.equal(await api.prepareRecovery(),true);
  await assert.rejects(api.finishRecovery('test password 1','12'),/six-digit/);
  assert.equal(calls.length,2);
  assert.equal(api.isSignedIn(),false);
  await api.finishRecovery('test password 1','123456');
  assert.ok(calls[2].url.endsWith('/'+factor+'/challenge'));
  assert.equal(calls[4].method,'PUT');
  assert.equal(calls[4].headers.Authorization,'Bearer verified-reset');
  assert.match(calls[5].url,/scope=global/);
  assert.equal(api.isSignedIn(),false);
  await assert.rejects(api.finishRecovery('test password 2'));
});
test('rejected authenticator code does not write a password',async()=>{
  const {api,calls}=fixture([[200,verified],[200,account],[200,{id:randomUUID()}],[422,{}]]);
  await api.beginRecoveryCode(email,'123456');
  await api.prepareRecovery();
  await assert.rejects(api.finishRecovery('test password 1','123456'),/authenticator code/);
  assert.equal(calls.some(c=>c.method==='PUT'),false);
  api.cancelRecovery();
  await assert.rejects(api.finishRecovery('test password 1'));
});
test('player without enrolled factors can finish email recovery',async()=>{
  const {api,calls}=fixture([[200,verified],[200,{...account,factors:[]}],[200,{}],[204]]);
  await api.beginRecoveryCode(email,'012345');
  assert.equal(await api.prepareRecovery(),false);
  await api.finishRecovery('test password 1');
  assert.equal(calls[2].method,'PUT');
  assert.equal(api.isSignedIn(),false);
});
test('authenticator setup codes render locally',()=>{
  const qr=matrix('otpauth://totp/Aurum%20Play:Staff-test?secret=JBSWY3DPEHPK3PXP&issuer=Aurum%20Play&digits=6&period=30');
  assert.equal(qr.data.length,qr.size**2);
  assert.ok(qr.size>20);
});
test('both mail templates have numeric codes and no action URLs',()=>{
  for(const name of ['confirmation','recovery']){
    const html=readFileSync(new URL('../supabase/templates/'+name+'.html',import.meta.url),'utf8');
    assert.match(html,/{{\s*\.Token\s*}}/);
    assert.doesNotMatch(html,/ConfirmationURL|href=|TokenHash/);
  }
});
test('GameCoin legacy feed, missing bank evidence and mismatched amount cannot post credit',async()=>{
  for(const mode of ['feed','missing','amount']){
    const order=orderFor(randomUUID()), [receipt,approval]=packets(order,mode==='amount'?{paise:100}:{});
    let writes=0,requests=0;
    const run=createGamecoinReconciler({
      db:{query:async(sql,args)=>{
        if(sql.includes('payment_claim'))return {rows:[{order_id:order.id,lease_id:randomUUID()}]};
        if(sql.includes('payment_wait'))return {rows:[{ok:true}]};
        if(sql.includes('payment_post'))writes++;
        return {rows:[order]};
      }},
      settings,reviewKey:randomBytes(32).toString('hex'),
      receiptFor:async()=>mode==='missing'?null:receipt,approvalFor:async()=>approval,
      transport:async()=>{requests++;return Response.json({entries:[{coins:200,kind:'purchase'}]});}
    });
    assert.deepEqual(await run(),[mode==='missing'?'pending':'unavailable']);
    assert.equal(writes,0);
    assert.equal(requests,mode==='feed'?1:0);
  }
});
