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
  await p.evaluate(async()=>{localStorage.setItem('codely-ver','basic');await fetch('/api/auth/guest',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({name:'قائمة'+String(Date.now()%9999),gender:1})});});
  await p.reload({waitUntil:'networkidle2',timeout:90000}); await sleep(2500);
  await p.evaluate(()=>{const c=document.querySelector('.rcard');c&&c.click();}); await sleep(2300);
  const shot=async(n)=>{await sleep(1500);const st=await p.evaluate(()=>({len:document.body.innerText.length,ovf:document.documentElement.scrollWidth>window.innerWidth+2}));await p.screenshot({path:`/downloads/v2/BM-${w}-${n}.png`});out.push({w,page:n,...st,errs:errs.splice(0)});};
  const opened=await p.evaluate(()=>{const b=document.querySelector('.z5pq')||[...document.querySelectorAll('button,a,[role=button]')].find(x=>/^(القائمة|الملف الشخصي)$/.test((x.textContent||'').trim())&&x.offsetParent);if(b){b.click();return true;}return false;});
  await sleep(1800); await shot('account');
  const items=await p.evaluate(()=>[...document.querySelectorAll('button,a,[role=button]')].map(x=>(x.textContent||'').trim()).filter(t=>t&&t.length<28).slice(0,45));
  const st=await p.evaluate(()=>{const b=[...document.querySelectorAll('button,a,[role=button]')].find(x=>/هدايا|المتجر|متجر/.test((x.textContent||'').trim())&&x.offsetParent);if(b){b.click();return (b.textContent||'').trim();}return null;});
  await sleep(2000); await shot('store');
  out.push({w,opened,clickedStore:st,items});
  await p.close();
 }
 console.log(JSON.stringify(out,null,1));
 await br.close(); process.exit(0);
})().catch(e=>{console.error('FAIL',e.message);process.exit(1);});
