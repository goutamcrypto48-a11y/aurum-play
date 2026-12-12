import http from 'node:http';
import {readFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {createProfileApi,STAGING_ORIGIN} from './profile-api.mjs';
const routes=new Map([['/',['index.html','text/html; charset=utf-8']],['/account.css',['account.css','text/css; charset=utf-8']],['/account.mjs',['account.mjs','text/javascript; charset=utf-8']],['/profile-api.mjs',['profile-api.mjs','text/javascript; charset=utf-8']]]);
const headers={'Cache-Control':'no-store','Content-Security-Policy':`default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self' ${STAGING_ORIGIN}; form-action 'none'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'`,'X-Content-Type-Options':'nosniff','X-Frame-Options':'DENY','Referrer-Policy':'no-referrer','Permissions-Policy':'camera=(), microphone=(), geolocation=()'};
export function createAccountStagingServer({publishableKey=process.env.AURUM_STAGING_PUBLISHABLE_KEY||''}={}){
 const config=publishableKey?{origin:STAGING_ORIGIN,publishableKey}:null;
 if(config)createProfileApi(config); // Reject privileged keys and fail closed.
 return http.createServer(async(req,res)=>{
  const reply=(code,body,type='text/plain; charset=utf-8',extra={})=>{res.writeHead(code,{...headers,'Content-Type':type,...extra});res.end(req.method==='HEAD'?undefined:body);};
  const host=req.headers.host||'';if(host!=='127.0.0.1:'+req.socket.localPort)return reply(403,'Loopback staging only');
  if(!['GET','HEAD'].includes(req.method))return reply(405,'Read-only static server',undefined,{Allow:'GET, HEAD'});
  if(req.url==='/config.json')return config?reply(200,JSON.stringify(config),'application/json; charset=utf-8'):reply(503,'Staging not configured');
  const route=routes.get(req.url);if(!route)return reply(404,'Not found');
  try{return reply(200,await readFile(new URL(route[0],import.meta.url)),route[1]);}catch{return reply(500,'Staging unavailable');}
 });
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){const port=Number(process.env.ACCOUNT_STAGING_PORT||5182);if(!Number.isInteger(port)||port<1||port>65535)throw new Error('Invalid staging port');createAccountStagingServer().listen(port,'127.0.0.1',()=>console.log(`Account staging: http://127.0.0.1:${port}`));}
