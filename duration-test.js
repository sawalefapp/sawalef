const {io}=require('socket.io-client');
const B='https://sawalef-v2.onrender.com';
const DT='n1Ul2CcDs0NgLwFwPZvdTOexyeLunJ3S';
const call=(sk,ev,p)=>new Promise((res,rej)=>{const t=setTimeout(()=>rej(new Error('timeout '+ev)),15000);sk.emit(ev,p,(a)=>{clearTimeout(t);res(a);});});
(async()=>{
 const g=await fetch(B+'/api/auth/guest',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({name:'مدة'+String(Date.now()%9999),gender:1})});
 const gj=await g.json();
 const cookie=(g.headers.getSetCookie?g.headers.getSetCookie():[]).map(c=>c.split(';')[0]).join('; ');
 const guest=io(B,{transports:['websocket'],extraHeaders:{cookie}});
 await new Promise(r=>guest.on('connect',r));
 await call(guest,'room:join',{roomId:1});
 const adm=io(B,{transports:['websocket'],auth:{dt:DT}});
 await new Promise((r,j)=>{adm.on('connect',r);adm.on('connect_error',e=>j(new Error('adm '+e.message)));});
 await call(adm,'room:join',{roomId:1});
 // كتم دقيقة واحدة
 const m=await call(adm,'mod:apply',{targetId:gj.user.id,action:'mute',minutes:1});
 const st1=await call(adm,'mod:state',{targetId:gj.user.id});
 const send1=await call(guest,'msg:send',{roomId:1,text:'بعد الكتم'});
 console.log(JSON.stringify({muteUntil:st1.data&&st1.data.until&&st1.data.until.mute,blocked:send1.ok===false?send1.error:'sent'}));
 // استنى انتهاء المدة (65 ثانية)
 await new Promise(r=>setTimeout(r,65000));
 const send2=await call(guest,'msg:send',{roomId:1,text:'بعد انتهاء الكتم'});
 const st2=await call(adm,'mod:state',{targetId:gj.user.id});
 console.log(JSON.stringify({afterExpiry:{ok:send2.ok,error:send2.error||null,until:st2.data&&st2.data.until}}));
 adm.close(); guest.close();
})().catch(e=>{console.error('ERR',e.message);process.exit(1)});
