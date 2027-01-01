const puppeteer=require('puppeteer-core');
const B='https://sawalef-v2.onrender.com';
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
 const br=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--disable-dev-shm-usage']});
 const p=await br.newPage(); const errs=[];
 p.on('pageerror',e=>errs.push(String(e.message).slice(0,90)));
 await p.setViewport({width:1440,height:900});
 await p.goto(B+'/',{waitUntil:'networkidle2',timeout:90000});
 await p.evaluate(async()=>{localStorage.setItem('codely-ver','adv');
   await fetch('/api/auth/guest',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({name:'افتار'+String(Date.now()%9999),gender:1})});});
 await p.reload({waitUntil:'networkidle2',timeout:90000});
 await sleep(3200);
 await p.evaluate(()=>{const c=document.querySelector('.rcard');c&&c.click();});
 await sleep(2500);
 // لو شيت الصورة مفتوح خليه، وإلا افتحه من زر تغيير الصورة
 const st=await p.evaluate(()=>{
   const sheet=[...document.querySelectorAll('.overlay')].filter(o=>o.offsetParent&&/تغيير الصورة/.test(o.textContent||''))[0];
   if(!sheet) return {open:false};
   const tabs=[...sheet.querySelectorAll('button')].map(b=>(b.textContent||'').trim()).filter(t=>t&&t.length<20);
   const imgs=[...sheet.querySelectorAll('img')].map(i=>i.src);
   return {open:true,tabs:tabs.slice(0,6),imgs:imgs.length,sample:imgs.slice(0,2)};
 });
 console.log(JSON.stringify({st,errs:errs.slice(0,2)}));
 await p.screenshot({path:'/downloads/v2/AVATAR-1440.png'});
 await br.close();
})().catch(e=>{console.error('ERR',e.message);process.exit(1)});
