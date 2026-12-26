import http from 'node:http';
import {readFile} from 'node:fs/promises';
import {extname,resolve,sep} from 'node:path';
const root=resolve('.');
const types={'.html':'text/html','.css':'text/css','.mjs':'text/javascript','.js':'text/javascript','.json':'application/json','.png':'image/png','.svg':'image/svg+xml','.woff2':'font/woff2','.mp4':'video/mp4','.vtt':'text/vtt','.csv':'text/csv'};
const port=Number(process.env.PORT || 4568);
http.createServer(async(req,res)=>{
  try{
    const u=new URL(req.url,'http://localhost');
    const file=resolve(root,'.'+decodeURIComponent(u.pathname)+(u.pathname.endsWith('/')?'index.html':''));
    const type=types[extname(file)];
    if(!file.startsWith(root+sep)||!type) throw Error();
    const data=await readFile(file);
    const headers={'Content-Type':type,'Cache-Control':'no-cache','Accept-Ranges':'bytes'};
    if(req.method==='GET' && req.headers.range){
      const range=/^bytes=(\d+)-(\d*)$/.exec(req.headers.range);
      if(range){
        const start=Number(range[1]), end=Math.min(Number(range[2]||data.length-1),data.length-1);
        if(start>end){
          res.writeHead(416,{...headers,'Content-Range':'bytes */'+data.length});
          return res.end();
        }
        res.writeHead(206,{...headers,'Content-Length':end-start+1,'Content-Range':'bytes '+start+'-'+end+'/'+data.length});
        return res.end(data.subarray(start,end+1));
      }
    }
    res.writeHead(200,{...headers,'Content-Length':data.length});
    res.end(req.method==='HEAD'?undefined:data);
  }catch{ res.writeHead(404);res.end('No such resource'); }
}).listen(port,'127.0.0.1',()=>console.log('Tidecheck on http://127.0.0.1:'+port+'/'));
