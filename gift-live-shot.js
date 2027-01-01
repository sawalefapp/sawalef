const puppeteer=require('puppeteer-core');
const {io}=require('socket.io-client');
const B='https://sawalef-v2.onrender.com';
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const ck=r=>(r.headers.getSetCookie?r.headers.getSetCookie():[r.headers.get('set-cookie')]).map(c=>c.split(';')[0]).join('; ');
async function post(path,body){const r=await fetch(B+path,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body)});return {cookie:ck(r),json:await r.json()};}
const emit=(s,ev,p)=>new Promise((res,rej)=>{const t=setTimeout(()=>rej(new Error('timeout '+ev)),20000);s.emit(ev,p,a=>{clearTimeout(t);res(a);});});
(async()=>{
 const st=Date.now()%99999;
 const M=await post('/api/auth/register',{name:'عضو'+st,password:'Test12345',gender:1});
 const G=await post('/api/auth/guest',{name:'مستلم'+st,gender:1});
 const sid=G.cookie.split('=')[1];
 const br=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--disable-dev-shm-usage']});
 const p=await br.newPage(); await p.setViewport({width:1440,height:900});
 await p.setCookie({name:'nx_sid',value:sid,domain:'sawalef-v2.onrender.com',path:'/'});
 await p.goto(B+'/',{waitUntil:'networkidle2',timeout:90000});
 await sleep(3000);
 for(let k=0;k<3;k++){await p.evaluate(()=>{const b=[...document.querySelectorAll('button')].find(x=>/^(إغلاق|متابعة)$/.test((x.textContent||'').trim()));b&&b.click();});await sleep(500);}
 const c=await p.$('button.rcard'); if(c) await c.click(); await sleep(3000);
 const s=io(B,{transports:['websocket','polling'],extraHeaders:{Cookie:M.cookie},reconnection:false});
 await new Promise((res,rej)=>{s.on('connect',res);s.on('connect_error',e=>rej(new Error(e.message)));setTimeout(()=>rej(new Error('conn timeout')),20000);});
 const rooms=await emit(s,'rooms',{}).catch(e=>e.message);
 const roomId=(Array.isArray(rooms)&&rooms[0]&&rooms[0].id)||1;
 await emit(s,'room:join',{roomId}).catch(()=>{});
 const ack=await emit(s,'gift:send',{targetId:G.json.user.id,giftId:1,qty:1}).catch(e=>e.message);
 await sleep(900);
 await p.screenshot({path:'/downloads/v2/LIVE-gift-received.png'});
 console.log('ACK',JSON.stringify(ack));
 s.close(); await br.close();
})().catch(e=>{console.error('ERR',e.message);process.exit(1);});
