const {io}=require('socket.io-client');
const B='https://sawalef-v2.onrender.com';
(async()=>{
 const g=await fetch(B+'/api/auth/guest',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({name:'هدية'+String(Date.now()%9999),gender:1})});
 const cookie=(g.headers.getSetCookie?g.headers.getSetCookie():[]).map(c=>c.split(';')[0]).join('; ');
 const sk=io(B,{transports:['websocket'],extraHeaders:{cookie}});
 const call=(ev,p)=>new Promise((res,rej)=>{const t=setTimeout(()=>rej(new Error('timeout '+ev)),15000);sk.emit(ev,p,(a)=>{clearTimeout(t);res(a);});});
 await new Promise(r=>sk.on('connect',r));
 const j=await call('room:join',{roomId:1});
 const msgs=(j.data&&j.data.messages)||[];
 const gifts=msgs.filter(m=>m.kind==='gift');
 const last=gifts[gifts.length-1];
 console.log(JSON.stringify({giftCount:gifts.length,last:last?{text:last.text,from:last.gift&&last.gift.from&&last.gift.from.name,to:last.gift&&last.gift.to&&last.gift.to.name,hasGold:last.gift&&last.gift.from?typeof last.gift.from.gold:'n/a'}:null}));
 sk.close();
})().catch(e=>{console.error('ERR',e.message);process.exit(1)});
