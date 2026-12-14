import {mkdir,copyFile,writeFile,rm} from 'node:fs/promises';
import {dirname,join} from 'node:path';
import {routes,headers} from '../account-staging/routes.mjs';
import {createProfileApi,STAGING_ORIGIN} from '../account-staging/profile-api.mjs';
const staff=process.argv.includes('--staff');
const config={origin:STAGING_ORIGIN,publishableKey:process.env.AURUM_STAGING_PUBLISHABLE_KEY};
const paused=staff && process.env.AURUM_STAFF_ACCESS!=='mfa-required';
if(!paused)createProfileApi(config);
const dir=staff?'output/staff':'output/player';
await rm(dir,{recursive:true,force:true});
// Closed deployments contain no account UI, config, scripts or dashboard bundles.
const allowed=paused?new Map([
  ['/',[new URL('../staff/paused.html',import.meta.url)]],
  ['/paused.css',[new URL('../staff/paused.css',import.meta.url)]],
  ['/assets/aurum-mark.svg',routes(true).get('/assets/aurum-mark.svg')]
]):routes(staff);
for(const [path,[source]] of allowed){
 const file=join(dir,path.endsWith('/')?path+'index.html':path);
 await mkdir(dirname(file),{recursive:true});
 await copyFile(source,file);
}
if(!paused)await writeFile(join(dir,'config.json'),JSON.stringify(config));
await writeFile(join(dir,'health.json'),JSON.stringify({app:'aurum-play',scope:staff?'staff':'player',mode:'practice',...(paused?{access:'paused'}:{})}));
const rules=Object.entries(headers).map(([key,value])=>({key,value}));
await writeFile(join(dir,'vercel.json'),JSON.stringify({headers:[{source:'/(.*)',headers:rules},...staff?[]:[{source:'/arcade(.*)',headers:rules.map(row=>row.key==='Content-Security-Policy'?{...row,value:"default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; connect-src 'none'; form-action 'none'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'"}:row)}]]},null,2));
