const puppeteer=require('puppeteer-core');
const B='https://sawalef-v2.onrender.com';
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
 const br=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--disable-dev-shm-usage']});
 const p=await br.newPage();
 await p.setViewport({width:1440,height:900});
 await p.goto(B+'/',{waitUntil:'networkidle2',timeout:90000});
 const api=await p.evaluate(async()=>{
   localStorage.setItem('codely-ver','adv');
   await fetch('/api/auth/guest',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({name:'متجر'+String(Date.now()%99999),gender:1})});
   const post=(u,b)=>fetch(u,{method:'POST',headers:{'content-type':'application/json'},credentials:'include',body:JSON.stringify(b||{})}).then(r=>r.json());
   const get=u=>fetch(u,{credentials:'include'}).then(r=>r.json());
   const before=await get('/api/shop');
   const res={};
   res.items=before.items.length;
   res.sections=(before.sections||[]).map(s=>s.kind+':'+s.name);
   await post('/api/shop/frame',{code:'look_gold'});
   await post('/api/shop/bg',{code:'bg_d_royal'});
   await post('/api/shop/wear',{slot:'fx',code:'fx_glow'});
   await post('/api/shop/wear',{slot:'confetti',code:'cf_stars'});
   await post('/api/shop/wear',{slot:'bubble',code:'bb_gold'});
   await post('/api/shop/wear',{slot:'pbg',code:'pb_night'});
   await post('/api/shop/wear',{slot:'entrance',code:'en_gold'});
   await post('/api/shop/wear',{slot:'badge',code:'bd_star'});
   await post('/api/shop/title',{text:'نجم سوالف',color:'#b91c1c'});
   const buy=await post('/api/shop/buy',{code:'bd_heart'});
   const after=await get('/api/shop');
   res.state={frame:after.frame,bg:after.bg,title:after.title,wears:after.wears,purchases:(after.purchases||[]).map(x=>x.code)};
   res.buyOk=!!(buy&&!buy.error);
   return res;
 });
 await p.reload({waitUntil:'networkidle2',timeout:90000});
 await sleep(3000);
 await p.evaluate(()=>{const c=document.querySelector('.rcard');c&&c.click();});
 await sleep(2500);
 for(let k=0;k<3;k++){const closed=await p.evaluate(()=>{const o=[...document.querySelectorAll('.overlay')].filter(x=>x.offsetParent);if(!o.length)return false;for(const s of o){const c=[...s.querySelectorAll('button')].find(b=>/^(إلغاء|إغلاق)$/.test((b.textContent||'').trim()));if(c){c.click();return true;}}return false;});if(!closed)break;await sleep(600);}
 await p.evaluate(()=>{const b=[...document.querySelectorAll('header button, header a, .topbar button, .topbar a')].find(e=>/المتجر/.test(e.getAttribute('title')||''));b&&b.click();});
 await sleep(2500);
 await p.screenshot({path:'/downloads/v2/STORE-1440-home.png'});
 const tabs=await p.evaluate(()=>[...document.querySelectorAll('.overlay button')].map(b=>(b.textContent||'').replace(/\s+/g,' ').trim().slice(0,18)).filter(Boolean));
 const shots=[];
 for(const label of ['الإطارات','خلفيات الأسماء','تأثيرات الأسماء','القصاصات','فقاعات المحادثة','لقبك الخاص','خلفيات الملف الشخصي','تأثيرات الدخول','الشارات التجميلية','حزم التميز']){
   const ok=await p.evaluate((l)=>{const b=[...document.querySelectorAll('.overlay button')].find(e=>(e.textContent||'').includes(l));if(b){b.click();return true;}return false;},label);
   await sleep(1400);
   const name=label.replace(/[^\u0621-\u064A]/g,'');
   await p.screenshot({path:`/downloads/v2/STORE-${name}.png`});
   const info=await p.evaluate(()=>({items:document.querySelectorAll('.zfsq').length,txt:(document.querySelector('.overlay')?.innerText||'').replace(/\s+/g,' ').slice(0,120)}));
   shots.push({label,ok,items:info.items,txt:info.txt});
   // ارجع للمتجر
   const back=await p.evaluate(()=>{const b=[...document.querySelectorAll('.overlay button')].find(e=>/^عودة|chevron_right/.test((e.textContent||'').trim()));if(b){b.click();return true;}return false;});
   await sleep(900);
 }
 await br.close();
 console.log(JSON.stringify({api,tabs:tabs.slice(0,24),shots},null,1));
})().catch(e=>{console.error('ERR',e.message);process.exit(1)});
