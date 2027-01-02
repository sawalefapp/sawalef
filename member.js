const puppeteer=require('puppeteer-core');
const B='https://sawalef-v2.onrender.com';
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const NAME=process.env.MNAME||('hoss_m'+String(Date.now()%9999));
const PW='Hossam!2027x';
(async()=>{
 const br=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--disable-dev-shm-usage']});
 const out=[];
 for(const [ed,w] of (process.env.COMBOS||'adv:1440,adv:390,basic:1440,basic:390').split(',').map(x=>x.split(':'))){
  const p=await br.newPage(); await p.setViewport({width:+w,height:+w>500?900:844});
  const errs=[]; p.on('pageerror',e=>errs.push(String(e.message).slice(0,90)));
  await p.goto(B+'/',{waitUntil:'networkidle2',timeout:90000});
  await p.evaluate(ed=>localStorage.setItem('codely-ver',ed),ed);
  const reg=await p.evaluate(async({n,pw})=>{
    const r=await fetch('/api/auth/register',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({name:n,password:pw,gender:1})});
    return {st:r.status,body:await r.json().catch(()=>null)};
  },{n:NAME,pw:PW});
  await p.reload({waitUntil:'networkidle2',timeout:90000}); await sleep(2800);
  const me=await p.evaluate(()=>fetch('/api/me',{credentials:'include'}).then(r=>r.json()).then(j=>({name:(j.user||j).name,guest:(j.user||j).isGuest})).catch(()=>null));
  await p.evaluate(()=>{const c=document.querySelector('.rcard');c&&c.click();}); await sleep(2300);
  for(let k=0;k<3;k++){const c=await p.evaluate(()=>{const b=[...document.querySelectorAll('button')].find(x=>/^(إغلاق|لاحقاً|إلغاء)$/.test((x.textContent||'').trim())&&x.offsetParent);if(b){b.click();return true;}return false;});if(!c)break;await sleep(600);}
  const clicked=await p.evaluate(()=>{const b=[...document.querySelectorAll('button,a,[role=button]')].find(x=>/ملفي الشخصي|الملف الشخصي/.test((x.textContent||'').trim())&&x.offsetParent);if(b){b.click();return true;}return false;});
  await sleep(2200);
  const st=await p.evaluate(()=>({overlay:(document.querySelector('.overlay')?.innerText||'').replace(/\s+/g,' ').slice(0,120),len:document.body.innerText.length,ovf:document.documentElement.scrollWidth>window.innerWidth+2}));
  await p.screenshot({path:`/downloads/v2/M-${ed}-${w}-profile.png`});
  out.push({ed,w,regSt:reg.st,name:me&&me.name,clicked,...st,errs:errs.splice(0)});
  await p.close();
 }
 console.log(JSON.stringify({NAME,out},null,1));
 await br.close(); process.exit(0);
})().catch(e=>{console.error('FAIL',e.message);process.exit(1);});
