const puppeteer=require('puppeteer-core');
const B='https://sawalef-v2.onrender.com';
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const args=['--no-sandbox','--disable-dev-shm-usage'];
(async()=>{
 const br=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args});
 const p=await br.newPage(); await p.setViewport({width:1440,height:900});
 const errs=[];
 p.on('console',m=>{if(m.type()==='error'){errs.push({type:'console',text:m.text().slice(0,400)});}});
 p.on('pageerror',e=>{errs.push({type:'pageerror',text:String(e.message).slice(0,300),stack:String(e.stack||'').split('\n').slice(0,6).join(' | ')});});
 await p.goto(B+'/',{waitUntil:'networkidle2',timeout:90000});
 await p.evaluate(async()=>{localStorage.setItem('codely-ver','adv');
   await fetch('/api/auth/guest',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({name:'بياض'+String(Date.now()%9999),gender:1})});});
 await p.reload({waitUntil:'networkidle2',timeout:90000});
 await sleep(3500);
 await p.evaluate(()=>{const c=document.querySelector('.rcard');c&&c.click();});
 await sleep(3000);
 // افتح الهدايا
 const gift=await p.evaluate(()=>{
   const b=[...document.querySelectorAll('button')].find(x=>/gift/i.test(x.textContent||''));
   if(b){b.click();return b.getAttribute('aria-label')||b.getAttribute('title');} return 'no-gift-btn';
 });
 console.log('gift btn',gift);
 await sleep(2500);
 const tabs=await p.evaluate(()=>[...document.querySelectorAll('button')].map(b=>(b.textContent||'').trim()).filter(t=>t&&t.length<28).slice(0,30));
 console.log('buttons',JSON.stringify(tabs));
 const bought=await p.evaluate(()=>{
   const b=[...document.querySelectorAll('button,div[role=tab],a')].find(x=>(x.textContent||'').trim()==='مشترياتي');
   if(b){b.click();return 'clicked';} return 'no-bought-tab';
 });
 console.log('bought',bought);
 await sleep(2500);
 const st=await p.evaluate(()=>({bodyLen:document.body.innerText.length, html:document.body.innerHTML.length}));
 console.log('state',JSON.stringify(st));
 console.log('errors',JSON.stringify(errs.slice(-6),null,1).slice(0,1500));
 await p.screenshot({path:'/downloads/v2/WHITE-purchases.png'});
 await br.close();
})().catch(e=>{console.error('ERR',e.message);process.exit(1)});
