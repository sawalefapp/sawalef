const puppeteer=require('puppeteer-core');
const B='https://sawalef-v2.onrender.com';
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
 const br=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--disable-dev-shm-usage']});
 const p=await br.newPage();
 const out={};
 for(const [w,h,tag] of [[390,844,'m'],[1440,900,'d']]){
  await p.setViewport({width:w,height:h});
  await p.goto(B+'/',{waitUntil:'networkidle2',timeout:90000});
  await p.evaluate(async()=>{
    localStorage.setItem('codely-ver','adv');
    await fetch('/api/auth/guest',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({name:'اطار'+String(Date.now()%99999),gender:1})});
    await fetch('/api/shop/frame',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({code:'look_gold'})});
  });
  await p.reload({waitUntil:'networkidle2',timeout:90000});
  await sleep(3000);
  await p.evaluate(()=>{const c=document.querySelector('.rcard');c&&c.click();});
  await sleep(3000);
  for(let k=0;k<3;k++){const closed=await p.evaluate(()=>{const o=[...document.querySelectorAll('.overlay')].filter(x=>x.offsetParent);if(!o.length)return false;for(const s of o){const c=[...s.querySelectorAll('button')].find(b=>/^(إلغاء|إغلاق)$/.test((b.textContent||'').trim()));if(c){c.click();return true;}}return false;});if(!closed)break;await sleep(700);}
  // افتح لوحة الأعضاء/المتصلين
  const opened=await p.evaluate(()=>{
    const b=[...document.querySelectorAll('button')].find(e=>/^المتصلون/.test(e.getAttribute('aria-label')||''));
    if(b){b.click();return true;}
    const t=[...document.querySelectorAll('button')].find(e=>/قائمة الغرف|قائمة الأفر/.test(e.textContent||''));
    if(t){t.click();return true;}
    return false;
  });
  await sleep(1500);
  await p.screenshot({path:`/downloads/v2/FR2-${tag}-panel.png`});
  // شيت الأعضاء لو فيه تبويب
  const usersTab=await p.evaluate(()=>{const b=[...document.querySelectorAll('button')].find(e=>/^(الأعضاء|المتصلون|قائمة الأعضاء)$/.test((e.textContent||'').trim()));if(b){b.click();return true;}return false;});
  await sleep(1200);
  await p.screenshot({path:`/downloads/v2/FR2-${tag}-users.png`});
  out[tag]=await p.evaluate(()=>({
    fr:[...document.querySelectorAll('.fr')].map(e=>e.tagName+'.'+String(e.className).slice(0,34)),
    comp:document.querySelector('.z4kq')?document.querySelector('.z4kq').innerHTML.slice(0,120):null
  }));
  out[tag].opened=opened; out[tag].usersTab=usersTab;
 }
 await br.close();
 console.log(JSON.stringify(out,null,1));
})().catch(e=>{console.error('ERR',e.message);process.exit(1)});
