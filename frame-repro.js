const puppeteer=require('puppeteer-core');
const B='https://sawalef-v2.onrender.com';
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
 const br=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--disable-dev-shm-usage']});
 const p=await br.newPage(); const errs=[]; const reqs=[];
 p.on('pageerror',e=>errs.push(((e.error&&e.error.stack)||e.message||'').split('\n').slice(0,3).join(' | ')));
 p.on('request',r=>{if(/frame/i.test(r.url()))reqs.push(r.url().replace(B,''));});
 await p.setViewport({width:1440,height:900});
 await p.goto(B+'/',{waitUntil:'networkidle2',timeout:90000});
 await p.evaluate(async()=>{localStorage.setItem('codely-ver','adv');
   await fetch('/api/auth/guest',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({name:'اطار'+String(Date.now()%9999),gender:1})});});
 await p.reload({waitUntil:'networkidle2',timeout:90000});
 await sleep(3200);
 await p.evaluate(()=>{const c=document.querySelector('.rcard');c&&c.click();});
 await sleep(2600);
 const clicked=await p.evaluate(()=>{
   const sheet=[...document.querySelectorAll('.overlay')].filter(o=>o.offsetParent&&/تغيير الصورة/.test(o.textContent||''))[0];
   if(!sheet) return 'no sheet';
   const b=[...sheet.querySelectorAll('button')].find(x=>/أضف إطار/.test(x.textContent||''));
   if(!b) return 'no btn';
   b.click(); return 'ok';
 });
 await sleep(2500);
 const st=await p.evaluate(()=>({len:document.body.innerText.length,head:document.body.innerText.replace(/\s+/g,' ').slice(0,100)}));
 console.log(JSON.stringify({clicked,st,reqs:reqs.slice(0,5),errs:errs.slice(0,2)}));
 await br.close();
})().catch(e=>{console.error('ERR',e.message);process.exit(1)});
