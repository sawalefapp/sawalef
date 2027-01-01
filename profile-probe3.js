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
 async function tryOpen(tag){
   const av=await p.evaluate(()=>{
     const imgs=[...document.querySelectorAll('img')].filter(i=>i.offsetParent&&/default_images/.test(i.src));
     const target=imgs.find(i=>i.closest('.mbody')||i.closest('[class*="mbody"]'));
     if(!target) return {n:imgs.length,clicked:false};
     target.click(); return {n:imgs.length,clicked:true,cls:target.className,par:target.parentElement.className};
   });
   await sleep(1300);
   const menu=await p.evaluate(()=>{
     const ov=document.querySelector('.um-overlay');
     return {has:!!ov,items:ov?[...ov.querySelectorAll('*')].filter(e=>!e.children.length&&(e.textContent||'').trim()).map(e=>e.textContent.trim()):[]};
   });
   let clicked='-';
   if(menu.has){
     clicked=await p.evaluate(()=>{
       const ov=document.querySelector('.um-overlay');
       const t=[...ov.querySelectorAll('*')].filter(e=>!e.children.length&&(e.textContent||'').trim()==='عرض الملف الشخصي');
       if(!t.length) return 'nf'; t[0].click(); return 'ok';
     });
     await sleep(2800);
   }
   const st=await p.evaluate(()=>{const pg=document.querySelector('.profpage');
     return {len:document.body.innerText.length,prof:!!pg,txt:pg?(pg.innerText||'').replace(/\s+/g,' ').slice(0,140):null};});
   return {tag,av,menu,clicked,st,errs:[...errs]};
 }
 for(const [w,h,mob,tag] of [[1440,900,false,'1440'],[390,844,true,'390']]){
   await boot(w,h,mob);
   const r=await tryOpen(tag);
   console.log(JSON.stringify(r).slice(0,600));
   await p.screenshot({path:`/downloads/v2/PROFILE-${tag}.png`});
 }
 await br.close();
})().catch(e=>{console.error('ERR',e.message);process.exit(1)});
