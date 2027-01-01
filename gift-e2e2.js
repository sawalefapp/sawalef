const {io}=require('socket.io-client');
const B='https://sawalef-v2.onrender.com';
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const ck=r=>(r.headers.getSetCookie?r.headers.getSetCookie():[r.headers.get('set-cookie')]).map(c=>c.split(';')[0]).join('; ');
async function post(path,body){
  const r=await fetch(B+path,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body)});
  return {status:r.status,cookie:ck(r),json:await r.json().catch(()=>null)};
}
const emit=(s,ev,p)=>new Promise((res,rej)=>{const t=setTimeout(()=>rej(new Error('timeout '+ev)),20000);s.emit(ev,p,(a)=>{clearTimeout(t);res(a);});});
const conn=(cookie)=>io(B,{transports:['websocket','polling'],extraHeaders:{Cookie:cookie},reconnection:false,forceNew:true,multiplex:false});
const up=(s)=>new Promise((res,rej)=>{s.on('connect',res);s.on('connect_error',e=>rej(new Error('connect_error '+e.message)));setTimeout(()=>rej(new Error('connect timeout')),25000);});
(async()=>{
  const st=Date.now()%99999;
  const M=await post('/api/auth/register',{name:'عضو'+st,password:'Test12345',gender:1});
  const G=await post('/api/auth/guest',{name:'مستلم'+st,gender:1});
  console.log('register',M.status,JSON.stringify(M.json).slice(0,160));
  const sg=conn(G.cookie);
  await up(sg);
  await sleep(2000);
  const sm=conn(M.cookie);
  await up(sm);
  let wallet=null; sm.on('wallet',w=>{wallet=w;});
  const recv=[]; sg.on('gift:received',g=>recv.push(g));
  const rooms=await emit(sm,'rooms',{}).catch(e=>e.message);
  const roomId=(Array.isArray(rooms)&&rooms[0]&&rooms[0].id)||1;
  await emit(sm,'room:join',{roomId}).catch(()=>{}); await emit(sg,'room:join',{roomId}).catch(()=>{});
  await sleep(1200);
  const ack=await emit(sm,'gift:send',{targetId:G.json.user.id,giftId:1,qty:1}).catch(e=>e.message);
  await sleep(2500);
  const hist=await emit(sm,'msg:history',{roomId}).catch(e=>e.message);
  const arr=Array.isArray(hist)?hist:(hist&&hist.messages)||[];
  const gm=arr.filter(m=>/gift/i.test(String(m.type||''))).slice(-2);
  console.log('ACK',JSON.stringify(ack));
  console.log('WALLET(push)',JSON.stringify(wallet));
  console.log('RECIPIENT got',JSON.stringify(recv).slice(0,300));
  console.log('GIFT MSG',JSON.stringify(gm).slice(0,400));
  sm.close();sg.close();
})().catch(e=>{console.error('ERR',e.message);process.exit(1);});
