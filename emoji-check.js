const puppeteer=require('puppeteer-core');
const B='https://sawalef-v2.onrender.com';
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
 const br=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--disable-dev-shm-usage']});
 const p=await br.newPage(); const errs=[];
 p.on('pageerror',e=>errs.push(String(e.message).slice(0,100)));
 await p.setViewport({width:1440,height:900});
 await p.goto(B+'/',{waitUntil:'networkidle2',timeout:90000});
 await p.evaluate(async()=>{localStorage.setItem('codely-ver','adv');
   await fetch('/api/auth/guest',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({name:'ايمو'+String(Date.now()%9999),gender:1})});});
 await p.reload({waitUntil:'networkidle2',timeout:90000});
 await sleep(3200);
 await p.evaluate(()=>{const c=document.querySelector('.rcard');c&&c.click();});
 await sleep(2600);
 const api=await p.evaluate(async()=>{const r=await fetch('/api/emoticons?v=8');const j=await r.json();return {files:j.files&&j.files.length,short:j.short?Object.keys(j.short).length:0,groups:j.groups?j.groups.length:0};});
 // افتح بوكس الإيموجي
 const opened=await p.evaluate(()=>{
   const btn=[...document.querySelectorAll('button')].find(b=>/smiley|emoji/i.test(b.textContent||'')||/إيموجي|رموز/.test(b.getAttribute('aria-label')||''));
   if(!btn) return {err:'no emoji button',labels:[...document.querySelectorAll('button')].map(b=>(b.getAttribute('aria-label')||'').trim()).filter(Boolean).slice(0,20)};
   btn.click(); return {ok:true};
 });
 await sleep(1500);
 const box=await p.evaluate(()=>{
   const imgs=[...document.querySelectorAll('img')].filter(i=>/media\/emoticon/.test(i.src));
   const panel=[...document.querySelectorAll('[class*=emoji],[class*=emoticon],[class*=smiley]')].filter(e=>e.offsetParent);
   return {emojiImgs:imgs.length,panels:panel.length,panelText:panel[0]?(panel[0].innerText||'').slice(0,60):null};
 });
 console.log(JSON.stringify({api,opened,box,errs:errs.slice(0,2)}));
 await p.screenshot({path:'/downloads/v2/EMOJI-1440.png'});
 await br.close();
})().catch(e=>{console.error('ERR',e.message);process.exit(1)});
