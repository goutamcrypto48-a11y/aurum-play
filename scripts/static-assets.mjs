import {createHash} from 'node:crypto';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {dirname,join} from 'node:path';

// Only public allowlisted files enter the hash. Keep directory relationships
// intact for relative module imports, including dynamic arcade game packs.
export async function emitAssets(dir,allowed){
 const items=await Promise.all([...allowed].map(async ([path,[src]])=>[path,await readFile(src)]));
 const digest=createHash('sha256').update('aurum-assets-v1');
 for(const [path,data] of items)digest.update(JSON.stringify([path,data.length])).update(data);
 const id=digest.digest('hex').slice(0,20);
 const version=path=>path.replace(/^\/(art|assets)\//,'/$1/'+id+'/');
 const output=path=>path.endsWith('/')?path+'index.html':
   path==='/sw.js'||path==='/manifest.webmanifest'?path:
   version(path)!==path?version(path):'/static/'+id+path;
 await Promise.all(items.map(async ([path,data])=>{
   const dest=join(dir,output(path));
   if(path.endsWith('/')||/\.(?:mjs|css|webmanifest)$/.test(path)){
     let text=data.toString().replace(/\/(art|assets)\//g,version);
     if(path.endsWith('/')){
       text=text.replace(/(src|href)="([^"]+\.(?:css|mjs))"/g,(_,attr,ref)=>{
         const url=new URL(ref,'https://build.invalid'+path).pathname;
         if(!allowed.has(url))throw new Error('Missing asset '+url);
         return attr+'="'+output(url)+'"';
       });
     }
     data=text;
   }
   await mkdir(dirname(dest),{recursive:true});
   await writeFile(dest,data);
 }));
}
