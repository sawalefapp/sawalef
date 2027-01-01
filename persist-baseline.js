const {io}=require('socket.io-client');
const B='https://sawalef-v2.onrender.com';
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const ck=r=>(r.headers.getSetCookie?r.headers.getSetCookie():[]).map(c=>c.split(';')[0]).join('; ');
async function post(p,b){const r=await fetch(B+p,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(b)});return {cookie:ck(r),json:await r.json().catch(()=>null)};}
const emit=(s,ev,p,ms=25000)=>new Promise((res,rej)=>{const t=setTimeout(()=>rej(new Error('timeout '+ev)),ms);s.emit(ev,p,a=>{clearTimeout(t);res(a);});});
(async()=>{
 const st=Date.now()%99999;
 const A=await post('/api/auth/register',{name:'ثبت'+st,password:'Test12345',gender:1});
 const C=await post('/api/auth/register',{name:'ثبت2'+st,password:'Test12345',gender:1});
 const s=io(B,{transports:['polling'],extraHeaders:{Cookie:A.cookie},reconnection:false});
 await new Promise((res,rej)=>{s.on('connect',res);s.on('connect_error',e=>rej(new Error('conn '+e.message)));setTimeout(()=>rej(new Error('ct')),30000);});
 await emit(s,'room:join',{roomId:1});
 const msg=await emit(s,'msg:send',{roomId:1,text:'رسالة قبل الريستارت '+st});
 const pm=await emit(s,'pm:send',{peerId:C.json.user.id,text:'خاص قبل الريستارت '+st});
 console.log('RESULT '+JSON.stringify({tag:st,userA:A.json.user.id,userC:C.json.user.id,msgId:msg&&msg.data&&msg.data.id,pmId:pm&&pm.data&&pm.data.id,cookieA:A.cookie}));
 s.close();
})().catch(e=>{console.error('ERR',e.message);process.exit(1)});
