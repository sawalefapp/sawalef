const puppeteer=require('puppeteer-core');
(async()=>{
 const B='http://127.0.0.1:3414';
 const browser=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--disable-dev-shm-usage']});
 for(const [w,h,label] of [[1440,900,'1440'],[390,844,'390']]){
  const page=await browser.newPage();
  await page.setViewport({width:w,height:h,isMobile:w<500,hasTouch:w<500});
  const errs=[]; page.on('pageerror',e=>errs.push(String(e).slice(0,120)));
  await page.goto(B+'/',{waitUntil:'networkidle2',timeout:30000});
  await page.evaluate(async (n)=>{const r=await fetch('/api/auth/guest',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({name:n,gender:1})});return r.status;},'ضيف براند '+String(Date.now()%9999));
  await page.reload({waitUntil:'networkidle2'});
  await new Promise(r=>setTimeout(r,2500));
  await page.screenshot({path:`/downloads/v2/brand-gate-${label}.png`});
  const card=await page.$('button.rcard'); if(card) await card.click();
  await new Promise(r=>setTimeout(r,2500));
  await page.evaluate(()=>{const b=[...document.querySelectorAll('button')].find(x=>/^إغلاق$/.test((x.textContent||'').trim()));b&&b.click();});
  await new Promise(r=>setTimeout(r,1000));
  const ta=await page.$('textarea'); if(ta){await ta.click();await ta.type('رسالة بعد تغيير البراند');await page.keyboard.press('Enter');}
  await new Promise(r=>setTimeout(r,1500));
  await page.screenshot({path:`/downloads/v2/brand-room-${label}.png`});
  console.log(label,'errs',errs.slice(0,2),'title',await page.title());
  await page.close();
 }
 await browser.close();
})();
