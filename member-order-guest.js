const puppeteer=require('puppeteer-core');
const B='https://sawalef-v2.onrender.com';
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const args=['--no-sandbox','--disable-dev-shm-usage'];
(async()=>{
 const br=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args});
 const p=await br.newPage(); await p.setViewport({width:1200,height:800});
 const cdp=await p.target().createCDPSession();
 await cdp.send('Network.enable');
 const t0=Date.now();
 const frames=[];
 cdp.on('Network.webSocketFrameReceived', (e)=>{
   const d=e.response&&e.response.payloadData||'';
   if(d.includes('room:users')){
     const t=((Date.now()-t0)/1000).toFixed(2);
     const names=(d.match(/"name":"[^"]*"/g)||[]).map(x=>x.slice(8,-1));
     frames.push({t,names:names.slice(0,8)});
   }
 });
 await p.goto(B+'/',{waitUntil:'networkidle2',timeout:90000});
 await p.evaluate(async()=>{localStorage.setItem('codely-ver','adv');
   const n='ضيف'+String(Date.now()%9999);
   const r=await fetch('/api/auth/guest',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({name:n,gender:1})});
   window.__nm=n;});
 const nm=await p.evaluate(()=>window.__nm);
 console.log('guest name', nm, 'login at', ((Date.now()-t0)/1000).toFixed(2));
 await p.reload({waitUntil:'networkidle2',timeout:90000});
 await sleep(3500);
 await p.evaluate(()=>{const c=document.querySelector('.rcard');c&&c.click();});
 await sleep(8000);
 const dom=await p.evaluate(()=>[...document.querySelectorAll('.zinq .uname, .zinq bdi')].map(e=>e.textContent.trim()));
 console.log('guest DOM order', JSON.stringify(dom));
 console.log('frames', JSON.stringify(frames.slice(0,10)));
 await br.close();
})().catch(e=>{console.error('ERR',e.message);process.exit(1)});
