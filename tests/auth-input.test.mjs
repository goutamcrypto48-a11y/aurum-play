import test from 'node:test';
import assert from 'node:assert/strict';
import {readEmailCallback,hasSignupConsent,matchingPassword} from '../account-staging/auth-input.mjs';
const code='6b729dd2-ea61-4ea7-9951-a2960ac4f5e9';
test('email callback accepts only one constrained player code',()=>{
  assert.deepEqual(readEmailCallback(),{code:null,invalid:false});
  assert.deepEqual(readEmailCallback('?code='+code),{code,invalid:false});
  for(const query of ['?code=short','?code='+code+'&code='+code,'?next=bad&code='+code,'?code='+code+'&next=bad','?code='+code+'%20','?error=expired','?code='+'a'.repeat(513)]){
    assert.deepEqual(readEmailCallback(query),{code:null,invalid:true});
  }
});
test('fragments and staff callback links are rejected',()=>{
  for(const input of [['?code='+code,'#access_token=sample',false],['','#access_token=sample',false],['?code='+code,'',true]]){
    assert.deepEqual(readEmailCallback(...input),{code:null,invalid:true});
  }
});
test('signup consent requires explicit affirmative value',()=>{
  assert.equal(hasSignupConsent('yes'),true);
  for(const value of [undefined,null,false,true,'on','no',''])assert.equal(hasSignupConsent(value),false);
});
test('password confirmation rejects mismatches before any request',()=>{
  assert.equal(matchingPassword('fixture password','fixture password'),'fixture password');
  for(const pair of [['one','two'],['one',undefined],[undefined,undefined]])assert.throws(()=>matchingPassword(...pair),/do not match/);
});
