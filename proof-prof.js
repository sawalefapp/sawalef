const puppeteer=require('puppeteer-core');
const B='https://sawalef-v2.onrender.com';
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
 const br=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--disable-dev-shm-usage','--force-device-scale-factor=1']});
 const p=await br.newPage();
 let errs=[];
 p.on('pageerror',e=>errs.push(String(e.message).slice(0,110)));
 async function boot(w,h,mob){
   await p.setViewport({width:w,height:h,isMobile:!!mob,hasTouch:!!mob});
   await p.goto(B+'/',{waitUntil:'networkidle2',timeout:90000});
   await p.evaluate(async()=>{localStorage.setItem('codely-ver','adv');
     await fetch('/api/auth/guest',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({name:'بروف'+String(Date.now()%9999),gender:1})});});
   await p.reload({waitUntil:'networkidle2',timeout:90000});
   await sleep(3200);
   await p.evaluate(()=>{const c=document.querySelector('.rcard');c&&c.click();});
   await sleep(2500);
   await p.evaluate(()=>{const s=[...document.querySelectorAll('.overlay')].filter(o=>o.offsetParent&&/تغيير الصورة/.test(o.textContent||''));
     if(s.length){const b=[...s[s.length-1].querySelectorAll('button')].find(x=>(x.textContent||'').trim()==='إغلاق');b&&b.click();}});
   await sleep(800); errs=[];
 }
 for(const [w,h,mob,tag] of [[1440,900,false,'1440'],[390,844,true,'390']]){
   await boot(w,h,mob);
   await p.evaluate(()=>{const b=document.querySelector('button.mava[aria-label="admin"]');b&&b.click();});
   await sleep(1400);
   const clicked=await p.evaluate(()=>{const ov=document.querySelector('.um-overlay');if(!ov)return 'nomenu';
     const t=[...ov.querySelectorAll('*')].filter(e=>!e.children.length&&(e.textContent||'').trim()==='عرض الملف الشخصي');
     if(!t.length)return 'nf';t[0].click();return 'ok';});
   await sleep(4500);
   await p.mouse.move(w/2, h/2);
   await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>requestAnimationFrame(r)))));
   await sleep(1500);
   const prof=await p.evaluate(()=>{const pg=document.querySelector('.profpage');
     const t=pg?(pg.innerText||'').replace(/\s+/g,' '):'';
     return {len:document.body.innerText.length,has:!!pg,tlen:t.length,spinner:!!pg&&!!pg.querySelector('.spinner'),head:t.slice(0,120)};});
   await p.screenshot({path:`/downloads/v2/PROOF2-profile-${tag}.png`});
   console.log(tag,clicked,JSON.stringify(prof),'errs',errs.length);
 }
 await br.close();
})().catch(e=>{console.error('ERR',e.message);process.exit(1)});
