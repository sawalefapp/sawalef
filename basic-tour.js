const puppeteer=require('puppeteer-core');
const B='https://sawalef-v2.onrender.com';
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
 const br=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--disable-dev-shm-usage']});
 const out=[];
 for(const w of [1440,390]){
  const p=await br.newPage(); await p.setViewport({width:w,height:w>500?900:844});
  const errs=[]; p.on('pageerror',e=>errs.push(String(e.message).slice(0,90)));
  await p.goto(B+'/',{waitUntil:'networkidle2',timeout:90000});
  await p.evaluate(async()=>{localStorage.setItem('codely-ver','basic');await fetch('/api/auth/guest',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({name:'كلاسيك'+String(Date.now()%9999),gender:1})});});
  await p.reload({waitUntil:'networkidle2',timeout:90000}); await sleep(2600);
  await p.evaluate(()=>{const c=document.querySelector('.rcard');c&&c.click();}); await sleep(2300);
  const dismiss=async()=>{for(let k=0;k<2;k++){const d=await p.evaluate(()=>{const b=[...document.querySelectorAll('button')].find(x=>/^(لاحقاً|لاحقا|ليس الآن|إغلاق|إلغاء)$/.test((x.textContent||'').trim())&&x.offsetParent);if(b){b.click();return true;}return false;});if(!d)break;await sleep(500);}};
  const shot=async(n)=>{await sleep(1500);await dismiss();await sleep(400);const st=await p.evaluate(()=>({spin:document.querySelectorAll('[class*=spin]').length,len:document.body.innerText.length,ovf:document.documentElement.scrollWidth>window.innerWidth+2}));await p.screenshot({path:`/downloads/v2/B-${w}-${n}.png`});out.push({w,page:n,...st,errs:errs.splice(0)});};
  // قائمة النقاط
  const dots=await p.evaluate(()=>{const b=[...document.querySelectorAll('header button,header a')].filter(x=>x.offsetParent);const t=b.map(x=>x.getAttribute('title')||x.textContent.trim().slice(0,14));return t;});
  const clickText=async(re)=>{const ok=await p.evaluate(re=>{const b=[...document.querySelectorAll('button,a,[role=button]')].find(x=>new RegExp(re).test((x.textContent||'').trim())&&x.offsetParent);if(b){b.click();return true;}return false;},re);await sleep(1800);return ok;};
  const back=async()=>{await p.keyboard.press('Escape');await sleep(500);for(let k=0;k<3;k++){const c=await p.evaluate(()=>{const b=[...document.querySelectorAll('button')].find(x=>/^(عودة|رجوع)$/.test((x.textContent||'').trim())&&x.offsetParent);if(b){b.click();return true;}return false;});if(!c)break;await sleep(600);}};
  if(await clickText('الخاص')) await shot('pm');
  await back();
  const more=await clickText('المزيد');
  await shot('menu');
  const items=await p.evaluate(()=>[...document.querySelectorAll('button,a,[role=button]')].map(x=>(x.textContent||'').trim()).filter(t=>t&&t.length<26).slice(0,45));
  if(await clickText('هدايا')) await shot('store');
  await back();
  if(await clickText('المزيد')) await sleep(1200);
  if(await clickText('خيارات الملف|الملف الشخصي')) await shot('profile');
  out.push({w,headerTitles:dots,more,menuItems:items});
  await p.close();
 }
 console.log(JSON.stringify(out,null,1));
 await br.close(); process.exit(0);
})().catch(e=>{console.error('FAIL',e.message);process.exit(1);});
