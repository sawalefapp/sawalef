const puppeteer=require('puppeteer-core');
(async()=>{
 const B='http://127.0.0.1:3411';
 const browser=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--disable-dev-shm-usage']});
 const page=await browser.newPage();
 await page.setViewport({width:1440,height:900});
 const reqs=[];
 page.on('response',async r=>{ if(r.url().includes('/api/')||r.url().includes('socket.io')) reqs.push(r.status()+' '+r.request().method()+' '+r.url().replace(B,'')+(r.request().postData()?' body='+String(r.request().postData()).slice(0,120):'')) });
 page.on('pageerror',e=>console.log('PAGEERR',String(e).slice(0,200)));
 await page.goto(B+'/',{waitUntil:'networkidle2',timeout:30000});
 await new Promise(r=>setTimeout(r,1500));
 await page.evaluate(()=>{const b=[...document.querySelectorAll('button,a')].find(x=>/دخول الزوار/.test(x.textContent||''));b&&b.click();});
 await new Promise(r=>setTimeout(r,1200));
 const dom=await page.evaluate(()=>({
   inputs:[...document.querySelectorAll('input,select,textarea')].map(i=>({tag:i.tagName,type:i.type,name:i.name,ph:i.placeholder,val:i.value})),
   buttons:[...document.querySelectorAll('button')].map(b=>b.textContent.trim().slice(0,24)).filter(Boolean).slice(0,14),
   sheet:!!document.querySelector('.lsheet'),
 }));
 console.log('DOM',JSON.stringify(dom,null,1));
 const filled=await page.evaluate(()=>{
   const inp=[...document.querySelectorAll('input[type=text],input:not([type])')][0];
   if(!inp) return 'no-input';
   const setter=Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype,'value').set;
   setter.call(inp,'زائر تجربة'); inp.dispatchEvent(new Event('input',{bubbles:true}));
   return 'ok';
 });
 console.log('fill',filled);
 await new Promise(r=>setTimeout(r,400));
 const submitted=await page.evaluate(()=>{
   const form=document.querySelector('form');
   if(form){form.requestSubmit?form.requestSubmit():form.submit();return 'form'}
   const b=[...document.querySelectorAll('button')].find(x=>/^دخول$|دخول الزوار|ابدأ/.test(x.textContent.trim())&&!x.disabled);
   if(b){b.click();return 'btn:'+b.textContent.trim()} return 'none';
 });
 await new Promise(r=>setTimeout(r,3000));
 const after=await page.evaluate(()=>document.body.innerText.replace(/\n+/g,' | ').slice(0,400));
 console.log('submit',submitted);
 console.log('AFTER:',after);
 console.log('REQS:',[...new Set(reqs)].slice(0,14).join('\n'));
 await page.screenshot({path:'/downloads/v2/dbg-guest.png'});
 await browser.close();
})();
