const {io}=require('socket.io-client');
const B='https://sawalef-v2.onrender.com';
(async()=>{
 const name='كتم'+String(Date.now()%9999);
 const g=await fetch(B+'/api/auth/guest',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({name,gender:1})});
 const j=await g.json();
 const cookie=(g.headers.getSetCookie?g.headers.getSetCookie():[]).map(c=>c.split(';')[0]).join('; ');
 const sk=io(B,{transports:['websocket'],extraHeaders:{cookie}});
 const call=(ev,p)=>new Promise((res,rej)=>{const t=setTimeout(()=>rej(new Error('timeout '+ev)),15000);sk.emit(ev,p,(a)=>{clearTimeout(t);res(a);});});
 await new Promise(r=>sk.on('connect',r));
 await call('room:join',{roomId:1});
 const send=await call('msg:send',{roomId:1,text:'رسالة قبل الكتم '+name});
 console.log(JSON.stringify({name,id:j.user.id,cookie,send:send.ok?'ok':send.error,msgId:send.data&&send.data.id}));
 sk.close();
})().catch(e=>{console.error('ERR',e.message);process.exit(1)});
