const puppeteer=require('puppeteer-core');
const B='https://sawalef-v2.onrender.com';
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
 const br=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--disable-dev-shm-usage']});
 const p=await br.newPage(); const errs=[]; const reqs=[];
 p.on('pageerror',e=>errs.push(String(e.message).slice(0,90)));
 p.on('request',r=>{if(r.url().includes('/api/profile'))reqs.push(r.method()+' '+r.url().replace(B,'')+' '+(r.postData()||'').slice(0,80));});
 await p.setViewport({width:1440,height:900});
 await p.goto(B+'/',{waitUntil:'networkidle2',timeout:90000});
 await p.evaluate(async()=>{localStorage.setItem('codely-ver','adv');
   await fetch('/api/auth/guest',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({name:'صورة'+String(Date.now()%9999),gender:1})});});
 await p.reload({waitUntil:'networkidle2',timeout:90000});
 await sleep(3200);
 await p.evaluate(()=>{const c=document.querySelector('.rcard');c&&c.click();});
 await sleep(2500);
 const counts={};
 for(const tab of ['الافتراضية','الطبيعة','أخرى']){
   const n=await p.evaluate(async(t)=>{
     const sheet=[...document.querySelectorAll('.overlay')].filter(o=>o.offsetParent&&/تغيير الصورة/.test(o.textContent||''))[0];
     if(!sheet) return -1;
     const b=[...sheet.querySelectorAll('button')].find(x=>(x.textContent||'').trim()===t);
     if(b){b.click();await new Promise(r=>setTimeout(r,900));}
     return [...sheet.querySelectorAll('img')].filter(i=>/default_images\/avatar/.test(i.src)).length;
   },tab);
   counts[tab]=n;
 }
 // اختار أول صورة من الطبيعة
 const picked=await p.evaluate(async()=>{
   const sheet=[...document.querySelectorAll('.overlay')].filter(o=>o.offsetParent&&/تغيير الصورة/.test(o.textContent||''))[0];
   const b=[...sheet.querySelectorAll('button')].find(x=>(x.textContent||'').trim()==='الطبيعة');
   b&&b.click(); await new Promise(r=>setTimeout(r,900));
   const img=[...sheet.querySelectorAll('img')].filter(i=>/default_images\/avatar/.test(i.src))[0];
   if(!img) return null;
   img.click(); await new Promise(r=>setTimeout(r,900));
   const save=[...sheet.querySelectorAll('button')].find(x=>/^(حفظ|تم|اختيار)$/.test((x.textContent||'').trim()));
   if(save){save.click(); await new Promise(r=>setTimeout(r,1800));}
   return img.src.split('/').pop();
 });
 await sleep(1200);
 const me=await p.evaluate(async()=>{const r=await fetch('/api/me');const j=await r.json();return j.user?j.user.avatar:null;});
 console.log(JSON.stringify({counts,picked,meAvatar:me,reqs:reqs.slice(-4),errs:errs.slice(0,2)}));
 await p.screenshot({path:'/downloads/v2/AVATAR-PICK-1440.png'});
 await br.close();
})().catch(e=>{console.error('ERR',e.message);process.exit(1)});
