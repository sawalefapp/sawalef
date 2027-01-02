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
  await p.evaluate(async(ed)=>{localStorage.setItem('codely-ver',ed);await fetch('/api/auth/guest',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({name:'ملفي'+String(Date.now()%9999),gender:1})});},ed);
  await p.reload({waitUntil:'networkidle2',timeout:90000}); await sleep(2500);
  await p.evaluate(()=>{const c=document.querySelector('.rcard');c&&c.click();}); await sleep(2300);
  const ok=await p.evaluate(()=>{const b=document.querySelector('.z5pq');if(b){b.click();return true;}return false;});
  await sleep(2000);
  const st=await p.evaluate(()=>({hasOverlay:!!document.querySelector('.overlay'),len:document.body.innerText.length,ovf:document.documentElement.scrollWidth>window.innerWidth+2,
    hasProfile:/الملف الشخصي|ملفي|تعديل/.test(document.body.innerText)}));
  await p.screenshot({path:`/downloads/v2/P-${ed}-${w}.png`});
  out.push({ed,w,ok,...st,errs:errs.splice(0)});
  await p.close();
 }
 console.log(JSON.stringify(out));
 await br.close(); process.exit(0);
})().catch(e=>{console.error('FAIL',e.message);process.exit(1);});
