const {io}=require('socket.io-client');
const B='https://sawalef-v2.onrender.com';
const cookie=process.argv[2];
(async()=>{
 const sk=io(B,{transports:['websocket'],extraHeaders:{cookie}});
 const call=(ev,p)=>new Promise((res,rej)=>{const t=setTimeout(()=>rej(new Error('timeout '+ev)),15000);sk.emit(ev,p,(a)=>{clearTimeout(t);res(a);});});
 await new Promise(r=>sk.on('connect',r));
 const j=await call('room:join',{roomId:1});
 console.log(JSON.stringify({ok:j.ok,error:j.error||null}));
 sk.close();
})().catch(e=>{console.error('ERR',e.message);process.exit(1)});
