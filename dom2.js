const puppeteer=require('puppeteer-core');
const B='https://sawalef-v2.onrender.com';
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
 const br=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--disable-dev-shm-usage']});
 const p=await br.newPage();
 await p.setViewport({width:1440,height:900});
 await p.goto(B+'/',{waitUntil:'networkidle2',timeout:90000});
 await p.evaluate(async()=>{localStorage.setItem('codely-ver','adv');
   await fetch('/api/auth/guest',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({name:'دم'+String(Date.now()%9999),gender:1})});});
 await p.reload({waitUntil:'networkidle2',timeout:90000});
 await sleep(3200);
 await p.evaluate(()=>{const c=document.querySelector('.rcard');c&&c.click();});
 await sleep(2500);
 const d=await p.evaluate(()=>{
   const out={};
   // find any element whose class starts with 'z1' and contains a name-ish text and is clickable
   const cands=[...document.querySelectorAll('[class*="z1wq"],[class*="z1sq"],[class*="uava"],[class*="uname"],[class*="uline"]')].filter(e=>e.offsetParent);
   out.cands=cands.slice(0,12).map(e=>({c:e.className,tag:e.tagName,t:(e.textContent||'').slice(0,24)}));
   // message area: find first .mbody and print its outerHTML head
   const mb=document.querySelector('.mbody');
   out.mbody=mb?mb.outerHTML.replace(/\s+/g,' ').slice(0,900):null;
   return out;
 });
 console.log(JSON.stringify(d,null,1).slice(0,2600));
 await br.close();
})().catch(e=>{console.error('ERR',e.message);process.exit(1)});
