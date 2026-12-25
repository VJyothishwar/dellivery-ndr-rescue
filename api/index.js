import handler from '../src/app.js';
export default function(req,res){const u=new URL(req.url,'http://x');const p=u.searchParams.get('__path');if(p!==null){u.searchParams.delete('__path');const q=u.searchParams.toString();req.url='/api/'+p+(q?'?'+q:'');}return handler(req,res);}
