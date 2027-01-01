const puppeteer=require('puppeteer-core');
const B='https://sawalef-v2.onrender.com';
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
 const br=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--disable-dev-shm-usage','--disable-background-timer-throttling']});
 const p=await br.newPage();
 await p.setViewport({width:1440,height:900});
 await p.goto(B+'/',{waitUntil:'networkidle2',timeout:90000});
 const st=await p.evaluate(async()=>{const r=await fetch('/api/auth/login',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({username:'admin',password:'admin12345'})});return r.status;});
 console.log('login',st);
 await p.evaluate(()=>localStorage.setItem('codely-ver','adv'));
 await p.reload({waitUntil:'networkidle2',timeout:90000});
 await sleep(3500);
 for(let k=0;k<5;k++){await p.evaluate(()=>{const b=[...document.querySelectorAll('button')].find(x=>/^(إغلاق|متابعة|✕|×)$/.test((x.textContent||'').trim()));b&&b.click();});await sleep(400);}
 await p.evaluate(()=>{const c=document.querySelector('.rcard');c&&c.click();});
 await sleep(5000);
 const info=await p.evaluate(()=>{
   const rows=[...document.querySelectorAll('.msg')].slice(0,4);
   return rows.map(r=>{
     const l1=r.querySelector('.mline1');
     return {cls:r.className, kids: l1?[...l1.children].map(e=>e.className+':'+(e.textContent||'').trim().slice(0,12)):null,
             html: r.outerHTML.replace(/\s+/g,' ').slice(0,400)};
   });
 });
 console.log(JSON.stringify(info,null,1).slice(0,2500));
 await p.screenshot({path:'/downloads/RANK-1440.png'});
 await p.setViewport({width:390,height:844,isMobile:true,hasTouch:true,deviceScaleFactor:2});
 await sleep(2500);
 await p.screenshot({path:'/downloads/RANK-390.png'});
 await br.close();
})().catch(e=>{console.error('ERR',e.message);process.exit(1)});
