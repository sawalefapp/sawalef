const {io}=require('socket.io-client');
const B='https://sawalef-v2.onrender.com';
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function guest(name){
  const r=await fetch(B+'/api/auth/guest',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({name,gender:1})});
  const ck=(r.headers.getSetCookie?r.headers.getSetCookie():[r.headers.get('set-cookie')]).map(c=>c.split(';')[0]).join('; ');
  return {cookie:ck,body:await r.json()};
}
const emit=(s,ev,p)=>new Promise((res,rej)=>{const t=setTimeout(()=>rej(new Error('timeout '+ev)),20000);s.emit(ev,p,(a)=>{clearTimeout(t);res(a);});});
(async()=>{
  const st=Date.now()%99999;
  const A=await guest('مرسل'+st), T=await guest('مستلم'+st);
  console.log('A',A.body.user.id,'T',T.body.user.id);
  const s=io(B,{transports:['websocket','polling'],extraHeaders:{Cookie:A.cookie},reconnection:false});
  await new Promise((res,rej)=>{s.on('connect',res);s.on('connect_error',e=>rej(new Error('connect_error '+e.message)));setTimeout(()=>rej(new Error('connect timeout')),25000);});
  const rooms=await emit(s,'rooms',{}).catch(e=>e.message);
  const roomId=(Array.isArray(rooms)&&rooms[0]&&rooms[0].id)||1;
  await emit(s,'room:join',{roomId}).catch(()=>{});
  let w1=null; s.on('wallet',x=>{w1=x;}); await sleep(800);
  const ack=await emit(s,'gift:send',{targetId:T.body.user.id,giftId:1,qty:1}).catch(e=>e.message);
  await sleep(2000);
  let w2=null; s.on('wallet',x=>{w2=x;}); await sleep(1500);
  const hist=await emit(s,'msg:history',{roomId}).catch(e=>e.message);
  const arr=Array.isArray(hist)?hist:(hist&&hist.messages)||[];
  const giftMsg=arr.filter(m=>/gift/.test(String(m.type||''))).slice(-2);
  console.log('ROOM',roomId,'WALLET before',JSON.stringify(w1),'after',JSON.stringify(w2));
  console.log('ACK',JSON.stringify(ack));
  console.log('GIFT MSG',JSON.stringify(giftMsg).slice(0,400));
  s.close();
})().catch(e=>{console.error('ERR',e.message);process.exit(1);});
