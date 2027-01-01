const {io}=require('socket.io-client');
const B='https://sawalef-v2.onrender.com';
(async()=>{
 const g=await fetch(B+'/api/auth/guest',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({name:'هس'+String(Date.now()%9999),gender:1})});
 const cookie=(g.headers.getSetCookie?g.headers.getSetCookie():[]).map(c=>c.split(';')[0]).join('; ');
 const sk=io(B,{transports:['websocket'],extraHeaders:{cookie}});
 const call=(ev,p)=>new Promise((res,rej)=>{const t=setTimeout(()=>rej(new Error('timeout '+ev)),15000);sk.emit(ev,p,(a)=>{clearTimeout(t);res(a);});});
 await new Promise(r=>sk.on('connect',r));
 await call('room:join',{roomId:1});
 const h=await call('msg:history',{roomId:1});
 const m=(h.data||[]).find(x=>x.id===11);
 console.log(JSON.stringify({id11:m?{text:m.text,deleted:m.deleted}:null,total:(h.data||[]).length}));
 sk.close();
})().catch(e=>{console.error('ERR',e.message);process.exit(1)});
