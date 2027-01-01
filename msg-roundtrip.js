const {io}=require('socket.io-client');
const B='https://sawalef-v2.onrender.com';
const cookieA='nx_sid=_FkP1dBKHN6Ta-mT7MI02XaDXB5k19Ki';
const emit=(s,ev,p,ms=20000)=>new Promise((res,rej)=>{const t=setTimeout(()=>rej(new Error('t '+ev)),ms);s.emit(ev,p,a=>{clearTimeout(t);res(a);});});
(async()=>{
 const s=io(B,{transports:['polling'],extraHeaders:{Cookie:cookieA},reconnection:false});
 await new Promise((res,rej)=>{s.on('connect',res);s.on('connect_error',e=>rej(new Error(e.message)));setTimeout(()=>rej(new Error('ct')),25000);});
 const j=await emit(s,'room:join',{roomId:1});
 console.log('join msgs',(j&&j.data&&j.data.messages||[]).length);
 const sent=await emit(s,'msg:send',{roomId:1,text:'اختبار بعد الريستارت '+Date.now()%9999});
 console.log('send',JSON.stringify(sent).slice(0,120));
 const h=await emit(s,'msg:history',{roomId:1});
 const arr=Array.isArray(h)?h:(h&&h.messages)||[];
 console.log('history now',arr.length,JSON.stringify(arr.slice(-2).map(m=>({id:m.id,r:m.roomId,t:(m.text||'').slice(0,25)}))));
 s.close();
})().catch(e=>{console.error('ERR',e.message);process.exit(1)});
