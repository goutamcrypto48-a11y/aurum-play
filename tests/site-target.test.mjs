import test from 'node:test';
import assert from 'node:assert/strict';
import {siteTarget} from '../scripts/site-target.mjs';
test('deployment role follows project, not branch, alias or staff setting',()=>{
 for(const VERCEL_ENV of ['preview','production']){
  const vars={VERCEL_ENV,VERCEL_GIT_COMMIT_REF:'main',VERCEL_URL:'preview.vercel.app'};
  assert.equal(siteTarget({...vars,VERCEL_PROJECT_PRODUCTION_URL:'aurum-play-admin.vercel.app'}),'staff');
  assert.equal(siteTarget({...vars,VERCEL_PROJECT_PRODUCTION_URL:'aurum-play.vercel.app',AURUM_STAFF_ACCESS:'mfa-required'}),'player');
 }
});
test('missing or ambiguous production domain cannot publish a fallback role',()=>{
 for(const host of [undefined,'','example.com','aurum-play-admin.vercel.app.example.org','aurum-play-qa.vercel.app']){
  assert.throws(()=>siteTarget({VERCEL_PROJECT_PRODUCTION_URL:host}),/Unrecognized/);
 }
});
