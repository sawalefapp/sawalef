const {io}=require('socket.io-client');
const B='https://sawalef-v2.onrender.com';
(async()=>{
 const g=await fetch(B+'/api/auth/guest',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({name:'شكل'+String(Date.now()%9999),gender:1})});
 const cookie=(g.headers.getSetCookie?g.headers.getSetCookie():[]).map(c=>c.split(';')[0]).join('; ');
 const sk=io(B,{transports:['websocket'],extraHeaders:{cookie}});
 const call=(ev,p)=>new Promise((res,rej)=>{const t=setTimeout(()=>rej(new Error('timeout '+ev)),15000);sk.emit(ev,p,(a)=>{clearTimeout(t);res(a);});});
 await new Promise(r=>sk.on('connect',r));
 const j=await call('room:join',{roomId:1});
 const users=(j.data&&j.data.users)||[];
 const msgs=(j.data&&j.data.messages)||[];
 console.log(JSON.stringify({userKeys:users[0]?Object.keys(users[0]):null,msgUserKeys:msgs[0]&&msgs[0].user?Object.keys(msgs[0].user):null,msgUserGold:msgs[0]&&msgs[0].user?msgs[0].user.gold:'none'}));
 sk.close();
})().catch(e=>{console.error('ERR',e.message);process.exit(1)});
