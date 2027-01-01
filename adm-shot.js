const puppeteer=require('puppeteer-core');
(async()=>{
 const B=process.env.BASE||'http://127.0.0.1:3413';
 const browser=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--disable-dev-shm-usage']});
 const page=await browser.newPage();
 await page.setViewport({width:1440,height:900});
 const errs=[]; page.on('pageerror',e=>errs.push(String(e).slice(0,160)));
 const bad=[]; page.on('response',r=>{if(r.status()>=400&&r.url().includes('/api/'))bad.push(r.status()+' '+r.url().replace(B,''))});
 await page.goto(B+'/',{waitUntil:'networkidle2',timeout:30000});
 const st=await page.evaluate(async ()=>{const r=await fetch('/api/auth/login',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({username:'admin',password:'admin12345'})});return r.status;});
 await page.goto(B+'/admin',{waitUntil:'networkidle2',timeout:30000});
 await new Promise(r=>setTimeout(r,4000));
 await page.screenshot({path:'/downloads/v2/admin-1440.png'});
 console.log('login',st,'errs',errs.slice(0,4),'bad',[...new Set(bad)].slice(0,6));
 console.log('text:',(await page.evaluate(()=>document.body.innerText.replace(/\n+/g,' | '))).slice(0,400));
 await browser.close();
})();
