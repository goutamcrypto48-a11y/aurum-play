import {mkdir,copyFile,writeFile,rm} from 'node:fs/promises';
import {dirname,join} from 'node:path';
import {routes,headers} from '../account-staging/routes.mjs';
import {createProfileApi,STAGING_ORIGIN} from '../account-staging/profile-api.mjs';
const staff=process.argv.includes('--staff');
const config={origin:STAGING_ORIGIN,publishableKey:process.env.AURUM_STAGING_PUBLISHABLE_KEY};
createProfileApi(config);
const dir=staff?'output/staff':'output/player';
await rm(dir,{recursive:true,force:true});
for(const [path,[source]] of routes(staff)){
 const file=join(dir,path.endsWith('/')?path+'index.html':path);
 await mkdir(dirname(file),{recursive:true});
 await copyFile(source,file);
}
await writeFile(join(dir,'config.json'),JSON.stringify(config));
await writeFile(join(dir,'health.json'),JSON.stringify({app:'aurum-play',scope:staff?'staff':'player',mode:'practice'}));
const rules=Object.entries(headers).map(([key,value])=>({key,value}));
const classic=rules.map(row=>row.key==='Content-Security-Policy'?{...row,value:"frame-ancestors 'none'; connect-src 'none'"}:row);
await writeFile(join(dir,'vercel.json'),JSON.stringify({headers:[{source:'/(.*)',headers:rules},...staff?[]:[{source:'/classic/(.*)',headers:classic},{source:'/arcade/(.*)',headers:rules.map(row=>row.key==='Content-Security-Policy'?{...row,value:"default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; connect-src 'none'; form-action 'none'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'"}:row)}]]},null,2));
