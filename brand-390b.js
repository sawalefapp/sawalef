const puppeteer=require('puppeteer-core');
const B='https://sawalef-v2.onrender.com';
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
 const br=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--disable-dev-shm-usage']});
 const p=await br.newPage(); await p.setViewport({width:390,height:844});
 // سبلاش التطبيق: صورة سريعة بعد تحميل الـJS
 await p.goto(B+'/',{waitUntil:'domcontentloaded',timeout:60000});
 await sleep(700);
 await p.screenshot({path:'/downloads/v2/BRAND-splash-390.png'});
 await sleep(3000);
 await p.evaluate(async(n)=>{localStorage.setItem('codely-ver','adv');await fetch('/api/auth/guest',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({name:n,gender:1})});},'عضو 35808');
 await p.reload({waitUntil:'networkidle2',timeout:90000});
 await sleep(3500);
 for(let k=0;k<4;k++){await p.evaluate(()=>{const b=[...document.querySelectorAll('button')].find(x=>/^(إغلاق|متابعة)$/.test((x.textContent||'').trim()));b&&b.click();});await sleep(400);}
 await p.evaluate(()=>{const c=document.querySelector('.rcard');c&&c.click();});
 await sleep(4000);
 const btns=await p.evaluate(()=>[...document.querySelectorAll('button')].map(b=>({t:(b.textContent||'').trim().slice(0,16),al:b.getAttribute('aria-label')||'',c:String(b.className).slice(0,24)})).filter(x=>x.t||x.al).slice(0,25));
 console.log(JSON.stringify(btns));
 await p.screenshot({path:'/downloads/v2/BRAND-room-390.png'});
 await br.close();
})().catch(e=>{console.error('ERR',e.message);process.exit(1)});
