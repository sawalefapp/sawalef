const {io}=require('socket.io-client');
const B='https://sawalef-v2.onrender.com';
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function guest(name){
  const r=await fetch(B+'/api/auth/guest',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({name,gender:1})});
  const cookie=(r.headers.getSetCookie?r.headers.getSetCookie():[r.headers.get('set-cookie')]).map(c=>c.split(';')[0]).join('; ');
  const j=await r.json();
  return {cookie,body:j};
}
function conn(cookie){
  return io(B,{transports:['websocket'],extraHeaders:{Cookie:cookie},reconnection:false});
}
const emit=(s,ev,p)=>new Promise((res,rej)=>{const t=setTimeout(()=>rej(new Error('timeout '+ev)),15000);s.emit(ev,p,(a,b)=>{clearTimeout(t);res(a!==undefined?a:b);});});
(async()=>{
  const st=Date.now()%99999;
  const A=await guest('مرسل'+st), Bg=await guest('مستلم'+st);
  console.log('guests',JSON.stringify(A.body).slice(0,120),'|',JSON.stringify(Bg.body).slice(0,120));
  const sa=conn(A.cookie), sb=conn(Bg.cookie);
  const got=[];
  await new Promise((res,rej)=>{sa.on('connect',res);sa.on('connect_error',rej);setTimeout(()=>rej(new Error('A connect timeout')),15000);});
  await new Promise((res,rej)=>{sb.on('connect',res);sb.on('connect_error',rej);setTimeout(()=>rej(new Error('B connect timeout')),15000);});
  sb.on('gift:received',(g)=>{got.push(g);});
  const meA=await emit(sa,'me:refresh',{}).catch(e=>e.message);
  const rooms=await emit(sa,'rooms',{}).catch(e=>e.message);
  const roomId=(rooms&&rooms[0]&&rooms[0].id)||1;
  await emit(sa,'room:join',{roomId}).catch(()=>{});
  await emit(sb,'room:join',{roomId}).catch(()=>{});
  await sleep(1200);
  const users=await emit(sa,'room:users',{roomId}).catch(e=>e.message);
  const list=Array.isArray(users)?users:(users&&users.users)||[];
  const target=list.find(u=>String(u.name||'').includes('مستلم'))||list[0];
  console.log('roomId',roomId,'members',list.map(u=>u.name).join(','),'target',target&&target.name);
  const goldBefore=await emit(sa,'wallet',{}).catch(e=>e.message);
  const ack=await emit(sa,'gift:send',{targetId:target.id,giftId:1,qty:1}).catch(e=>e.message);
  await sleep(2500);
  const goldAfter=await emit(sa,'wallet',{}).catch(e=>e.message);
  console.log('ACK',JSON.stringify(ack));
  console.log('GOLD before',JSON.stringify(goldBefore),'after',JSON.stringify(goldAfter));
  console.log('B received',JSON.stringify(got).slice(0,300));
  sa.close();sb.close();
})().catch(e=>{console.error('ERR',e.message);process.exit(1);});
