const puppeteer=require('puppeteer-core');
const B='https://sawalef-v2.onrender.com';
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const kinds=['frame','bg','fx','confetti','bubble','title','pbg','entrance','badge','pack','gifts'];
(async()=>{
 const br=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--disable-dev-shm-usage']});
 const p=await br.newPage();
 await p.setViewport({width:1440,height:900});
 await p.goto(B+'/',{waitUntil:'networkidle2',timeout:90000});
 await p.evaluate(async()=>{localStorage.setItem('codely-ver','adv');await fetch('/api/auth/guest',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({name:'مطبق'+String(Date.now()%99999),gender:1})});});
 await p.reload({waitUntil:'networkidle2',timeout:90000});
 await sleep(2800);
 await p.evaluate(()=>{const c=document.querySelector('.rcard');c&&c.click();});
 await sleep(2500);
 for(let k=0;k<3;k++){const closed=await p.evaluate(()=>{const o=[...document.querySelectorAll('.overlay')].filter(x=>x.offsetParent);if(!o.length)return false;for(const s of o){const c=[...s.querySelectorAll('button')].find(b=>/^(إلغاء|إغلاق)$/.test((b.textContent||'').trim()));if(c){c.click();return true;}}return false;});if(!closed)break;await sleep(600);}
 const openStore=async()=>{
   await p.evaluate(()=>{const b=[...document.querySelectorAll('header button, header a')].find(e=>/المتجر/.test(e.getAttribute('title')||''));b&&b.click();});
   await sleep(1600);
 };
 await openStore();
 const out={};
 for(const k of kinds){
   const opened=await p.evaluate((kind)=>{const b=document.querySelector('.shx-card.c-'+kind);if(!b)return false;b.click();return true;},k);
   await sleep(1500);
   const before=await p.evaluate(()=>fetch('/api/shop',{credentials:'include'}).then(r=>r.json()));
   const info=await p.evaluate(()=>({n:document.querySelectorAll('.zfsq').length, txt:(document.querySelector('.overlay')?.innerText||'').replace(/\s+/g,' ').slice(0,90)}));
   await p.screenshot({path:`/downloads/v2/SEC-${k}.png`});
   // اضغط أول عنصر للشراء/التطبيق
   const clicked=await p.evaluate(()=>{
     const card=document.querySelector('.zfsq');
     if(!card) return 'no-card';
     const btn=[...card.querySelectorAll('button')].filter(b=>!/إزالة/.test(b.textContent||'')).pop();
     if(!btn) return 'no-btn';
     const t=(btn.textContent||'').replace(/\s+/g,' ').trim().slice(0,14);
     btn.click(); return t;
   });
   await sleep(2000);
   const after=await p.evaluate(()=>fetch('/api/shop',{credentials:'include'}).then(r=>r.json()));
   out[k]={opened,items:info.n,txt:info.txt,clicked,
     changed:{frame:before.frame!==after.frame,bg:before.bg!==after.bg,title:JSON.stringify(before.title)!==JSON.stringify(after.title),wears:JSON.stringify(before.wears)!==JSON.stringify(after.wears),purchases:(after.purchases||[]).length},
     now:{frame:after.frame,bg:after.bg,title:after.title,wears:after.wears,purch:(after.purchases||[]).map(x=>x.code)}};
   // ارجع للمتجر
   const back=await p.evaluate(()=>{const b=[...document.querySelectorAll('.overlay button')].find(e=>/^عودة$/.test((e.textContent||'').trim())||e.getAttribute('aria-label')==='عودة');if(b){b.click();return true;}return false;});
   await sleep(1000);
   if(!back){ await openStore(); }
 }
 await br.close();
 console.log(JSON.stringify(out,null,1));
})().catch(e=>{console.error('ERR',e.message);process.exit(1)});
