const puppeteer=require('puppeteer-core');
const B=process.env.BASE||'https://sawalef-v2.onrender.com';
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
 const br=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--disable-dev-shm-usage']});
 const p=await br.newPage(); await p.setViewport({width:1440,height:900});
 const errs=[];
 p.on('pageerror',e=>errs.push({msg:e.message,stack:(e.stack||'').split('\n').slice(0,6).join(' | ')}));
 await p.goto(B+'/',{waitUntil:'networkidle2',timeout:90000});
 await p.evaluate(async()=>{localStorage.setItem('codely-ver','adv');await fetch('/api/auth/guest',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({name:'خطأ'+String(Date.now()%9999),gender:1})});});
 await p.reload({waitUntil:'networkidle2',timeout:90000}); await sleep(2600);
 await p.evaluate(()=>{const c=document.querySelector('.rcard');c&&c.click();}); await sleep(2200);
 const raw=await p.evaluate(async()=>{
   const g=u=>fetch(u,{credentials:'include'}).then(r=>r.json());
   return {me:await g('/api/me')};
 });
 await p.evaluate(()=>{const e=[...document.querySelectorAll('header button,header a')].find(x=>(x.getAttribute('title')||'')==='الحائط');e&&e.click();});
 await sleep(2500);
 console.log(JSON.stringify({errs,body:(await p.evaluate(()=>document.body.innerText)).slice(0,200)},null,1));
 await br.close(); process.exit(0);
})().catch(e=>{console.error('FAIL',e.message);process.exit(1);});
