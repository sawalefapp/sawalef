const {io}=require('socket.io-client');
const B='https://sawalef-v2.onrender.com';
const cookieA='nx_sid=_FkP1dBKHN6Ta-mT7MI02XaDXB5k19Ki';
const emit=(s,ev,p,ms=25000)=>new Promise((res,rej)=>{const t=setTimeout(()=>rej(new Error('timeout '+ev)),ms);s.emit(ev,p,a=>{clearTimeout(t);res(a);});});
(async()=>{
 const s=io(B,{transports:['polling'],extraHeaders:{Cookie:cookieA},reconnection:false});
 await new Promise((res,rej)=>{s.on('connect',res);s.on('connect_error',e=>rej(new Error(e.message)));setTimeout(()=>rej(new Error('ct')),30000);});
 await emit(s,'room:join',{roomId:1});
 const hist=await emit(s,'msg:history',{roomId:1});
 const arr=Array.isArray(hist)?hist:(hist&&hist.messages)||[];
 console.log('history count',arr.length);
 console.log(JSON.stringify(arr.slice(-4).map(m=>({id:m.id,text:(m.text||'').slice(0,40),user:m.user&&m.user.name}))));
 s.close();
})().catch(e=>{console.error('ERR',e.message);process.exit(1)});
