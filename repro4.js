const puppeteer=require('puppeteer-core');
(async()=>{
 const B='http://127.0.0.1:3416';
 const browser=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--disable-dev-shm-usage']});
 const page=await browser.newPage();
 await page.setViewport({width:1440,height:900});
 const logs=[]; page.on('console',m=>{if(m.type()==='error')logs.push('CONSOLE: '+m.text().slice(0,220))});
 page.on('pageerror',e=>logs.push('PAGEERR: '+String(e.stack||e).slice(0,700)));
 await page.goto(B+'/',{waitUntil:'networkidle2',timeout:30000});
 await page.evaluate(async ()=>{localStorage.setItem('codely-ver','adv');await fetch('/api/auth/guest',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({name:'زائر هدايا '+String(Date.now()%9999),gender:1})});});
 await page.reload({waitUntil:'networkidle2'});
 await new Promise(r=>setTimeout(r,2500));
 const card=await page.$('button.rcard'); if(card) await card.click();
 await new Promise(r=>setTimeout(r,2000));
 for(let k=0;k<3;k++){ await page.evaluate(()=>{const b=[...document.querySelectorAll('button')].find(x=>/^(إغلاق|متابعة)$/.test((x.textContent||'').trim()));b&&b.click();}); await new Promise(r=>setTimeout(r,700)); }
 const icons=await page.evaluate(()=>[...document.querySelectorAll('i,.f7-icons')].map(x=>(x.textContent||'').trim()).filter(Boolean).slice(0,20));
 console.log('ICONS:',JSON.stringify(icons));
 const g=await page.evaluate(()=>{
   const i=[...document.querySelectorAll('i,.f7-icons')].find(x=>(x.textContent||'').trim()==='gift_fill');
   if(!i) return 'none';
   (i.closest('button,a,[role=button]')||i).click(); return 'clicked';
 });
 await new Promise(r=>setTimeout(r,3000));
 await page.screenshot({path:'/downloads/v2/repro-gift4.png'});
 console.log('gift:',g,'| tail:',(await page.evaluate(()=>document.body.innerText.replace(/\n+/g,' | ').slice(-240))));
 console.log('ERRORS:\n'+logs.slice(0,6).join('\n'));
 await browser.close();
})();
