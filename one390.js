const puppeteer=require('puppeteer-core');
(async()=>{
 const B='http://127.0.0.1:3411';
 const browser=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--disable-dev-shm-usage']});
 const page=await browser.newPage();
 await page.setViewport({width:390,height:844,isMobile:true,hasTouch:true});
 await page.goto(B+'/',{waitUntil:'networkidle2'});
 const r=await page.evaluate(async (n)=>{const res=await fetch('/api/auth/guest',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({name:n,gender:1})});return {status:res.status,body:(await res.text()).slice(0,160),cookies:document.cookie};},'ضيف فحص '+String(Date.now()%100000));
 console.log('guest:',JSON.stringify(r));
 await page.reload({waitUntil:'networkidle2'});
 await new Promise(r=>setTimeout(r,2500));
 console.log('after reload text:',(await page.evaluate(()=>document.body.innerText.replace(/\n+/g,' | '))).slice(0,120));
 const card=await page.$('button.rcard'); console.log('card?',!!card);
 if(card) await card.click();
 await new Promise(r=>setTimeout(r,3000));
 console.log('room text:',(await page.evaluate(()=>document.body.innerText.replace(/\n+/g,' | '))).slice(0,120));
 await page.screenshot({path:'/downloads/v2/one-390.png'});
 await browser.close();
})();
