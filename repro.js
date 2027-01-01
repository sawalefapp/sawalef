const puppeteer=require('puppeteer-core');
(async()=>{
 const B='http://127.0.0.1:3416';
 const browser=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--disable-dev-shm-usage']});
 const page=await browser.newPage();
 await page.setViewport({width:1440,height:900});
 const logs=[]; page.on('console',m=>{if(m.type()==='error')logs.push('CONSOLE: '+m.text().slice(0,200))});
 page.on('pageerror',e=>logs.push('PAGEERR: '+String(e).slice(0,300)));
 await page.goto(B+'/',{waitUntil:'networkidle2',timeout:30000});
 await page.evaluate(async ()=>{await fetch('/api/auth/guest',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({name:'زائر فحص '+String(Date.now()%9999),gender:1})});});
 await page.reload({waitUntil:'networkidle2'});
 await new Promise(r=>setTimeout(r,2500));
 const card=await page.$('button.rcard'); if(card) await card.click();
 await new Promise(r=>setTimeout(r,2500));
 await page.evaluate(()=>{const b=[...document.querySelectorAll('button')].find(x=>/^إغلاق$/.test((x.textContent||'').trim()));b&&b.click();});
 await new Promise(r=>setTimeout(r,1200));
 // دوّر على codely في أي مكان في الصفحة
 const hits=await page.evaluate(()=>{
   const out=[];
   const walk=(el)=>{ if(!el) return;
     if(el.attributes) for(const a of el.attributes) if(/codely/i.test(a.value)) out.push(el.tagName+'['+a.name+'='+a.value.slice(0,80)+']');
     for(const c of el.children||[]) walk(c);
   };
   walk(document.body);
   return [...new Set(out)].slice(0,12);
 });
 console.log('CODELY ATTRS:',JSON.stringify(hits,null,1));
 console.log('BODY TEXT codely?:',/codely/i.test(await page.evaluate(()=>document.body.innerText)));
 // اضغط أيقونة الهدية في التوب بار
 const gift=await page.evaluate(()=>{
   const btns=[...document.querySelectorAll('button,[role=button],a')];
   const b=btns.find(x=>/gift/.test(x.innerHTML||''));
   if(b){b.click();return 'gift-icon'}
   return 'none';
 });
 await new Promise(r=>setTimeout(r,2500));
 const after=await page.evaluate(()=>document.body.innerText.replace(/\n+/g,' | ').slice(-300));
 await page.screenshot({path:'/downloads/v2/repro-gift.png'});
 console.log('gift click:',gift,'| after:',after);
 console.log(logs.slice(0,8).join('\n'));
 await browser.close();
})();
