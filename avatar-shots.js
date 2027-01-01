const puppeteer=require('puppeteer-core');
const B='https://sawalef-v2.onrender.com';
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
 const br=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--disable-dev-shm-usage']});
 const p=await br.newPage(); const errs=[];
 p.on('pageerror',e=>errs.push(String(e.message).slice(0,80)));
 await p.setViewport({width:1440,height:900});
 await p.goto(B+'/',{waitUntil:'networkidle2',timeout:90000});
 await p.evaluate(async()=>{localStorage.setItem('codely-ver','adv');
   await fetch('/api/auth/guest',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({name:'شيت'+String(Date.now()%9999),gender:1})});});
 await p.reload({waitUntil:'networkidle2',timeout:90000});
 await sleep(3200);
 await p.evaluate(()=>{const c=document.querySelector('.rcard');c&&c.click();});
 await sleep(2600);
 const out=[];
 for(const tab of ['الافتراضية','الطبيعة','أخرى']){
   const n=await p.evaluate(async(t)=>{
     const sheet=[...document.querySelectorAll('.overlay')].filter(o=>o.offsetParent&&/تغيير الصورة/.test(o.textContent||''))[0];
     if(!sheet) return -1;
     const b=[...sheet.querySelectorAll('button')].find(x=>(x.textContent||'').trim()===t);
     if(b){b.click();await new Promise(r=>setTimeout(r,1200));}
     const imgs=[...sheet.querySelectorAll('img')].filter(i=>/default_images\/avatar/.test(i.src)&&i.getBoundingClientRect().height>0);
     return imgs.length;
   },tab);
   out.push({tab,n});
   const name=tab==='الافتراضية'?'default':(tab==='الطبيعة'?'nature':'other');
   await p.screenshot({path:`/downloads/v2/AVSHEET-${name}.png`});
 }
 console.log(JSON.stringify({out,errs:errs.slice(0,2)}));
 await br.close();
})().catch(e=>{console.error('ERR',e.message);process.exit(1)});
