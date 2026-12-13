import {STAGING_ORIGIN} from './profile-api.mjs';
export const headers={'Cache-Control':'no-store','Content-Security-Policy':`default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; worker-src 'self'; manifest-src 'self'; connect-src 'self' ${STAGING_ORIGIN} ${STAGING_ORIGIN.replace('https:','wss:')}; form-action 'none'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'`,'X-Content-Type-Options':'nosniff','X-Frame-Options':'DENY','Referrer-Policy':'no-referrer','Permissions-Policy':'camera=(), microphone=(), geolocation=()'};
export function routes(staff){
 const map=new Map();
 const add=(path,file=path.slice(1))=>{
   const type={html:'text/html',mjs:'text/javascript',js:'text/javascript',css:'text/css',svg:'image/svg+xml',webp:'image/webp',webmanifest:'application/manifest+json'}[file.split('.').pop()];
   map.set(path,[new URL(file,import.meta.url),type]);
 };
 const prefix=staff?'../staff/':'';
 add('/',prefix+'index.html');add('/panel.mjs',prefix+'panel.mjs');
 for(const path of ['account.css','live.mjs','account.mjs','profile-api.mjs','shared.mjs','auth-input.mjs'])add('/'+path);
 add('/assets/aurum-mark.svg','../source-import/dist/assets/aurum-mark.svg');
 if(staff){add('/staff.css','../staff/staff.css');add('/preview/','../staff/preview.html');add('/preview.mjs','../staff/preview.mjs');}
 if(!staff){
   add('/practice.mjs');
   add('/arcade/','arcade/index.html');
   for(const name of ['style.css','app.mjs','rules.mjs'])add('/arcade/'+name);
   for(const name of ['fived','hero','k3','motorace','rewards','trx','wingo','sum','tictactoe'])add('/assets/'+name+'.webp','../source-import/dist/assets/'+name+'.webp');
   add('/classic/','../dist/index.html');add('/manifest.webmanifest');add('/sw.js');
 }
 return map;
}
