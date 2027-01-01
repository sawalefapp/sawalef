const puppeteer=require('puppeteer-core');
(async()=>{
 const B=process.env.BASE||'http://127.0.0.1:3417';
 const browser=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--disable-dev-shm-usage']});
 const page=await browser.newPage();
 await page.setViewport({width:1440,height:900});
 await page.goto(B+'/',{waitUntil:'networkidle2',timeout:40000});
 await page.evaluate(async (n)=>{localStorage.setItem('codely-ver','adv');await fetch('/api/auth/guest',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({name:n,gender:1})});},'ضيف صور '+String(Date.now()%9999));
 await page.reload({waitUntil:'networkidle2'});
 await new Promise(r=>setTimeout(r,2500));
 const card=await page.$('button.rcard'); if(card) await card.click();
 await new Promise(r=>setTimeout(r,2500));
 for(let k=0;k<3;k++){ await page.evaluate(()=>{const b=[...document.querySelectorAll('button')].find(x=>/^(إغلاق|متابعة)$/.test((x.textContent||'').trim()));b&&b.click();}); await new Promise(r=>setTimeout(r,600)); }
 const broken=await page.evaluate(()=>[...document.querySelectorAll('img')].map(i=>({src:i.getAttribute('src'),w:i.naturalWidth})).filter(x=>x.w===0));
 console.log('BROKEN IMGS:',JSON.stringify(broken));
 const all=await page.evaluate(()=>[...document.querySelectorAll('img')].map(i=>i.getAttribute('src')).slice(0,15));
 console.log('ALL IMGS:',JSON.stringify(all));
 await browser.close();
})();
