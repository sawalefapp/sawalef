const puppeteer=require('puppeteer-core');
(async()=>{
 const B='http://127.0.0.1:3416';
 const browser=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--disable-dev-shm-usage']});
 const page=await browser.newPage();
 await page.setViewport({width:1440,height:900});
 await page.goto(B+'/',{waitUntil:'networkidle2',timeout:30000});
 await page.evaluate(async ()=>{localStorage.setItem('codely-ver','adv');await fetch('/api/auth/guest',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({name:'زائر فحص '+String(Date.now()%9999),gender:1})});});
 await page.reload({waitUntil:'networkidle2'});
 await new Promise(r=>setTimeout(r,2500));
 const card=await page.$('button.rcard'); if(card) await card.click();
 await new Promise(r=>setTimeout(r,2000));
 for(let k=0;k<3;k++){ await page.evaluate(()=>{const b=[...document.querySelectorAll('button')].find(x=>/^(إغلاق|متابعة)$/.test((x.textContent||'').trim()));b&&b.click();}); await new Promise(r=>setTimeout(r,600)); }
 const hit=await page.evaluate(()=>{
   const out=[];
   const walk=(n)=>{ for(const c of n.childNodes||[]){ if(c.nodeType===3&&/codely/i.test(c.nodeValue||'')) out.push({text:c.nodeValue.trim(), parent:c.parentElement.className, parentHtml:c.parentElement.outerHTML.slice(0,220)}); else if(c.nodeType===1) walk(c); } };
   walk(document.body);
   return out.slice(0,5);
 });
 console.log(JSON.stringify(hit,null,1));
 await browser.close();
})();
