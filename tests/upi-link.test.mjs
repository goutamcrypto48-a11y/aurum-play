import test from 'node:test';
import assert from 'node:assert/strict';
import {buildUpiLink} from '../account-staging/upi.mjs';
import {routes} from '../account-staging/routes.mjs';
const order={id:crypto.randomUUID(),coins:200,upiId:'checkout@invalid',payeeName:'A & B',state:'pending',received:false};
test('UPI link uses exact order and amount, and percent-encodes the payee',()=>{
 const link=new URL(buildUpiLink(order));
 assert.equal(link.protocol,'upi:');assert.equal(link.hostname,'pay');
 assert.deepEqual(Object.fromEntries(link.searchParams),{pa:order.upiId,pn:order.payeeName,am:'200.00',cu:'INR',tr:order.id.replaceAll('-',''),tn:'Aurum '+order.id});
});
test('invalid or settled orders never offer another payment link',()=>{
 for(const patch of [{id:'other'},{coins:199},{coins:200.5},{coins:100001},{coins:'500'},{upiId:'a@a&am=1'},{payeeName:''},{received:true},{state:'approved'}])
  assert.throws(()=>buildUpiLink({...order,...patch}));
});
test('QR encoder and checkout are player-only assets',()=>{
 for(const file of ['/upi.mjs','/upi-qr.mjs']){
  assert.ok(routes(false).has(file));assert.ok(!routes(true).has(file));
 }
});
