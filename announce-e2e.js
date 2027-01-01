const puppeteer=require('puppeteer-core');
const {io}=require('socket.io-client');
const B='https://sawalef-v2.onrender.com';
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
 // 1) admin socket
 const r=await fetch(B+'/api/auth/login',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({username:'admin',password:'admin12345'})});
 const cookie=(r.headers.getSetCookie?r.headers.getSetCookie():[r.headers.get('set-cookie')]).map(c=>c.split(';')[0]).join('; ');
 console.log('login',r.status,cookie.slice(0,20));
 const sk=io(B,{transports:['websocket'],extraHeaders:{cookie}});
 const call=(ev,p)=>new Promise((res,rej)=>{const t=setTimeout(()=>rej(new Error('timeout '+ev)),15000);sk.emit(ev,p,(a)=>{clearTimeout(t);res(a);});});
 await new Promise(res=>sk.on('connect',res));
 const list=await call('announce:list',{});
 console.log('announce:list',JSON.stringify(list).slice(0,200));
 const text='إعلان تجربة '+new Date().toLocaleTimeString('ar-EG');
 const sent=await call('announce:send',{text});
 console.log('announce:send',JSON.stringify(sent).slice(0,220));
 // 2) guest browser
 const br=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--disable-dev-shm-usage']});
 const p=await br.newPage(); const errs=[];
 p.on('pageerror',e=>errs.push(String(e.message).slice(0,110)));
 await p.setViewport({width:1440,height:900});
 await p.goto(B+'/',{waitUntil:'networkidle2',timeout:90000});
 await p.evaluate(async()=>{localStorage.setItem('codely-ver','adv');
   await fetch('/api/auth/guest',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({name:'اعلان'+String(Date.now()%9999),gender:1})});});
 await p.reload({waitUntil:'networkidle2',timeout:90000});
 await sleep(3500);
 await p.evaluate(()=>{const c=document.querySelector('.rcard');c&&c.click();});
 await sleep(2500);
 // resend now that guest is connected
 const sent2=await call('announce:send',{text:text+' (٢)'});
 await sleep(4000);
 const seen=await p.evaluate((t)=>document.body.innerText.includes(t),text+' (٢)');
 const txt=await p.evaluate(()=>{const m=document.body.innerText.match(/إعلان تجربة[^\n]{0,40}/g);return m?m.slice(0,3):[];});
 console.log('guest saw announce:',seen,'matches',JSON.stringify(txt),'errs',errs.slice(0,3));
 await p.screenshot({path:'/downloads/v2/ANNOUNCE-guest-1440.png'});
 // pending after reconnect must be an array
 const pend=await call('announce:pending',{after:0});
 console.log('announce:pending isArray',Array.isArray(pend),'len',Array.isArray(pend)?pend.length:'n/a');
 sk.close(); await br.close();
})().catch(e=>{console.error('ERR',e.message);process.exit(1)});
