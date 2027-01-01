const puppeteer=require('puppeteer-core');
const B='https://sawalef-v2.onrender.com';
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const args=['--no-sandbox','--disable-dev-shm-usage','--use-fake-ui-for-media-stream','--use-fake-device-for-media-stream','--autoplay-policy=no-user-gesture-required','--disable-background-timer-throttling','--disable-renderer-backgrounding'];
(async()=>{
 const br=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args});
 const p=await br.newPage(); await p.setViewport({width:1440,height:900});
 await p.goto(B+'/',{waitUntil:'networkidle2',timeout:90000});
 await p.evaluate(async(n)=>{localStorage.setItem('codely-ver','adv');await fetch('/api/auth/guest',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({name:n,gender:1})});},'بروب'+String(Date.now()%9999));
 await p.reload({waitUntil:'networkidle2',timeout:90000});
 await sleep(3500);
 for(let k=0;k<4;k++){await p.evaluate(()=>{const b=[...document.querySelectorAll('button')].find(x=>/^(إغلاق|متابعة)$/.test((x.textContent||'').trim()));b&&b.click();});await sleep(500);}
 const cards=await p.evaluate(()=>[...document.querySelectorAll('.rcard,button')].slice(0,40).map(e=>({t:(e.textContent||'').trim().slice(0,30),c:String(e.className).slice(0,30)})));
 console.log('cards',JSON.stringify(cards.slice(0,12)));
 const opened=await p.evaluate(async()=>{
   const tab=document.querySelector('.rt-voice'); if(tab) tab.click();
   await new Promise(r=>setTimeout(r,800));
   const cards=[...document.querySelectorAll('.rcard')];
   const t=cards.find(c=>/صوت/.test(c.textContent||''))||cards[0];
   if(!t) return 'no-cards';
   t.click(); return 'clicked:'+(t.textContent||'').slice(0,20);
 });
 console.log('open room:',opened);
 await sleep(4000);
 const info=await p.evaluate(()=>({
   url:location.pathname,
   micish:[...document.querySelectorAll('*')].filter(e=>/mic|seat|مايك|مقعد/i.test(String(e.className)+' '+(e.getAttribute&&e.getAttribute('aria-label')||''))).slice(0,12).map(e=>({tag:e.tagName,c:String(e.className).slice(0,40),t:(e.textContent||'').trim().slice(0,24)})),
   buttons:[...document.querySelectorAll('button')].map(b=>({al:b.getAttribute('aria-label')||'',t:(b.textContent||'').trim().slice(0,20),c:String(b.className).slice(0,26)}).cl={}).length
 }));
 console.log('micish',JSON.stringify(info.micish));
 await p.screenshot({path:'/downloads/v2/VOICE-probe.png'});
 await br.close();
})().catch(e=>{console.error('ERR',e.message);process.exit(1)});
