const puppeteer=require('puppeteer-core');
(async()=>{
 const B='http://127.0.0.1:3411';
 const browser=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--disable-dev-shm-usage']});
 for(const ed of ['basic','adv']){
  const page=await browser.newPage();
  await page.setViewport({width:390,height:844,isMobile:true,hasTouch:true});
  await page.goto(B+'/',{waitUntil:'networkidle2'});
  await page.evaluate((ed)=>localStorage.setItem('codely-ver',ed),ed);
  const st=await page.evaluate(async (n)=>{const r=await fetch('/api/auth/guest',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({name:n,gender:1})});return r.status;},'ضيف '+ed+' '+String(Date.now()%100000));
  await page.reload({waitUntil:'networkidle2'});
  await new Promise(r=>setTimeout(r,2500));
  const card=await page.$('button.rcard'); if(card) await card.click();
  await new Promise(r=>setTimeout(r,2500));
  await page.evaluate(()=>{const b=[...document.querySelectorAll('button')].find(x=>/^إغلاق$/.test((x.textContent||'').trim()));b&&b.click();});
  await new Promise(r=>setTimeout(r,1200));
  const ta=await page.$('textarea');
  if(ta){await ta.click();await ta.type('رسالة '+ed);await page.keyboard.press('Enter');}
  await new Promise(r=>setTimeout(r,1500));
  await page.screenshot({path:`/downloads/v2/mob-390-${ed}.png`});
  console.log(ed,'guest',st,'text:',(await page.evaluate(()=>document.body.innerText.replace(/\n+/g,' | '))).slice(0,110));
  await page.close();
 }
 await browser.close();
})();
