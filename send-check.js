const {io}=require('socket.io-client');
const B='https://sawalef-v2.onrender.com';
const cookie=process.argv[2], text=process.argv[3]||'رسالة اختبار';
(async()=>{
 const sk=io(B,{transports:['websocket'],extraHeaders:{cookie}});
 const call=(ev,p)=>new Promise((res,rej)=>{const t=setTimeout(()=>rej(new Error('timeout '+ev)),15000);sk.emit(ev,p,(a)=>{clearTimeout(t);res(a);});});
 await new Promise(r=>sk.on('connect',r));
 await call('room:join',{roomId:1});
 const s=await call('msg:send',{roomId:1,text});
 console.log(JSON.stringify({ok:s.ok,error:s.error||null,id:s.data&&s.data.id}));
 sk.close();
})().catch(e=>{console.error('ERR',e.message);process.exit(1)});
