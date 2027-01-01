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
     await fetch('/api/auth/guest',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({name:'بروف'+String(Date.now()%9999),gender:1})});});
   await p.reload({waitUntil:'networkidle2',timeout:90000});
   await sleep(3000);
   await p.evaluate(()=>{const c=document.querySelector('.rcard');c&&c.click();});
   await sleep(2200);
   errs=[];
 }
 async function openProfile(){
   await p.evaluate(()=>{const b=[...document.querySelectorAll('.mava')].find(x=>x.offsetParent); if(b)b.click();});
   await sleep(1200);
   const r=await p.evaluate(()=>{const a=[...document.querySelectorAll('*')].filter(e=>(e.textContent||'').trim()==='عرض الملف الشخصي'&&e.children.length===0); if(!a.length) return 'nf'; a[a.length-1].click(); return 'ok';});
   await sleep(2500);
   return {click:r, len:await p.evaluate(()=>document.body.innerText.length), errs:[...errs]};
 }
 await boot(1440,900,false);
 console.log('1440',JSON.stringify(await openProfile()));
 await p.screenshot({path:'/downloads/v2/PROF-1440.png'});
 await boot(390,844,true);
 console.log('390',JSON.stringify(await openProfile()));
 await p.screenshot({path:'/downloads/v2/PROF-390.png'});
 await br.close();
})().catch(e=>{console.error('ERR',e.message);process.exit(1)});
