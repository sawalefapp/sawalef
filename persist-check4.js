const {io}=require('socket.io-client');
const B='https://sawalef-v2.onrender.com';
const cookieA='nx_sid=_FkP1dBKHN6Ta-mT7MI02XaDXB5k19Ki';
const emit=(s,ev,p,ms=20000)=>new Promise((res,rej)=>{const t=setTimeout(()=>rej(new Error('t '+ev)),ms);s.emit(ev,p,a=>{clearTimeout(t);res(a);});});
(async()=>{
 const rooms=await fetch(B+'/api/rooms',{headers:{Cookie:cookieA}}).then(r=>r.json());
 const list=rooms.rooms||rooms||[];
 console.log('rooms',list.map(r=>r.id+':'+r.name).join(' | '));
 const s=io(B,{transports:['polling'],extraHeaders:{Cookie:cookieA},reconnection:false});
 await new Promise((res,rej)=>{s.on('connect',res);s.on('connect_error',e=>rej(new Error(e.message)));setTimeout(()=>rej(new Error('ct')),25000);});
 for(const r of list){
   await emit(s,'room:join',{roomId:r.id}).catch(()=>{});
   const h=await emit(s,'msg:history',{roomId:r.id}).catch(()=>null);
   const arr=Array.isArray(h)?h:(h&&h.messages)||[];
   console.log('room',r.id,'history',arr.length,JSON.stringify(arr.slice(-1).map(m=>(m.text||'').slice(0,30))));
 }
 s.close();
})().catch(e=>{console.error('ERR',e.message);process.exit(1)});
