import http from 'node:http';
import {readFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {createProfileApi,STAGING_ORIGIN} from './profile-api.mjs';
import {routes,headers} from './routes.mjs';
import {readEmailCallback} from './auth-input.mjs';
export function createAccountStagingServer({staff=false,publishableKey=process.env.AURUM_STAGING_PUBLISHABLE_KEY||''}={}){
 const files=routes(staff);
 const config=publishableKey?{origin:STAGING_ORIGIN,publishableKey}:null;
 if(config)createProfileApi(config); // Reject privileged keys and fail closed.
 return http.createServer(async(req,res)=>{
  const reply=(code,body,type='text/plain; charset=utf-8',extra={})=>{res.writeHead(code,{...headers,'Content-Type':type,...extra});res.end(req.method==='HEAD'?undefined:body);};
  const host=req.headers.host||'';if(host!=='127.0.0.1:'+req.socket.localPort)return reply(403,'Loopback staging only');
  if(!['GET','HEAD'].includes(req.method))return reply(405,'Read-only static server',undefined,{Allow:'GET, HEAD'});
  if(req.url==='/config.json')return config?reply(200,JSON.stringify(config),'application/json; charset=utf-8'):reply(503,'Staging not configured');
  const callback=req.url.startsWith('/?')&&readEmailCallback(req.url.slice(1),'',staff).code;
  const route=files.get(callback?'/':req.url);if(!route)return reply(404,'Not found');
  try{return reply(200,await readFile(route[0]),route[1],req.url.startsWith('/arcade/')?{'Content-Security-Policy':"default-src 'none'; script-src 'self'; style-src 'self'; font-src 'self'; img-src 'self'; connect-src 'none'; form-action 'none'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'"}:{});}catch{return reply(500,'Staging unavailable');}
 });
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){const staff=process.argv.includes('--staff');const port=Number(process.env.ACCOUNT_STAGING_PORT||(staff?5183:5182));if(!Number.isInteger(port)||port<1||port>65535)throw new Error('Invalid staging port');createAccountStagingServer({staff}).listen(port,'127.0.0.1',()=>console.log(`Account staging: http://127.0.0.1:${port}`));}
