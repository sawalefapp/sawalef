const puppeteer=require('puppeteer-core');
(async()=>{
 const B='https://sawalef-v2.onrender.com';
 const browser=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--disable-dev-shm-usage']});
 const out=[];
 for(const [w,h,label] of [[1440,900,'1440'],[390,844,'390']]){
  const page=await browser.newPage();
  await page.setViewport({width:w,height:h,isMobile:w<500,hasTouch:w<500});
  const errs=[]; page.on('pageerror',e=>errs.push(String(e).slice(0,120)));
  await page.goto(B+'/',{waitUntil:'networkidle2',timeout:60000});
  await page.evaluate(async (n)=>{localStorage.setItem('codely-ver','adv');await fetch('/api/auth/guest',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({name:n,gender:1})});},'ضيف '+label+' '+String(Date.now()%9999));
  await page.reload({waitUntil:'networkidle2'});
  await new Promise(r=>setTimeout(r,3000));
  const card=await page.$('button.rcard'); if(card) await card.click();
  await new Promise(r=>setTimeout(r,2500));
  for(let k=0;k<3;k++){ await page.evaluate(()=>{const b=[...document.querySelectorAll('button')].find(x=>/^(إغلاق|متابعة)$/.test((x.textContent||'').trim()));b&&b.click();}); await new Promise(r=>setTimeout(r,600)); }
  await page.evaluate(()=>{const t=document.querySelector('textarea');if(t)t.blur();});
  await page.screenshot({path:`/downloads/v2/fix-userlist-${label}.png`});
  const gift=await page.evaluate(()=>{const i=[...document.querySelectorAll('i,.f7-icons')].find(x=>(x.textContent||'').trim()==='gift_fill');if(!i)return 'none';(i.closest('button,a,[role=button]')||i).click();return 'ok';});
  await new Promise(r=>setTimeout(r,2500));
  await page.screenshot({path:`/downloads/v2/fix-gifts-${label}.png`});
  const txt=(await page.evaluate(()=>document.body.innerText.replace(/\n+/g,' | '))).slice(-160);
  const codely=await page.evaluate(()=>{let f=false;const walk=(n)=>{for(const c of n.childNodes||[]){if(c.nodeType===3&&/codely/i.test(c.nodeValue||''))f=true;else if(c.nodeType===1)walk(c);}};walk(document.body);return f;});
  out.push({label,gift,errs:errs.slice(0,2),codelyVisible:codely,txt});
  await page.close();
 }
 await browser.close();
 console.log(JSON.stringify(out,null,1));
})();
