const puppeteer=require('puppeteer-core');
const B='https://sawalef-v2.onrender.com';
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
 const br=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--disable-dev-shm-usage']});
 const p=await br.newPage(); await p.setViewport({width:1440,height:900});
 const errs=[]; p.on('pageerror',e=>errs.push(String(e.message).slice(0,90)));
 await p.goto(B+'/',{waitUntil:'networkidle2',timeout:90000});
 await p.evaluate(()=>localStorage.setItem('codely-ver','adv'));
 await p.reload({waitUntil:'networkidle2',timeout:90000}); await sleep(2500);
 const opened=await p.evaluate(()=>{const b=[...document.querySelectorAll('button')].find(x=>/دخول الأعضاء/.test(x.textContent||''));if(b){b.click();return true;}return false;});
 await sleep(1500);
 const fields=await p.evaluate(()=>[...document.querySelectorAll('input')].map(i=>({name:i.name,ph:i.placeholder,type:i.type})));
 const filled=await p.evaluate(()=>{
   const ins=[...document.querySelectorAll('input')];
   const u=ins.find(i=>/user|name|اسم/i.test(i.name+i.placeholder+i.type))||ins[0];
   const pw=ins.find(i=>i.type==='password')||ins[1];
   const set=(el,v)=>{const proto=el.tagName==='INPUT'?HTMLInputElement.prototype:null;Object.getOwnPropertyDescriptor(proto,'value').set.call(el,v);el.dispatchEvent(new Event('input',{bubbles:true}));el.dispatchEvent(new Event('change',{bubbles:true}));};
   if(u)set(u,'admin'); if(pw)set(pw,'admin12345');
   return {u:!!u,pw:!!pw};
 });
 await sleep(400);
 const sent=await p.evaluate(()=>{const b=[...document.querySelectorAll('button[type=submit],button')].find(x=>/^(دخول|تسجيل الدخول|دخول الآن)$/.test((x.textContent||'').trim()));if(b){b.click();return (b.textContent||'').trim();}return 'no-btn';});
 await sleep(3000);
 const st=await p.evaluate(async()=>{const me=await fetch('/api/me',{credentials:'include'}).then(r=>r.json()).catch(()=>null);return {me:(me&&(me.user||me).name)||null,hasNav:!!document.querySelector('header button[title="الحائط"]'),len:document.body.innerText.length};});
 await p.screenshot({path:'/downloads/v2/F3-login-1440.png'});
 console.log(JSON.stringify({opened,fields,filled,sent,st,errs}));
 await br.close(); process.exit(0);
})().catch(e=>{console.error('FAIL',e.message);process.exit(1);});
