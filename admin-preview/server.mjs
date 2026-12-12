import http from 'node:http';
import {readFile} from 'node:fs/promises';
import {fileURLToPath,pathToFileURL} from 'node:url';
const routes=new Map([
 ['/', ['index.html','text/html; charset=utf-8']],
 ['/admin.css',['admin.css','text/css; charset=utf-8']],
 ['/admin.js',['admin.js','text/javascript; charset=utf-8']],
 ['/catalog.js',['../dist/catalog.js','text/javascript; charset=utf-8']],
]);
const headers={'Cache-Control':'no-store','Content-Security-Policy':"default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'none'; img-src 'self'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",'X-Content-Type-Options':'nosniff','X-Frame-Options':'DENY','Referrer-Policy':'no-referrer'};
export function createAdminPreviewServer(){return http.createServer(async(req,res)=>{
 const respond=(status,body,contentType='text/plain; charset=utf-8',extra={})=>{res.writeHead(status,{...headers,'Content-Type':contentType,...extra});res.end(req.method==='HEAD'?undefined:body);};
 if(!/^127\.0\.0\.1(?::\d+)?$/.test(req.headers.host||''))return respond(403,'Local development only');
 if(!['GET','HEAD'].includes(req.method))return respond(405,'Read-only preview',undefined,{Allow:'GET, HEAD'});
 const resource=routes.get(req.url);
 if(!resource)return respond(404,'Not found');
 try{return respond(200,await readFile(new URL(resource[0],import.meta.url)),resource[1]);}catch{return respond(500,'Preview unavailable');}
});}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const port=Number(process.env.ADMIN_PREVIEW_PORT||5181);
 if(!Number.isInteger(port)||port<1||port>65535)throw new Error('Invalid local preview port');
 createAdminPreviewServer().listen(port,'127.0.0.1',()=>console.log(`Admin development preview: http://127.0.0.1:${port}`));
}
