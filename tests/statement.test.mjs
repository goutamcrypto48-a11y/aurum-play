import test from 'node:test';
import assert from 'node:assert/strict';
import {compareStatement} from '../staff/statement.mjs';
import {routes} from '../account-staging/routes.mjs';
const order={id:crypto.randomUUID(),state:'pending',paise:20000,at:'2026-01-01T10:00:00.000Z'};
const head='order_id,utr,amount_inr,direction,status,at\n';
const row=order.id+',012345678901,200.00,CR,POSTED,2026-01-01T10:01:00.000Z';
const check=s=>compareStatement(head+s,[order],Date.parse('2026-01-01T10:02:00Z')).results[0].reason;
test('staff-only statement review is read-only, exact and excludes ambiguous receipts',()=>{
 assert.equal(routes(false).has('/statement.mjs'),false);
 assert.equal(routes(true).has('/statement.mjs'),true);
 assert.match(check(row),/independent review/);
 for(const [a,b,pattern] of [['200.00','199.99',/Amount/],['CR','DR',/Debit/],['POSTED','REVERSED',/reversal/],['POSTED','PENDING',/Not settled/],['10:01','09:50',/Time/],['10:01','10:05',/Time/],[order.id,crypto.randomUUID(),/Missing/]])
   assert.match(check(row.replace(a,b)),pattern);
 assert.match(check(row+'\n'+row.replace(order.id,crypto.randomUUID())),/Repeated UTR/);
 assert.match(check(row+'\n'+row.replace('012345678901','012345678902')),/Multiple/);
 assert.equal(order.state,'pending');
});
test('invalid or private extra columns reject the entire statement and no UTR is echoed',()=>{
 for(const bad of [row+',extra',row.replace('200.00','2e2'),row.replace('POSTED','=BAD'),row.replace('012345678901','000000000000')])
   assert.throws(()=>check(row+'\n'+bad),/Invalid statement row 3/);
 assert.ok(!JSON.stringify(compareStatement(head+row,[order])).includes('012345678901'));
});
