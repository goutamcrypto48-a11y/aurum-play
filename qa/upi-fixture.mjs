// The gate double lives only inside a fresh, in-memory PGlite test database.
import {PGlite} from '@electric-sql/pglite';
import {settings} from './payment-fixture.mjs';
export async function fixtureMerchant(db){
 if(!(db instanceof PGlite))throw Error('In-memory fixture required');
 await db.query("insert into aurum.upi_merchant(merchant,vpa,payee,utr_key) values($1,'checkout@invalid','Example Store',$2)",[settings.merchant,settings.utrKey]);
 return ()=>db.exec("create or replace function aurum.store_ready() returns boolean language sql stable set search_path='' as $$ select true $$");
}
