const { io } = require('socket.io-client');
const B='https://sawalef-v2.onrender.com';
(async()=>{
 const name='زائر الحفظ '+String(Date.now()%100000);
 const r=await fetch(B+'/api/auth/guest',{method:'POST',headers:{'content-type':'application/json','x-nx-dt':'LivePersistToken12345678'},body:JSON.stringify({name,gender:1})});
 const cookie=(r.headers.getSetCookie?r.headers.getSetCookie():[]).map(c=>c.split(';')[0]).join('; ');
 const j=await r.json();
 console.log('guest',r.status,j.user&&j.user.name);
 const s=io(B,{path:'/socket.io',transports:['websocket'],extraHeaders:{Cookie:cookie},auth:{dt:'LivePersistToken12345678'}});
 s.on('connect',async()=>{
   const ask=(ev,p)=>new Promise(res=>s.timeout(9000).emit(ev,p,(e,d)=>res(e?{err:String(e)}:d)));
   await ask('room:join',{roomId:1});
   const m=await ask('msg:send',{roomId:1,text:'رسالة اختبار الحفظ الدائم '+new Date().toISOString().slice(11,19)});
   console.log('sent',JSON.stringify(m).slice(0,120));
   s.close(); process.exit(0);
 });
 s.on('connect_error',e=>{console.log('connect_error',e.message);process.exit(1)});
 setTimeout(()=>{console.log('timeout');process.exit(1)},20000);
})();
