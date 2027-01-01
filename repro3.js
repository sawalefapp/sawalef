const puppeteer=require('puppeteer-core');
(async()=>{
 const B='http://127.0.0.1:3416';
 const browser=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--disable-dev-shm-usage']});
 const page=await browser.newPage();
 await page.setViewport({width:1440,height:900});
 const logs=[]; page.on('console',m=>{if(m.type()==='error')logs.push('CONSOLE: '+m.text().slice(0,200))});
 page.on('pageerror',e=>logs.push('PAGEERR: '+String(e).slice(0,500)));
 await page.goto(B+'/',{waitUntil:'networkidle2',timeout:30000});
 await page.evaluate(async ()=>{localStorage.setItem('codely-ver','basic');await fetch('/api/auth/guest',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({name:'زائر فحص '+String(Date.now()%9999),gender:1})});});
 await page.reload({waitUntil:'networkidle2'});
 await new Promise(r=>setTimeout(r,2500));
 const card=await page.$('button.rcard'); if(card) await card.click();
 await new Promise(r=>setTimeout(r,2000));
 // اقفل نافذة اختيار الإصدار
 await page.evaluate(()=>{const b=[...document.querySelectorAll('button')].find(x=>/^(متابعة|الانتقال إليه)$/.test((x.textContent||'').trim()));b&&b.click();});
 await new Promise(r=>setTimeout(r,1500));
 const panel=await page.evaluate(()=>{
   const el=document.querySelector('#userList')||document.querySelector('[class*=z2eq]')||document.querySelector('.panel')||document.body;
   const html=el.innerHTML||'';
   const i=html.toLowerCase().indexOf('codely');
   return {len:html.length, codelyIdx:i, ctx:i>=0?html.slice(Math.max(0,i-120),i+120):''};
 });
 console.log('PANEL:',JSON.stringify(panel));
 const icons=await page.evaluate(()=>[...document.querySelectorAll('i,.f7-icons')].map(x=>(x.textContent||'').trim()).filter(t=>/gift|bell|camera|doc|envelope|gear|chat|store|bag/.test(t)).slice(0,12));
 console.log('ICONS:',JSON.stringify(icons));
 const g=await page.evaluate(()=>{
   const i=[...document.querySelectorAll('i,.f7-icons')].find(x=>(x.textContent||'').trim()==='gift_fill');
   if(!i) return 'none';
   (i.closest('button,a,[role=button]')||i).click(); return 'ok';
 });
 await new Promise(r=>setTimeout(r,2500));
 await page.screenshot({path:'/downloads/v2/repro-gift3.png'});
 console.log('gift click:',g,'| tail:',(await page.evaluate(()=>document.body.innerText.replace(/\n+/g,' | ').slice(-200))));
 console.log(logs.slice(0,6).join('\n'));
 await browser.close();
})();
