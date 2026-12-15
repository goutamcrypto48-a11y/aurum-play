import test from 'node:test';
import assert from 'node:assert/strict';
import {render,sections} from '../staff/panel.mjs';
import {routes} from '../account-staging/routes.mjs';
const d={role:'super',settings:{paused:false,maintenance:false,bps:300,task:'round',required:1,announcement:'<script>'},metrics:{players:0,online:0,active:0,new:0,practice:0,compound:0},rooms:0,rewards:0,customers:[{code:'abc',display_name:'<img src=x onerror=alert(1)>',email:'x@example.test',suspended:false}],requests:[{id:'r',code:'abc',amount:100,status:'pending',at:'2026-12-13T00:00:00Z'}],tickets:[],audit:[]};
test('staff console uses real counts and handles zero activity',()=>{const h=render(d,'Overview');assert.match(h,/Registered players/);assert.match(h,/No recorded activity yet/);assert.match(h,/MFA required/);assert.doesNotMatch(h,/NaN/);});
test('staff console isolates staff CSS, player cannot access staff assets',()=>{assert.ok(routes(true).has('/staff.css'));assert.equal(routes(false).has('/staff.css'),false);assert.equal(routes(true).has('/arcade/'),false);assert.equal(routes(true).has('/classic/'),false);});
test('staff interface escapes untrusted player fields and settings',()=>{assert.match(render(d,'Customers'),/&lt;img/);assert.doesNotMatch(render(d,'Customers'),/<img src=x/);assert.match(render(d,'Rules'),/&lt;script&gt;/);});
test('staff role controls are limited, no outcome manipulation in staff navigation',()=>{assert.ok(!sections.includes('Demo'));for(const role of ['support','moderator','finance']){assert.doesNotMatch(render({...d,role},'Customers'),/Grant promo/);assert.match(render({...d,role},'Rules'),/Restricted/);assert.match(render({...d,role},'Audit'),/Restricted/);}assert.match(render({...d,role:'support'},'Requests'),/Restricted/);assert.match(render({...d,role:'finance'},'Support'),/Restricted/);});
test('review controls respect current request state',()=>{assert.match(render(d,'Requests'),/data-status="under_review"/);assert.doesNotMatch(render(d,'Requests'),/data-status="approved"/);});

test('room monitoring renders actual counts and requires permitted staff role',()=>{
 const monitor={created_today:2,waiting_now:1,active_now:1,rounds_today:3,generated_at:'2026-12-13T12:00:00Z',rooms:[{id:'room-1',game:'tic',status:'active',host_code:'player-1',guest_code:'player-2',created_at:'2026-12-13T11:00:00Z',expires:'2026-12-13T13:00:00Z'}],current_rounds:[],completed_rounds:[]};
 for(const role of ['super','moderator']){const h=render({...d,role,monitor},'Rooms');assert.match(h,/Rooms created today/);assert.match(h,/room-1/);assert.match(h,/No fee, debit, stake or prize/);assert.match(h,/name="monitor" value="true"/);}
 for(const role of ['finance','support'])assert.match(render({...d,role,monitor},'Rooms'),/Restricted/);
});
test('closed account and reversal controls remain administrator-only and preserve records',()=>{
 const customer={code:'player-1',closed_at:'2026-12-13T12:00:00Z',suspended:true};
 const focus={player:{code:'player-1',practice:100000,promo:0,sandbox:10000,compound:0},stats:{played:0},days:[],ledger:[],games:[],reversible_credits:[{id:'credit-1',kind:'topup',sandbox:10000,promo:0,at:'2026-12-13T12:00:00Z'}]};
 const h=render({...d,customers:[customer],focus},'Customers');assert.match(h,/Reopen closed account/);assert.match(h,/data-act="reverse_credit"/);assert.match(h,/value="credit-1"/);assert.doesNotMatch(h,/Confirm reactivation/);
 for(const role of ['moderator','finance','support']){const t=render({...d,role,customers:[customer],focus},'Customers');assert.doesNotMatch(t,/data-act="reverse_credit"|Reopen closed account|Confirm reactivation/);}
});
test('only administrator and finance see paged entitlement reports',()=>{
 const report={enabled:false,rows:[]};
 for(const role of ['support','moderator'])assert.match(render({...d,role,report},'Settlements'),/Restricted/);
 for(const role of ['super','finance'])assert.match(render({...d,role,report},'Settlements'),/No settled purchases/);
 const r={kind:'reversal',coins:-200,code:'<img>',id:'1',original_purchase_id:'2',approved_at:'2026-12-14T00:00:00Z'};
 const h=render({...d,report:{enabled:false,rows:Array(26).fill(r)}},'Settlements');
 assert.match(h,/Older entries/);assert.equal(h.match(/Linked reversal/g).length,25);assert.doesNotMatch(h,/<img>/)
})
