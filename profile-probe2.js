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
     await fetch('/api/auth/guest',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({name:'بروف'+String(Date.now()%9999),gender:1})});});
   await p.reload({waitUntil:'networkidle2',timeout:90000});
   await sleep(3000);
   await p.evaluate(()=>{const c=document.querySelector('.rcard');c&&c.click();});
   await sleep(2200);
   errs=[];
 }
 async function openProfile(){
   // click the avatar of a message authored by someone else (admin / hossam)
   const who=await p.evaluate(()=>{
     const rows=[...document.querySelectorAll('.mline1')].filter(r=>r.offsetParent);
     const info=rows.map(r=>({t:(r.textContent||'').slice(0,25)})).slice(0,8);
     const row=rows.find(r=>/admin|حوس|هشام/.test(r.textContent||''))||rows[rows.length-1];
     if(!row) return {clicked:null,info};
     const av=row.querySelector('img[src*="/media/default_images/"],.mava,img');
     if(!av) return {clicked:null,info};
     av.click();
     return {clicked:'avatar',info};
   });
   await sleep(1200);
   const menu=await p.evaluate(()=>{
     const ov=document.querySelector('.um-overlay');
     const items=ov?[...ov.querySelectorAll('*')].filter(e=>e.children.length===0&&(e.textContent||'').trim()).map(e=>e.textContent.trim()):[];
     return {hasMenu:!!ov,items};
   });
   let clicked=null;
   if(menu.hasMenu){
     clicked=await p.evaluate(()=>{
       const ov=document.querySelector('.um-overlay');
       const t=[...ov.querySelectorAll('*')].filter(e=>e.children.length===0&&(e.textContent||'').trim()==='عرض الملف الشخصي');
       if(!t.length) return 'nf'; t[0].click(); return 'ok';
     });
     await sleep(2600);
   }
   const st=await p.evaluate(()=>{
     const pg=document.querySelector('.profpage');
     return {len:document.body.innerText.length, prof:!!pg, profText:pg?(pg.innerText||'').replace(/\s+/g,' ').slice(0,160):null};
   });
   return {who,menu,clicked,st,errs:[...errs]};
 }
 for(const [w,h,mob,tag] of [[1440,900,false,'1440'],[390,844,true,'390']]){
   await boot(w,h,mob);
   const r=await openProfile();
   console.log(tag,JSON.stringify(r).slice(0,700));
   await p.screenshot({path:`/downloads/v2/PROFILE-${tag}.png`});
 }
 await br.close();
})().catch(e=>{console.error('ERR',e.message);process.exit(1)});
