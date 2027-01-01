const puppeteer=require('puppeteer-core');
const B='https://sawalef-v2.onrender.com';
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
 const br=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--disable-dev-shm-usage']});
 const p=await br.newPage(); let errs=[];
 p.on('pageerror',e=>errs.push(String(e.message).slice(0,110)));
 await p.setViewport({width:1440,height:900});
 await p.goto(B+'/',{waitUntil:'networkidle2',timeout:90000});
 await p.evaluate(async()=>{localStorage.setItem('codely-ver','adv');
   await fetch('/api/auth/guest',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({name:'قفل'+String(Date.now()%9999),gender:1})});});
 await p.reload({waitUntil:'networkidle2',timeout:90000});
 await sleep(3200);
 await p.evaluate(()=>{const c=document.querySelector('.rcard');c&&c.click();});
 await sleep(2500);
 await p.evaluate(()=>{const s=[...document.querySelectorAll('.overlay')].filter(o=>o.offsetParent&&/تغيير الصورة/.test(o.textContent||''));
   if(s.length){const b=[...s[s.length-1].querySelectorAll('button')].find(x=>(x.textContent||'').trim()==='إغلاق');b&&b.click();}});
 await sleep(800); errs=[];
 const base=await p.evaluate(()=>({len:document.body.innerText.length,msgs:document.querySelectorAll('.mbody').length}));
 await p.evaluate(()=>{const b=document.querySelector('button.mava[aria-label="admin"]');b&&b.click();});
 await sleep(1300);
 await p.evaluate(()=>{const ov=document.querySelector('.um-overlay');
   const t=[...ov.querySelectorAll('*')].filter(e=>!e.children.length&&(e.textContent||'').trim()==='عرض الملف الشخصي');t[0].click();});
 await sleep(4000);
 const open=await p.evaluate(()=>({len:document.body.innerText.length,prof:!!document.querySelector('.profpage')}));
 // close via Escape then via button
 await p.keyboard.press('Escape'); await sleep(1500);
 let after=await p.evaluate(()=>({len:document.body.innerText.length,prof:!!document.querySelector('.profpage'),msgs:document.querySelectorAll('.mbody').length,input:!!document.querySelector('textarea,[contenteditable="true"]')}));
 if(after.prof){
   await p.evaluate(()=>{const pg=document.querySelector('.profpage');const b=[...pg.querySelectorAll('button')].find(x=>(x.textContent||'').trim()==='إغلاق');b&&b.click();});
   await sleep(1500);
   after=await p.evaluate(()=>({len:document.body.innerText.length,prof:!!document.querySelector('.profpage'),msgs:document.querySelectorAll('.mbody').length,input:!!document.querySelector('textarea,[contenteditable="true"]'),via:'button'}));
 }
 await p.screenshot({path:'/downloads/v2/PROOF-after-close.png'});
 console.log(JSON.stringify({base,open,after,errs}));
 await br.close();
})().catch(e=>{console.error('ERR',e.message);process.exit(1)});
