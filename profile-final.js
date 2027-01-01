const puppeteer=require('puppeteer-core');
const B='https://sawalef-v2.onrender.com';
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
 const br=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--disable-dev-shm-usage']});
 const p=await br.newPage();
 let errs=[];
 p.on('pageerror',e=>errs.push(String(e.message).slice(0,120)+' || '+String(e.stack||'').split('\n')[1]));
 async function boot(w,h,mob){
   await p.setViewport({width:w,height:h,isMobile:!!mob,hasTouch:!!mob});
   await p.goto(B+'/',{waitUntil:'networkidle2',timeout:90000});
   await p.evaluate(async()=>{localStorage.setItem('codely-ver','adv');
     await fetch('/api/auth/guest',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({name:'برو'+String(Date.now()%9999),gender:1})});});
   await p.reload({waitUntil:'networkidle2',timeout:90000});
   await sleep(3200);
   await p.evaluate(()=>{const c=document.querySelector('.rcard');c&&c.click();});
   await sleep(2500);
   errs=[];
 }
 for(const [w,h,mob,tag] of [[1440,900,false,'1440'],[390,844,true,'390']]){
   await boot(w,h,mob);
   const before=await p.evaluate(()=>document.body.innerText.length);
   const av=await p.evaluate(()=>{const b=document.querySelector('button.mava[aria-label="admin"]');if(!b)return false;b.click();return true;});
   await sleep(1200);
   const menu=await p.evaluate(()=>{const ov=document.querySelector('.um-overlay');
     return {has:!!ov,items:ov?[...ov.querySelectorAll('*')].filter(e=>!e.children.length&&(e.textContent||'').trim()).map(e=>e.textContent.trim()):[]};});
   let clicked='-';
   if(menu.has){clicked=await p.evaluate(()=>{const ov=document.querySelector('.um-overlay');
     const t=[...ov.querySelectorAll('*')].filter(e=>!e.children.length&&(e.textContent||'').trim()==='عرض الملف الشخصي');
     if(!t.length)return 'nf';t[0].click();return 'ok';});await sleep(3000);}
   const st=await p.evaluate(()=>{const pg=document.querySelector('.profpage');
     return {len:document.body.innerText.length,prof:!!pg,txt:pg?(pg.innerText||'').replace(/\s+/g,' ').slice(0,120):null};});
   console.log(JSON.stringify({tag,before,av,menu,clicked,st,errs}));
   await p.screenshot({path:`/downloads/v2/PROFILE-${tag}.png`});
 }
 await br.close();
})().catch(e=>{console.error('ERR',e.message);process.exit(1)});
