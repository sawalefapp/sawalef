const {io}=require('socket.io-client');
const B='https://sawalef-v2.onrender.com';
const DT='n1Ul2CcDs0NgLwFwPZvdTOexyeLunJ3S';
const call=(sk,ev,p)=>new Promise((res,rej)=>{const t=setTimeout(()=>rej(new Error('timeout '+ev)),15000);sk.emit(ev,p,(a)=>{clearTimeout(t);res(a);});});
(async()=>{
 const g=await fetch(B+'/api/auth/guest',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({name:'شاهد2'+String(Date.now()%9999),gender:1})});
 const cookie=(g.headers.getSetCookie?g.headers.getSetCookie():[]).map(c=>c.split(';')[0]).join('; ');
 const guest=io(B,{transports:['websocket'],extraHeaders:{cookie}});
 let cleared=false; guest.on('room:cleared',()=>{cleared=true;});
 await new Promise(r=>guest.on('connect',r));
 // ابعت رسالتين قبل المسح
 const gm=await call(guest,'room:join',{roomId:1});
 const s1=await call(guest,'msg:send',{roomId:1,text:'قبل المسح ١'});
 const s2=await call(guest,'msg:send',{roomId:1,text:'قبل المسح ٢'});
 const before=await call(guest,'msg:history',{roomId:1});
 const adm=io(B,{transports:['websocket'],auth:{dt:DT}});
 await new Promise((r,j)=>{adm.on('connect',r);adm.on('connect_error',e=>j(new Error('adm '+e.message)));});
 await call(adm,'room:join',{roomId:1});
 const cl=await call(adm,'room:clear',{roomId:1});
 await new Promise(r=>setTimeout(r,1200));
 const after=await call(guest,'msg:history',{roomId:1});
 console.log(JSON.stringify({sent:[s1.ok,s2.ok],rowsBefore:(before.data||[]).length,clearReply:cl.data||cl.error,guestSawCleared:cleared,rowsAfter:(after.data||[]).length}));
 adm.close(); guest.close();
})().catch(e=>{console.error('ERR',e.message);process.exit(1)});
