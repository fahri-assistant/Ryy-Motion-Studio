import http from 'http'; import fs from 'fs'; import path from 'path';
const root=path.resolve(process.cwd(),'..'); const media=path.resolve(process.cwd(),'media');
const types={'.js':'text/javascript','.css':'text/css','.html':'text/html','.svg':'image/svg+xml','.json':'application/json','.webmanifest':'application/json'};
http.createServer((req,res)=>{
  let u=decodeURIComponent(req.url.split('?')[0]); if(u==='/')u='/index.html';
  let f=path.join(root,u); if(!fs.existsSync(f)) f=path.join(root,'public',u);
  if(!fs.existsSync(f)||fs.statSync(f).isDirectory()){res.writeHead(404);return res.end('nf');}
  let body=fs.readFileSync(f);
  if(u==='/index.html') body=body.toString().replace('</head>','<link rel="stylesheet" href="/src/style.css"></head>');
  if(u.endsWith('.js')) body=body.toString().replace("import './style.css';",'');
  res.writeHead(200,{'content-type':types[path.extname(f)]||'application/octet-stream','cache-control':'no-store'}); res.end(body);
}).listen(5199,()=>console.log('up'));
