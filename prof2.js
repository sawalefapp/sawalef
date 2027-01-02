const puppeteer=require('puppeteer-core');
const B='https://sawalef-v2.onrender.com';
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
 const br=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--disable-dev-shm-usage']});
 const out=[];
 for(const [ed,w] of [['adv',1440],['adv',390],['basic',1440],['basic',390]]){
  const p=await br.newPage(); await p.setViewport({width:w,height:w>500?900:844});
  const errs=[]; p.on('pageerror',e=>errs.push(String(e.message).slice(0,90)));
  await p.goto(B+'/',{waitUntil:'networkidle2',timeout:90000});
  await p.evaluate(async(ed)=>{localStorage.setItem('codely-ver',ed);await fetch('/api/auth/guest',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({name:'بروف'+String(Date.now()%9999),gender:1})});},ed);
  await p.reload({waitUntil:'networkidle2',timeout:90000}); await sleep(2500);
  await p.evaluate(()=>{const c=document.querySelector('.rcard');c&&c.click();}); await sleep(2300);
  const clicked=await p.evaluate(()=>{const b=[...document.querySelectorAll('button,a,[role=button]')].find(x=>/ملفي الشخصي|الملف الشخصي/.test((x.textContent||'').trim())&&x.offsetParent);if(b){b.click();return (b.textContent||'').trim().slice(0,20);}return null;});
  await sleep(2200);
  const st=await p.evaluate(()=>({overlayText:(document.querySelector('.overlay')?.innerText||'').replace(/\s+/g,' ').slice(0,90),len:document.body.innerText.length,ovf:document.documentElement.scrollWidth>window.innerWidth+2}));
  await p.screenshot({path:`/downloads/v2/PR-${ed}-${w}.png`});
  out.push({ed,w,clicked,...st,errs:errs.splice(0)});
  await p.close();
 }
 console.log(JSON.stringify(out,null,1));
 await br.close(); process.exit(0);
})().catch(e=>{console.error('FAIL',e.message);process.exit(1);});
