const puppeteer=require('puppeteer-core');
const B='https://sawalef-v2.onrender.com';
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const args=['--no-sandbox','--disable-dev-shm-usage','--use-fake-ui-for-media-stream','--use-fake-device-for-media-stream','--autoplay-policy=no-user-gesture-required','--disable-background-timer-throttling','--disable-renderer-backgrounding'];
(async()=>{
 const br=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args});
 const p=await br.newPage(); await p.setViewport({width:1440,height:900});
 const logs=[]; p.on('console',m=>logs.push(m.text().slice(0,120)));
 await p.goto(B+'/',{waitUntil:'networkidle2',timeout:90000});
 const reg=await p.evaluate(async(n)=>{localStorage.setItem('codely-ver','adv');const r=await fetch('/api/auth/register',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({name:n,password:'Test12345',gender:1})});return {status:r.status,body:(await r.text()).slice(0,120)};},'ميك'+String(Date.now()%9999));
 console.log('register',JSON.stringify(reg));
 await p.reload({waitUntil:'networkidle2',timeout:90000});
 await sleep(3500);
 console.log('me',JSON.stringify(await p.evaluate(async()=>{const r=await fetch('/api/me');const j=await r.json();return j.user?{id:j.user.id,guest:j.user.isGuest,rank:j.user.rank}:j;})));
 for(let k=0;k<4;k++){await p.evaluate(()=>{const b=[...document.querySelectorAll('button')].find(x=>/^(إغلاق|متابعة)$/.test((x.textContent||'').trim()));b&&b.click();});await sleep(400);}
 await p.evaluate(()=>{const t=document.querySelector('.rt-voice');t&&t.click();});
 await sleep(1200);
 await p.evaluate(()=>{const c=[...document.querySelectorAll('.rcard')].find(x=>/صوت/.test(x.textContent||''));c&&c.click();});
 await sleep(4500);
 const before=await p.evaluate(()=>({seats:[...document.querySelectorAll('.vb-seat')].length,cls:document.querySelector('.vb-seat')&&document.querySelector('.vb-seat').className}));
 const click1=await p.evaluate(()=>{const s=document.querySelector('.vb-seat');if(!s)return 'none';s.click();return 'clicked-div';});
 await sleep(3000);
 const after=await p.evaluate(()=>({
   cls:[...document.querySelectorAll('.vb-seat')].map(s=>s.className),
   sheet:!!document.querySelector('.sheet-modal,.dialog,[class*=sheet]'),
   sheetTxt:(document.querySelector('.sheet-modal,.dialog')||{}).innerText||'',
   dbg:(window.__rtcDebug||[]).slice(-6),
 }));
 console.log('before',JSON.stringify(before),'click',click1);
 console.log('after',JSON.stringify(after).slice(0,500));
 console.log('logs',JSON.stringify(logs.slice(-6)));
 await br.close();
})().catch(e=>{console.error('ERR',e.message);process.exit(1)});
