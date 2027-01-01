const puppeteer=require('puppeteer-core');
const B='https://sawalef-v2.onrender.com';
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
 const br=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--disable-dev-shm-usage']});
 const p=await br.newPage();
 let errs=[];
 p.on('pageerror',e=>errs.push(String(e.message).slice(0,110)+' || '+String(e.stack||'').split('\n')[1]));
 async function boot(w,h,mob){
   await p.setViewport({width:w,height:h,isMobile:!!mob,hasTouch:!!mob});
   await p.goto(B+'/',{waitUntil:'networkidle2',timeout:90000});
   await p.evaluate(async()=>{localStorage.setItem('codely-ver','adv');
     await fetch('/api/auth/guest',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({name:'اثبات'+String(Date.now()%9999),gender:1})});});
   await p.reload({waitUntil:'networkidle2',timeout:90000});
   await sleep(3200);
   await p.evaluate(()=>{const c=document.querySelector('.rcard');c&&c.click();});
   await sleep(2500);
   await p.evaluate(()=>{const s=[...document.querySelectorAll('.overlay')].filter(o=>o.offsetParent&&/تغيير الصورة/.test(o.textContent||''));
     if(s.length){const b=[...s[s.length-1].querySelectorAll('button')].find(x=>(x.textContent||'').trim()==='إغلاق');b&&b.click();}});
   await sleep(700);
   errs=[];
 }
 const out=[];
 for(const [w,h,mob,tag] of [[1440,900,false,'1440'],[390,844,true,'390']]){
   await boot(w,h,mob);
   // 1) مشترياتي
   await p.evaluate(()=>{const b=[...document.querySelectorAll('button')].find(x=>/gift/i.test(x.textContent||''));b&&b.click();});
   await sleep(1300);
   await p.evaluate(()=>{const a=[...document.querySelectorAll('*')].filter(e=>(e.textContent||'').trim()==='مشترياتي'&&!e.children.length);if(a.length)a[a.length-1].click();});
   await sleep(2200);
   const mine=await p.evaluate(()=>({len:document.body.innerText.length,txt:document.body.innerText.replace(/\s+/g,' ').match(/مشترياتي.{0,60}/)?.[0]||''}));
   await p.screenshot({path:`/downloads/v2/PROOF-mine-${tag}.png`});
   const mineErrs=[...errs]; errs=[];
   // close gift sheet
   await p.evaluate(()=>{const s=[...document.querySelectorAll('.overlay')].filter(o=>o.offsetParent);s.forEach(o=>{const b=[...o.querySelectorAll('button')].find(x=>/إغلاق|إلغاء/.test((x.textContent||'').trim()));b&&b.click();});});
   await sleep(900);
   // 2) بروفايل عضو (admin)
   await p.evaluate(()=>{const b=document.querySelector('button.mava[aria-label="admin"]');b&&b.click();});
   await sleep(1300);
   const clicked=await p.evaluate(()=>{const ov=document.querySelector('.um-overlay');if(!ov)return 'nomenu';
     const t=[...ov.querySelectorAll('*')].filter(e=>!e.children.length&&(e.textContent||'').trim()==='عرض الملف الشخصي');
     if(!t.length)return 'nf';t[0].click();return 'ok';});
   await sleep(4000);
   const prof=await p.evaluate(()=>{const pg=document.querySelector('.profpage');
     const t=pg?(pg.innerText||'').replace(/\s+/g,' '):'';
     return {len:document.body.innerText.length,has:!!pg,tlen:t.length,spinner:!!pg&&!!pg.querySelector('.spinner'),head:t.slice(0,160)};});
   await p.screenshot({path:`/downloads/v2/PROOF-profile-${tag}.png`});
   out.push({tag,mine,mineErrs,clicked,prof,profErrs:[...errs]});
 }
 console.log(JSON.stringify(out,null,1));
 await br.close();
})().catch(e=>{console.error('ERR',e.message);process.exit(1)});
