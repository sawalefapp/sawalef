const puppeteer=require('puppeteer-core');
const B='https://sawalef-v2.onrender.com';
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const args=['--no-sandbox','--disable-dev-shm-usage'];
(async()=>{
 const br=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args});
 const p=await br.newPage(); await p.setViewport({width:1440,height:900});
 let errs=[];
 p.on('pageerror',e=>errs.push(String(e.message).slice(0,90)));
 p.on('console',m=>{if(m.type()==='error'&&!/401/.test(m.text()))errs.push('c:'+m.text().slice(0,80));});
 async function boot(){
   await p.goto(B+'/',{waitUntil:'networkidle2',timeout:90000});
   await p.evaluate(async()=>{localStorage.setItem('codely-ver','adv');
     await fetch('/api/auth/guest',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({name:'لف'+String(Date.now()%9999),gender:1})});});
   await p.reload({waitUntil:'networkidle2',timeout:90000});
   await sleep(3000);
   await p.evaluate(()=>{const c=document.querySelector('.rcard');c&&c.click();});
   await sleep(2000);
 }
 async function step(label, fn){
   errs=[]; await boot(); await fn(); await sleep(2200);
   const len=await p.evaluate(()=>document.body.innerText.length);
   console.log(label,'| bodyLen',len,'| errs',JSON.stringify(errs.slice(0,2)));
 }
 const clickText=(t)=>p.evaluate((t)=>{const a=[...document.querySelectorAll('*')].filter(e=>(e.textContent||'').trim()===t&&e.children.length===0); if(!a.length) return 'nf'; a[a.length-1].click(); return 'ok';},t);
 const clickBtn=(re)=>p.evaluate((r)=>{const b=[...document.querySelectorAll('button')].find(x=>new RegExp(r,'i').test(x.textContent||'')); if(b){b.click();return 'ok';} return 'nf';},re);
 await step('gift-store', async()=>{await clickBtn('gift');});
 await step('gift-mine', async()=>{await clickBtn('gift'); await sleep(1200); await clickText('مشترياتي');});
 await step('gift-topup', async()=>{await clickBtn('gift'); await sleep(1200); await clickText('شراء رصيد');});
 await step('profile', async()=>{
   await p.evaluate(()=>{const b=[...document.querySelectorAll('.zinq, [class*=rk-]')].find(x=>x.offsetParent); b&&b.click();});
 });
 await step('settings', async()=>{await clickBtn('gear_alt');});
 await step('notifs', async()=>{await clickBtn('bell_fill');});
 await step('wall', async()=>{await clickBtn('doc_text_fill');});
 await step('statuses', async()=>{await clickBtn('camera_fill');});
 await br.close();
})().catch(e=>{console.error('ERR',e.message);process.exit(1)});
