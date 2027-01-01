const puppeteer=require('puppeteer-core');
(async()=>{
 const B='http://127.0.0.1:3416';
 const browser=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--disable-dev-shm-usage']});
 const page=await browser.newPage();
 await page.setViewport({width:1440,height:900});
 const logs=[]; page.on('console',m=>{if(m.type()==='error')logs.push('CONSOLE: '+m.text().slice(0,200))});
 page.on('pageerror',e=>logs.push('PAGEERR: '+String(e).slice(0,400)));
 await page.goto(B+'/',{waitUntil:'networkidle2',timeout:30000});
 await page.evaluate(async ()=>{await fetch('/api/auth/guest',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({name:'زائر فحص '+String(Date.now()%9999),gender:1})});});
 await page.reload({waitUntil:'networkidle2'});
 await new Promise(r=>setTimeout(r,2500));
 const card=await page.$('button.rcard'); if(card) await card.click();
 await new Promise(r=>setTimeout(r,2500));
 await page.evaluate(()=>{const b=[...document.querySelectorAll('button')].find(x=>/^إغلاق$/.test((x.textContent||'').trim()));b&&b.click();});
 await new Promise(r=>setTimeout(r,1000));
 // صف العضو
 const row=await page.evaluate(()=>{
   const el=[...document.querySelectorAll('*')].find(x=>/زائر فحص/.test(x.textContent||'')&&x.children.length<=6&&x.getBoundingClientRect().width>100);
   return el?el.outerHTML.slice(0,900):'no-row';
 });
 console.log('MEMBER ROW:',row);
 // أيقونة الهدية
 const clicked=await page.evaluate(()=>{
   const i=[...document.querySelectorAll('i,.f7-icons')].find(x=>(x.textContent||'').trim()==='gift_fill');
   if(!i) return 'no-icon';
   const b=i.closest('button,a,[role=button]')||i;
   b.click(); return 'clicked:'+b.tagName;
 });
 await new Promise(r=>setTimeout(r,2500));
 const txt=await page.evaluate(()=>document.body.innerText.replace(/\n+/g,' | ').slice(-260));
 await page.screenshot({path:'/downloads/v2/repro-gift2.png'});
 console.log('gift:',clicked,'| text:',txt);
 console.log(logs.slice(0,6).join('\n'));
 await browser.close();
})();
