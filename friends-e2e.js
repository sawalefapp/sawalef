const {io}=require('socket.io-client');
const B=process.env.BASE||'http://127.0.0.1:3419';
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const ck=r=>(r.headers.getSetCookie?r.headers.getSetCookie():[r.headers.get('set-cookie')]).map(c=>c.split(';')[0]).join('; ');
function opener(){const jar=new Map();return {jar,async req(p,opt={}){const h={'content-type':'application/json',...(opt.headers||{})};if(jar.size)h.Cookie=[...jar.entries()].map(([k,v])=>k+'='+v).join('; ');const r=await fetch(B+p,{method:opt.method||'GET',headers:h,body:opt.body?JSON.stringify(opt.body):undefined});for(const c of (r.headers.getSetCookie?r.headers.getSetCookie():[])){const [kv]=c.split(';');const [k,v]=kv.split('=');jar.set(k,v);}const t=await r.text();try{return JSON.parse(t)}catch{return {raw:t.slice(0,120)}}}};}
(async()=>{
 const A=opener(), C=opener();
 const st=Date.now()%99999;
 const a=await A.req('/api/auth/register',{method:'POST',body:{name:'ص'+st,password:'Test12345',gender:1}});
 const c=await C.req('/api/auth/register',{method:'POST',body:{name:'ض'+st,password:'Test12345',gender:2}});
 const conn=o=>io(B,{transports:['websocket'],extraHeaders:{Cookie:[...o.jar.entries()].map(([k,v])=>k+'='+v).join('; ')},reconnection:false,forceNew:true});
 const sc=conn(C); await new Promise((res,rej)=>{sc.on('connect',res);sc.on('connect_error',e=>rej(new Error(e.message)));setTimeout(()=>rej(new Error('timeout')),8000);});
 const notes=[]; sc.on('friends:note',n=>notes.push(n));
 const ign=[]; sc.on('ignore:list',l=>ign.push(l));
 const req=await A.req('/api/friends',{method:'POST',body:{action:'add',userId:c.user.id}});
 await sleep(600);
 const cList=await C.req('/api/friends');
 const acc=await C.req('/api/friends',{method:'POST',body:{action:'accept',userId:a.user.id}});
 const aList=await A.req('/api/friends');
 const tog=await C.req('/api/ignore',{method:'POST',body:{userId:a.user.id}});
 await sleep(400);
 console.log('REQUEST',JSON.stringify(req),'ACCEPT',JSON.stringify(acc));
 console.log('C list (before accept had request):',JSON.stringify(cList).slice(0,160));
 console.log('A friends now:',JSON.stringify(aList).slice(0,160));
 console.log('NOTES at C:',JSON.stringify(notes));
 console.log('IGNORE toggle:',JSON.stringify(tog),'push:',JSON.stringify(ign.slice(-1)));
 console.log('C ignore list GET:',JSON.stringify(await C.req('/api/ignore')));
 sc.close();
})().catch(e=>{console.error('ERR',e.message);process.exit(1)});
