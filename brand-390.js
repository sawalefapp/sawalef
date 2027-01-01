const puppeteer=require('puppeteer-core');
const B='https://sawalef-v2.onrender.com';
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
 const br=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--disable-dev-shm-usage']});
 const p=await br.newPage(); await p.setViewport({width:390,height:844});
 // شاشة التحميل: اقطع الـJS عشان تفضل ظاهرة
 const p2=await br.newPage(); await p2.setViewport({width:390,height:844});
 await p2.setRequestInterception(true);
 p2.on('request',r=>{ if(/codely-DtK2D-GL\.js/.test(r.url())) r.abort().catch(()=>{}); else r.continue().catch(()=>{}); });
 await p2.goto(B+'/',{waitUntil:'domcontentloaded',timeout:60000}).catch(()=>{});
 await sleep(1500);
 await p2.screenshot({path:'/downloads/v2/BRAND-loading-390.png'});
 await p2.close();
 await p.goto(B+'/',{waitUntil:'networkidle2',timeout:90000});
 await p.evaluate(async(n)=>{localStorage.setItem('codely-ver','adv');await fetch('/api/auth/guest',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({name:n,gender:1})});},'عضو 35808');
 await p.reload({waitUntil:'networkidle2',timeout:90000});
 await sleep(3500);
 for(let k=0;k<4;k++){await p.evaluate(()=>{const b=[...document.querySelectorAll('button')].find(x=>/^(إغلاق|متابعة)$/.test((x.textContent||'').trim()));b&&b.click();});await sleep(400);}
 await p.evaluate(()=>{const c=document.querySelector('.rcard');c&&c.click();});
 await sleep(4000);
 // افتح قائمة الأعضاء
 const opened=await p.evaluate(()=>{
   const cands=[...document.querySelectorAll('button,i')].filter(e=>/person_2_fill|people|users/.test((e.textContent||'')+(e.getAttribute&&e.getAttribute('aria-label')||'')));
   const b=cands.map(e=>e.closest('button')||e).find(x=>x&&x.offsetParent!==null);
   if(b){b.click();return 'clicked';} return 'none';
 });
 await sleep(2500);
 const info=await p.evaluate(()=>{
   const rows=[...document.querySelectorAll('[class*=urow],.z8wq,.z1hq .z2aq > *,section .z2aq > *')].slice(0,3);
   const sample=rows.map(r=>({cls:String(r.className).slice(0,40),html:r.outerHTML.slice(0,300)}));
   const badge=document.querySelector('.z1cq');
   return {opened:true,sample,badge:badge?badge.outerHTML.slice(0,200):null,codelyText:[...document.querySelectorAll('*')].filter(e=>e.children.length===0&&/codely/i.test(e.textContent||'')).length};
 });
 console.log(JSON.stringify(info,null,1).slice(0,1800));
 await p.screenshot({path:'/downloads/v2/BRAND-members-390.png'});
 await br.close();
})().catch(e=>{console.error('ERR',e.message);process.exit(1)});
