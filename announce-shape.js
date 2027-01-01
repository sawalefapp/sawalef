const {io}=require('socket.io-client');
const B='https://sawalef-v2.onrender.com';
(async()=>{
 const g=await fetch(B+'/api/auth/guest',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({name:'شيب'+String(Date.now()%9999),gender:1})});
 const cookies=(g.headers.getSetCookie?g.headers.getSetCookie():[g.headers.get('set-cookie')]).map(c=>c.split(';')[0]).join('; ');
 const sk=io(B,{transports:['websocket'],extraHeaders:{cookie:cookies}});
 const call=(ev,p)=>new Promise((res,rej)=>{const t=setTimeout(()=>rej(new Error('timeout '+ev)),15000);sk.emit(ev,p,(a)=>{clearTimeout(t);res(a);});});
 await new Promise(r=>sk.on('connect',r));
 const list=await call('announce:list',{});
 const pend=await call('announce:pending',{after:0});
 const send=await call('announce:send',{text:'محاولة من زائر'});
 console.log('list',JSON.stringify(list));
 console.log('pending isArray',Array.isArray(pend),JSON.stringify(pend));
 console.log('send as guest',JSON.stringify(send));
 sk.close();
})().catch(e=>{console.error('ERR',e.message);process.exit(1)});
