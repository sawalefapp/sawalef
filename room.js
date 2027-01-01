const puppeteer=require('puppeteer-core');
const NAMES=['زائر تجربة','نور','سالم'];
(async()=>{
 const B='http://127.0.0.1:3411';
 const browser=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--disable-dev-shm-usage']});
 const out=[];
 let i=0;
 for(const ed of ['basic','adv']){
  for(const [w,h,label] of [[1440,900,'1440'],[390,844,'390']]){
   const page=await browser.newPage();
   await page.setViewport({width:w,height:h,deviceScaleFactor:1,isMobile:w<500,hasTouch:w<500});
   const errs=[]; page.on('pageerror',e=>errs.push(String(e).slice(0,120)));
   const api=[]; page.on('response',r=>{if(r.url().includes('/api/')&&r.status()>=400)api.push(r.status()+' '+r.url().replace(B,''))});
   await page.goto(B+'/',{waitUntil:'networkidle2',timeout:30000});
   await page.evaluate((ed)=>localStorage.setItem('codely-ver',ed),ed);
   await page.reload({waitUntil:'networkidle2'});
   await new Promise(r=>setTimeout(r,2600));
   for(let k=0;k<6;k++){
     const has=await page.$('input[type=text]');
     if(has) break;
     await page.evaluate(()=>{const b=[...document.querySelectorAll('button,a')].find(x=>/دخول الزوار/.test(x.textContent||''));if(b)b.click();});
     await new Promise(r=>setTimeout(r,900));
   }
   await page.waitForSelector('input[type=text]',{timeout:8000}).catch(()=>{});
   const inp=await page.$('input[type=text]');
   if(inp){ await inp.click({clickCount:3}); await inp.type(NAMES[i%NAMES.length]+' '+(1000+i)); }
   i++;
   await new Promise(r=>setTimeout(r,300));
   await page.evaluate(()=>{const f=document.querySelector('form'); f&&(f.requestSubmit?f.requestSubmit():f.submit());});
   await new Promise(r=>setTimeout(r,2500));
   // ادخل الغرفة العامة
   const entered=await page.evaluate(()=>{
     const el=[...document.querySelectorAll('*')].find(x=>x.children.length<=2&&/^الغرفة العامة$/.test((x.textContent||'').trim())&&x.getBoundingClientRect().width>40);
     if(el){el.click();return 'room-card'}
     const b=[...document.querySelectorAll('button,a')].find(x=>/الغرفة العامة/.test(x.textContent||''));
     if(b){b.click();return 'btn'}
     return 'none';
   });
   await new Promise(r=>setTimeout(r,3000));
   // ابعت رسالة
   const sent=await page.evaluate(()=>{
     const ta=document.querySelector('textarea,input[type=text]');
     if(!ta)return 'no-input';
     const setter=Object.getOwnPropertyDescriptor(ta.tagName==='TEXTAREA'?window.HTMLTextAreaElement.prototype:window.HTMLInputElement.prototype,'value').set;
     setter.call(ta,'أهلاً بكم في سوالف'); ta.dispatchEvent(new Event('input',{bubbles:true}));
     ta.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true}));
     return 'typed';
   });
   await new Promise(r=>setTimeout(r,1500));
   const text=(await page.evaluate(()=>document.body.innerText.replace(/\n+/g,' | '))).slice(0,240);
   await page.screenshot({path:`/downloads/v2/room-${label}-${ed}.png`});
   out.push({ed,label,entered,sent,errs:errs.slice(0,3),api:[...new Set(api)].slice(0,5),text});
   await page.close();
  }
 }
 await browser.close();
 console.log(JSON.stringify(out,null,1));
})();
