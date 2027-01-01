const puppeteer=require('puppeteer-core');
const B='https://sawalef-v2.onrender.com';
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const t0=Date.now();
(async()=>{
 const br=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--disable-dev-shm-usage']});
 const p=await br.newPage(); await p.setViewport({width:1200,height:800});
 const cdp=await p.target().createCDPSession(); await cdp.send('Network.enable');
 const out=[];
 cdp.on('Network.webSocketFrameReceived',e=>{
   const d=(e.response&&e.response.payloadData)||'';
   if(d.includes('room:users')){
     const pairs=[...d.matchAll(/"name":"([^"]*)"/g)].map(m=>m[1]);
     const ranks=[...d.matchAll(/"rank":(\d+)/g)].map(m=>Number(m[1]));
     const keys=[...d.matchAll(/"rankKey":"([^"]*)"/g)].map(m=>m[1]);
     out.push({t:((Date.now()-t0)/1000).toFixed(2), pairs:pairs.slice(0,6), ranks:ranks.slice(0,6), keys:keys.slice(0,6)});
   }
 });
 await p.goto(B+'/',{waitUntil:'networkidle2',timeout:90000});
 await p.evaluate(async()=>{localStorage.setItem('codely-ver','adv');
   await fetch('/api/auth/guest',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({name:'رتبة'+String(Date.now()%9999),gender:1})});});
 await p.reload({waitUntil:'networkidle2',timeout:90000});
 await sleep(3000);
 await p.evaluate(()=>{const c=document.querySelector('.rcard');c&&c.click();});
 await sleep(6000);
 console.log(JSON.stringify(out.slice(-3),null,1));
 await br.close();
})().catch(e=>{console.error('ERR',e.message);process.exit(1)});
