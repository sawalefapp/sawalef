const puppeteer=require('puppeteer-core');
const B='https://sawalef-v2.onrender.com';
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
 const br=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--disable-dev-shm-usage']});
 const p=await br.newPage();
 let errs=[],reqs=[];
 p.on('pageerror',e=>errs.push(String(e.message).slice(0,140)+' || '+String(e.stack||'').split('\n')[1]));
 p.on('response',async r=>{const u=r.url();if(u.includes('/api/'))reqs.push(r.status()+' '+u.replace(B,''));});
 await p.setViewport({width:1440,height:900});
 await p.goto(B+'/',{waitUntil:'networkidle2',timeout:90000});
 await p.evaluate(async()=>{localStorage.setItem('codely-ver','adv');
   await fetch('/api/auth/guest',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({name:'برو'+String(Date.now()%9999),gender:1})});});
 await p.reload({waitUntil:'networkidle2',timeout:90000});
 await sleep(3200);
 await p.evaluate(()=>{const c=document.querySelector('.rcard');c&&c.click();});
 await sleep(2500);
 // close any auto-opened avatar sheet
 const closed=await p.evaluate(()=>{
   const sheets=[...document.querySelectorAll('.overlay')].filter(o=>o.offsetParent&&/تغيير الصورة/.test(o.textContent||''));
   if(!sheets.length) return 'none';
   const b=[...sheets[sheets.length-1].querySelectorAll('button')].find(x=>(x.textContent||'').trim()==='إغلاق');
   if(b){b.click();return 'closed';} return 'nobtn';
 });
 await sleep(800);
 errs=[];reqs=[];
 await p.evaluate(()=>{const b=document.querySelector('button.mava[aria-label="admin"]');b&&b.click();});
 await sleep(1200);
 const clicked=await p.evaluate(()=>{const ov=document.querySelector('.um-overlay');
   const t=[...ov.querySelectorAll('*')].filter(e=>!e.children.length&&(e.textContent||'').trim()==='عرض الملف الشخصي');
   if(!t.length)return 'nf';t[0].click();return 'ok';});
 await sleep(4000);
 const st=await p.evaluate(()=>{const pg=document.querySelector('.profpage');
   return {len:document.body.innerText.length,prof:!!pg,txt:pg?(pg.innerText||'').replace(/\s+/g,' ').slice(0,300):null,html:pg?pg.innerHTML.replace(/\s+/g,' ').slice(0,400):null};});
 console.log('closedSheet',closed,'clicked',clicked);
 console.log(JSON.stringify({st,errs,reqs},null,1).slice(0,2200));
 await p.screenshot({path:'/downloads/v2/PROFILE2-1440.png'});
 await br.close();
})().catch(e=>{console.error('ERR',e.message);process.exit(1)});
