const puppeteer=require('puppeteer-core');
(async()=>{
 const B='https://sawalef-v2.onrender.com';
 const browser=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--disable-dev-shm-usage']});
 const page=await browser.newPage();
 await page.setViewport({width:1440,height:900});
 const net=[]; page.on('response',r=>{const u=r.url();if(u.includes('/api/')&&r.status()>=400)net.push(r.status()+' '+u.replace(B,''))});
 const ws=[]; page.on('websocket',wsr=>{});
 await page.goto(B+'/',{waitUntil:'networkidle2',timeout:60000});
 await page.evaluate(async (n)=>{localStorage.setItem('codely-ver','adv');await fetch('/api/auth/guest',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({name:n,gender:1})});},'ضيف تشخيص '+String(Date.now()%9999));
 await page.reload({waitUntil:'networkidle2'});
 await new Promise(r=>setTimeout(r,3000));
 const card=await page.$('button.rcard'); if(card) await card.click();
 await new Promise(r=>setTimeout(r,2500));
 for(let k=0;k<3;k++){ await page.evaluate(()=>{const b=[...document.querySelectorAll('button')].find(x=>/^(إغلاق|متابعة)$/.test((x.textContent||'').trim()));b&&b.click();}); await new Promise(r=>setTimeout(r,600)); }
 await page.evaluate(()=>{const i=[...document.querySelectorAll('i,.f7-icons')].find(x=>(x.textContent||'').trim()==='gift_fill');(i.closest('button,a,[role=button]')||i).click();});
 await new Promise(r=>setTimeout(r,3000));
 console.log('failed api:',JSON.stringify([...new Set(net)]));
 console.log('toast?', await page.evaluate(()=>/حدث خطأ/.test(document.body.innerText)));
 // جرّب نداءات الـsocket المتوقعة
 const res=await page.evaluate(async ()=>{
   const out={};
   for(const p of ['/api/shop','/api/shop/looks','/api/profile','/api/wallet/send']){
     const r=await fetch(p,{method:p.includes('send')?'POST':'GET',headers:{'content-type':'application/json'},body:p.includes('send')?'{}':undefined});
     out[p]=r.status;
   }
   return out;
 });
 console.log('endpoints:',JSON.stringify(res));
 await browser.close();
})();
