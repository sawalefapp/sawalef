const puppeteer=require('puppeteer-core');
(async()=>{
 const B='https://sawalef-v2.onrender.com';
 const browser=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--disable-dev-shm-usage']});
 const out=[];
 let i=0;
 for(const ed of ['basic','adv']){
  for(const [w,h,label] of [[1440,900,'1440'],[390,844,'390']]){
   const page=await browser.newPage();
   await page.setViewport({width:w,height:h,deviceScaleFactor:1,isMobile:w<500,hasTouch:w<500});
   const errs=[]; page.on('pageerror',e=>errs.push(String(e).slice(0,140)));
   const bad=[]; page.on('response',r=>{if(r.url().includes('/api/')&&r.status()>=400)bad.push(r.status()+' '+r.url().replace(B,''))});
   await page.goto(B+'/',{waitUntil:'networkidle2',timeout:30000});
   await page.evaluate(async (n,ed)=>{
     localStorage.setItem('codely-ver',ed);
     await fetch('/api/auth/guest',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({name:n,gender:1})});
   },'عضو تجربة '+(2000+i),ed);
   i++;
   await page.reload({waitUntil:'networkidle2'});
   await new Promise(r=>setTimeout(r,3000));
   let entered=await page.evaluate(()=>{
     const b=[...document.querySelectorAll('*')].filter(x=>x.children.length<=3&&/^الغرفة العامة$/.test((x.textContent||'').trim()));
     for(const el of b){ const r=el.getBoundingClientRect(); if(r.width>60){ el.click(); return 'clicked:'+Math.round(r.width);} }
     return 'none';
   });
   await new Promise(r=>setTimeout(r,3500));
   const ta=await page.$('textarea');
   let sent='no-textarea';
   if(ta){ await ta.click(); await ta.type('أهلاً بكم في سوالف'); await page.keyboard.press('Enter'); sent='sent'; }
   await new Promise(r=>setTimeout(r,2000));
   const text=(await page.evaluate(()=>document.body.innerText.replace(/\n+/g,' | '))).slice(0,220);
   await page.screenshot({path:`/downloads/v2/live-${label}-${ed}.png`});
   out.push({ed,label,entered,sent,errs:errs.slice(0,2),bad:[...new Set(bad)].slice(0,4),text});
   await page.close();
  }
 }
 await browser.close();
 console.log(JSON.stringify(out,null,1));
})();
