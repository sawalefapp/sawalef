const puppeteer=require('puppeteer-core');
(async()=>{
 const B='http://127.0.0.1:3411';
 const browser=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--disable-dev-shm-usage']});
 const page=await browser.newPage();
 await page.setViewport({width:1440,height:900});
 page.on('pageerror',e=>console.log('PAGEERR:',String(e.stack||e).slice(0,900)));
 page.on('console',m=>{if(m.type()==='error')console.log('CONSOLE:',m.text().slice(0,300))});
 await page.goto(B+'/',{waitUntil:'networkidle2',timeout:30000});
 await page.evaluate(async ()=>{ await fetch('/api/auth/guest',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({name:'عضو تجربة 77',gender:1})}); });
 await page.reload({waitUntil:'networkidle2'});
 await new Promise(r=>setTimeout(r,2500));
 await page.evaluate(()=>{const els=[...document.querySelectorAll('*')].filter(x=>x.children.length<=3&&/^الغرفة العامة$/.test((x.textContent||'').trim()));for(const el of els){const r=el.getBoundingClientRect();if(r.width>60){el.click();return;}}});
 await new Promise(r=>setTimeout(r,3500));
 const html=await page.evaluate(()=>document.body.innerHTML.length);
 console.log('body html len',html);
 await page.screenshot({path:'/downloads/v2/dbg2.png'});
 await browser.close();
})();
