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
   await fetch('/api/auth/guest',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({name:'هدايا'+String(Date.now()%9999),gender:1})});});
 await p.reload({waitUntil:'networkidle2',timeout:90000});
 await sleep(3200);
 await p.evaluate(()=>{const c=document.querySelector('.rcard');c&&c.click();});
 await sleep(2500);
 await p.evaluate(()=>{const s=[...document.querySelectorAll('.overlay')].filter(o=>o.offsetParent&&/تغيير الصورة/.test(o.textContent||''));
   if(s.length){const b=[...s[s.length-1].querySelectorAll('button')].find(x=>(x.textContent||'').trim()==='إغلاق');b&&b.click();}});
 await sleep(600);
 await p.evaluate(()=>{const b=[...document.querySelectorAll('button')].find(x=>/gift/i.test(x.textContent||''));b&&b.click();});
 await sleep(2000);
 const st=await p.evaluate(()=>{
   const imgs=[...document.querySelectorAll('img[src*="/media/gift/"]')];
   const cats=[...document.querySelectorAll('.gsheet button')].map(b=>(b.textContent||'').trim()).filter(t=>/افتراضي|مجوهرات|فاخرة/.test(t));
   return {giftImgs:imgs.length,cats:[...new Set(cats)],sheetText:(document.querySelector('.gsheet')||{}).innerText?.replace(/\s+/g,' ').slice(0,120)};
 });
 console.log(JSON.stringify({...st,errs:errs.slice(0,2)}));
 await p.screenshot({path:'/downloads/v2/GIFTS-1440.png'});
 await br.close();
})().catch(e=>{console.error('ERR',e.message);process.exit(1)});
