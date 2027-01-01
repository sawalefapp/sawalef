const puppeteer=require('puppeteer-core');
const B='https://sawalef-v2.onrender.com';
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const args=['--no-sandbox','--disable-dev-shm-usage'];
(async()=>{
 const br=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args});
 const p=await br.newPage();
 let errs=[];
 p.on('pageerror',e=>errs.push(String(e.message).slice(0,100)));
 async function boot(w,h,mob){
   await p.setViewport({width:w,height:h,isMobile:!!mob,hasTouch:!!mob});
   await p.goto(B+'/',{waitUntil:'networkidle2',timeout:90000});
   await p.evaluate(async()=>{localStorage.setItem('codely-ver','adv');
     await fetch('/api/auth/guest',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({name:'تحقق'+String(Date.now()%9999),gender:1})});});
   await p.reload({waitUntil:'networkidle2',timeout:90000});
   await sleep(3000);
   await p.evaluate(()=>{const c=document.querySelector('.rcard');c&&c.click();});
   await sleep(2200);
 }
 async function mine(){
   errs=[];
   await p.evaluate(()=>{const b=[...document.querySelectorAll('button')].find(x=>/gift/i.test(x.textContent||''));b&&b.click();});
   await sleep(1200);
   await p.evaluate(()=>{const a=[...document.querySelectorAll('*')].filter(e=>(e.textContent||'').trim()==='مشترياتي'&&e.children.length===0); if(a.length) a[a.length-1].click();});
   await sleep(2000);
   return {len:await p.evaluate(()=>document.body.innerText.length), errs:[...errs]};
 }
 async function profile(){
   errs=[];
   await boot(...(arguments));
   return null;
 }
 await boot(1440,900,false);
 console.log('1440 mine',JSON.stringify(await mine()));
 await p.screenshot({path:'/downloads/v2/FIX-mine-1440.png'});
 // بروفايل من صورة رسالة الأدمن
 errs=[];
 await boot(1440,900,false);
 await p.evaluate(()=>{const b=[...document.querySelectorAll('.mava')].find(x=>x.offsetParent); if(b)b.click();});
 await sleep(2500);
 console.log('1440 profile',JSON.stringify({len:await p.evaluate(()=>document.body.innerText.length), errs:[...errs]}));
 await p.screenshot({path:'/downloads/v2/FIX-profile-1440.png'});
 // موبايل
 await boot(390,844,true);
 console.log('390 mine',JSON.stringify(await mine()));
 await p.screenshot({path:'/downloads/v2/FIX-mine-390.png'});
 errs=[];
 await boot(390,844,true);
 await p.evaluate(()=>{const b=[...document.querySelectorAll('.mava')].find(x=>x.offsetParent); if(b)b.click();});
 await sleep(2500);
 console.log('390 profile',JSON.stringify({len:await p.evaluate(()=>document.body.innerText.length), errs:[...errs]}));
 await p.screenshot({path:'/downloads/v2/FIX-profile-390.png'});
 await br.close();
})().catch(e=>{console.error('ERR',e.message);process.exit(1)});
