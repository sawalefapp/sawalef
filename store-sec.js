const puppeteer=require('puppeteer-core');
const B='https://sawalef-v2.onrender.com';
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const kinds=['frame','bg','fx','confetti','bubble','title','pbg','entrance','badge','pack','gifts'];
(async()=>{
 const br=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--disable-dev-shm-usage']});
 const p=await br.newPage();
 await p.setViewport({width:1440,height:900});
 await p.goto(B+'/',{waitUntil:'networkidle2',timeout:90000});
 await p.evaluate(async()=>{localStorage.setItem('codely-ver','adv');await fetch('/api/auth/guest',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({name:'اقسام'+String(Date.now()%99999),gender:1})});});
 await p.reload({waitUntil:'networkidle2',timeout:90000});
 await sleep(2800);
 await p.evaluate(()=>{const c=document.querySelector('.rcard');c&&c.click();});
 await sleep(2500);
 for(let k=0;k<3;k++){const closed=await p.evaluate(()=>{const o=[...document.querySelectorAll('.overlay')].filter(x=>x.offsetParent);if(!o.length)return false;for(const s of o){const c=[...s.querySelectorAll('button')].find(b=>/^(إلغاء|إغلاق)$/.test((b.textContent||'').trim()));if(c){c.click();return true;}}return false;});if(!closed)break;await sleep(600);}
 const out={};
 for(const k of kinds){
   const ok=await p.evaluate((kind)=>{
     const st=[...document.querySelectorAll('header button, header a')].find(e=>/المتجر/.test(e.getAttribute('title')||''));
     if(st) st.click();
     return !!st;
   },k);
   await sleep(1600);
   const opened=await p.evaluate((kind)=>{const b=document.querySelector('.shx-card.c-'+kind);if(!b)return false;b.click();return true;},k);
   await sleep(1600);
   const before=await p.evaluate(()=>fetch('/api/shop',{credentials:'include'}).then(r=>r.json()));
   const info=await p.evaluate(()=>({n:document.querySelectorAll('.overlay section button, .overlay section [role=button]').length, txt:(document.querySelector('.overlay')?.innerText||'').replace(/\s+/g,' ').slice(0,80)}));
   await p.screenshot({path:`/downloads/v2/S2-${k}.png`});
   // جرّب أول عنصر في القسم
   const clicked=await p.evaluate(()=>{
     const sec=document.querySelector('.overlay section');
     if(!sec) return 'no-section';
     const cands=[...sec.querySelectorAll('button')].filter(b=>!/عودة|إغلاق|إلغاء|المتجر|مشترياتي|شراء رصيد|شحن الرصيد/.test((b.textContent||'')));
     if(!cands.length) return 'no-item-btn';
     const b=cands[0];
     const t=(b.textContent||'').replace(/\s+/g,' ').trim().slice(0,16);
     b.click(); return t;
   });
   await sleep(1500);
   const mid=await p.evaluate(()=>fetch('/api/shop',{credentials:'include'}).then(r=>r.json()));
   // لو فيه زر حفظ/تطبيق اضغطه
   const saved=await p.evaluate(()=>{
     const sec=document.querySelector('.overlay section');
     if(!sec) return 'no-section';
     const b=[...sec.querySelectorAll('button')].find(x=>/^(حفظ|تطبيق|ارتدِ|شراء|تفعيل)$/.test((x.textContent||'').trim()));
     if(!b) return 'no-save';
     b.click(); return 'saved';
   });
   await sleep(1800);
   const after=await p.evaluate(()=>fetch('/api/shop',{credentials:'include'}).then(r=>r.json()));
   out[k]={storeOpened:ok,sectionOpened:opened,btns:info.n,head:info.txt,clicked,saved,
     changed:{frame:before.frame!==after.frame,bg:before.bg!==after.bg,title:JSON.stringify(before.title)!==JSON.stringify(after.title),wears:JSON.stringify(before.wears)!==JSON.stringify(after.wears),purch:(after.purchases||[]).length-(before.purchases||[]).length},
     now:{frame:after.frame,bg:after.bg,title:after.title,wears:after.wears}};
   // اقفل الشيت
   await p.evaluate(()=>{const b=document.querySelector('.overlay button[aria-label="عودة"]'); if(b)b.click();});
   await sleep(500);
   await p.evaluate(()=>{const b=[...document.querySelectorAll('.overlay button')].find(x=>x.getAttribute('aria-label')==='عودة'||/^إغلاق$/.test((x.textContent||'').trim()));if(b)b.click();});
   await sleep(600);
 }
 await br.close();
 console.log(JSON.stringify(out,null,1));
})().catch(e=>{console.error('ERR',e.message);process.exit(1)});
