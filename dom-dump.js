const puppeteer=require('puppeteer-core');
const B='https://sawalef-v2.onrender.com';
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
 const br=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--disable-dev-shm-usage']});
 const p=await br.newPage();
 await p.setViewport({width:1440,height:900});
 await p.goto(B+'/',{waitUntil:'networkidle2',timeout:90000});
 await p.evaluate(async()=>{localStorage.setItem('codely-ver','adv');
   await fetch('/api/auth/guest',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({name:'دوم'+String(Date.now()%9999),gender:1})});});
 await p.reload({waitUntil:'networkidle2',timeout:90000});
 await sleep(3500);
 await p.evaluate(()=>{const c=document.querySelector('.rcard');c&&c.click();});
 await sleep(2500);
 const d=await p.evaluate(()=>{
   const out={};
   out.msgImgs=[...document.querySelectorAll('img')].filter(i=>i.offsetParent&&/default_images/.test(i.src)).map(i=>({c:i.className,src:i.src.split('/').slice(-2).join('/'),par:i.parentElement.className}));
   out.rows=[...document.querySelectorAll('[class*="mbody"],[class*="mline"],[class*="zinq"]')].slice(0,6).map(e=>({c:e.className,t:(e.textContent||'').slice(0,30)}));
   out.members=[...document.querySelectorAll('[class*="z1"], [class*="uava"]')].slice(0,10).map(e=>({c:e.className,t:(e.textContent||'').slice(0,20)}));
   return out;
 });
 console.log(JSON.stringify(d,null,1).slice(0,3000));
 await br.close();
})().catch(e=>{console.error('ERR',e.message);process.exit(1)});
