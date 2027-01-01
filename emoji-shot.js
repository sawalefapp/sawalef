const puppeteer=require('puppeteer-core');
(async()=>{
 const B=process.env.BASE||'http://127.0.0.1:3419';
 const browser=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--disable-dev-shm-usage']});
 const page=await browser.newPage();
 await page.setViewport({width:1440,height:900});
 await page.goto(B+'/',{waitUntil:'networkidle2',timeout:40000});
 await page.evaluate(async (n)=>{localStorage.setItem('codely-ver','adv');await fetch('/api/auth/guest',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({name:n,gender:1})});},'ضيف هدايا '+String(Date.now()%9999));
 await page.reload({waitUntil:'networkidle2'});
 await new Promise(r=>setTimeout(r,2500));
 const card=await page.$('button.rcard'); if(card) await card.click();
 await new Promise(r=>setTimeout(r,2200));
 for(let k=0;k<3;k++){ await page.evaluate(()=>{const b=[...document.querySelectorAll('button')].find(x=>/^(إغلاق|متابعة)$/.test((x.textContent||'').trim()));b&&b.click();}); await new Promise(r=>setTimeout(r,600)); }
 await page.evaluate(()=>{const i=[...document.querySelectorAll('i,.f7-icons')].find(x=>(x.textContent||'').trim()==='gift_fill');(i.closest('button,a,[role=button]')||i).click();});
 await new Promise(r=>setTimeout(r,2500));
 await page.screenshot({path:'/downloads/v2/emoji-shop.png'});
 // ادخل قسم الهدايا
 await page.evaluate(()=>{const b=[...document.querySelectorAll('button')].find(x=>/الهدايا/.test(x.textContent||''));b&&b.click();});
 await new Promise(r=>setTimeout(r,2500));
 await page.screenshot({path:'/downloads/v2/emoji-gifts.png'});
 const fonts=await page.evaluate(()=>document.fonts.check('16px "Suwalif Emoji"'));
 console.log('emoji font loaded:',fonts,'| text:',(await page.evaluate(()=>document.body.innerText.replace(/\n+/g,' | '))).slice(-160));
 await browser.close();
})();
