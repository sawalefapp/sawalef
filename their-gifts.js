const {io}=require('socket.io-client');
const B='https://chat.codely360.com';
(async()=>{
 const g=await fetch(B+'/api/auth/guest',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({name:'استطلاع'+String(Date.now()%9999),gender:1})});
 console.log('guest status',g.status);
 const cookies=(g.headers.getSetCookie?g.headers.getSetCookie():[]).map(c=>c.split(';')[0]).join('; ');
 const sk=io(B,{transports:['websocket'],extraHeaders:{cookie:cookies,origin:B}});
 const call=(ev,p)=>new Promise((res,rej)=>{const t=setTimeout(()=>rej(new Error('timeout '+ev)),12000);sk.emit(ev,p,(a)=>{clearTimeout(t);res(a);});});
 await new Promise((res,rej)=>{sk.on('connect',res);sk.on('connect_error',e=>rej(new Error('connect_error '+e.message)));});
 const list=await call('gift:list',{});
 console.log(JSON.stringify(list).slice(0,800));
 sk.close();
})().catch(e=>{console.error('ERR',e.message);process.exit(1)});
