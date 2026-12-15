import test from 'node:test';
import assert from 'node:assert/strict';
import {refundCasePanel,validRefundRecord} from '../account-staging/payments.mjs';
const id='12345678-1234-4234-8234-123456789abc';
const purchase_id='87654321-4321-4321-8321-abcdef123456';
const row={id,purchase_id,state:'approved',refund_eligible:true,refund_case:null};
const date='2026-12-14T00:00:00Z';
const record={status:'requested',reason:'<script>alert(1)</script>',note:null,requested_at:date,updated_at:date};
test('only a verified original order exposes a refund request',()=>{
 assert.match(refundCasePanel(row),/Submit refund request/);
 for(const r of [{...row,state:'pending'},{...row,purchase_id:null},{...row,refund_eligible:false},{...row,id:'bad'}])assert.equal(refundCasePanel(r),'');
 assert.equal(refundCasePanel(row,true),'');
 assert.equal(refundCasePanel(row,false,false),'');
});
test('refund reasons are escaped and pending requests cannot imply payout',()=>{
 const r={...row,refund_eligible:false,refund_case:record};
 const h=refundCasePanel(r);
 assert.match(h,/Refund request received/);assert.match(h,/No refund is confirmed/);
 assert.doesNotMatch(h,/<script>|data-refund="review"|Submit refund request/);
 assert.match(refundCasePanel(r,true),/data-refund="review"/);
 assert.doesNotMatch(refundCasePanel(r,true),/value="refund_recorded"/);
});
test('only a recorded refunded original order can show completed refund',()=>{
 const f={...record,status:'refund_recorded'};
 assert.equal(validRefundRecord({...row,refund_eligible:false,refund_case:f}),false);
 assert.equal(refundCasePanel({...row,refund_eligible:false,refund_case:f}),'');
 const verified={...row,state:'refunded',return_id:purchase_id,refund_eligible:false,refund_case:f};
 assert.equal(validRefundRecord(verified),true);
 assert.match(refundCasePanel(verified,true),/A verified refund record exists/);
 assert.doesNotMatch(refundCasePanel(verified,true),/data-refund=/);
});
