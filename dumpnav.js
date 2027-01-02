const puppeteer=require('puppeteer-core');
const B='https://sawalef-v2.onrender.com';
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
 const br=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--disable-dev-shm-usage']});
 const p=await br.newPage(); await p.setViewport({width:1440,height:900});
 await p.goto(B+'/',{waitUntil:'networkidle2',timeout:90000});
 await p.evaluate(async()=>{localStorage.setItem('codely-ver','adv');await fetch('/api/auth/guest',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({name:'جولة'+String(Date.now()%9999),gender:1})});});
 await p.reload({waitUntil:'networkidle2',timeout:90000}); await sleep(3000);
 await p.evaluate(()=>{const c=document.querySelector('.rcard');c&&c.click();}); await sleep(2500);
 const nav=await p.evaluate(()=>[...document.querySelectorAll('header button, header a')].map(e=>({t:e.getAttribute('title')||'',txt:(e.textContent||'').trim().slice(0,20),cls:e.className})));
 const extra=await p.evaluate(()=>[...document.querySelectorAll('[title]')].map(e=>e.getAttribute('title')).filter(Boolean).slice(0,60));
 console.log(JSON.stringify({nav,extra},null,1));
 await br.close();
})().catch(e=>{console.error('FAIL',e.message);process.exit(1);});
