const puppeteer=require('puppeteer-core');
const {io}=require('socket.io-client');
const B=process.env.BASE||'https://sawalef-v2.onrender.com';
const ED=(process.env.ED||'adv').split(',');
const WIDTHS=(process.env.W||'1440,390').split(',').map(Number);
const OUT=process.env.OUT||'/downloads/v2';
const DT='n1Ul2CcDs0NgLwFwPZvdTOexyeLunJ3S';
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const call=(sk,ev,p)=>new Promise((res,rej)=>{const t=setTimeout(()=>rej(new Error('to '+ev)),15000);sk.emit(ev,p,a=>{clearTimeout(t);res(a);});});
(async()=>{
 const adm=io(B,{transports:['websocket'],auth:{dt:DT}});
 await new Promise(r=>adm.on('connect',r));
 await call(adm,'room:join',{roomId:1});
 await call(adm,'wall:post',{text:'منشور تجربة على الحائط'}).catch(()=>{});
 await call(adm,'status:new',{text:'حالة تجربة'}).catch(()=>{});
 const br=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--disable-dev-shm-usage']});
 const report=[];
 for(const ed of ED) for(const w of WIDTHS){
  const p=await br.newPage(); await p.setViewport({width:w,height:w>500?900:844,deviceScaleFactor:1});
  const errs=[]; p.on('pageerror',e=>errs.push(String(e.message).slice(0,120)));
  p.on('console',m=>{if(m.type()==='error')errs.push('console:'+String(m.text()).slice(0,120));});
  await p.goto(B+'/',{waitUntil:'networkidle2',timeout:90000});
  await p.evaluate(async(ed)=>{localStorage.setItem('codely-ver',ed);await fetch('/api/auth/guest',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({name:'جولة'+String(Date.now()%9999),gender:1})});},ed);
  await p.reload({waitUntil:'networkidle2',timeout:90000}); await sleep(2600);
  const uid=await p.evaluate(()=>fetch('/api/me',{credentials:'include'}).then(r=>r.json()).then(j=>((j.user||j).id)).catch(()=>0));
  if(uid) await call(adm,'pm:send',{peerId:uid,text:'رسالة خاصة تجربة'}).catch(()=>{});
  await p.evaluate(()=>{const c=document.querySelector('.rcard');c&&c.click();}); await sleep(2400);
  for(let k=0;k<3;k++){const cl=await p.evaluate(()=>{const b=[...document.querySelectorAll('button')].find(x=>/^(متابعة|إغلاق|إلغاء|تخطي)$/.test((x.textContent||'').trim())&&x.offsetParent);if(b){b.click();return true;}return false;});if(!cl)break;await sleep(700);}
  const shot=async(name)=>{
    await sleep(1200);
    for(let k=0;k<2;k++){const d=await p.evaluate(()=>{const b=[...document.querySelectorAll('button')].find(x=>/^(لاحقاً|لاحقا|ليس الآن)$/.test((x.textContent||'').trim())&&x.offsetParent);if(b){b.click();return true;}return false;});if(!d)break;await sleep(600);}
    const st=await p.evaluate(()=>({spin:document.querySelectorAll('[class*=spin],[class*=load]').length,
      ovf:document.documentElement.scrollWidth>window.innerWidth+2,
      txt:(document.body.innerText||'').replace(/\s+/g,' ').slice(0,140)}));
    const f=`${OUT}/T-${ed}-${w}-${name}.png`;
    await p.screenshot({path:f});
    report.push({ed,w,page:name,...st,errs:errs.splice(0)});
  };
  await shot('room');
  const navClick=async(title)=>{const ok=await p.evaluate(t=>{const e=[...document.querySelectorAll('header button,header a')].find(x=>(x.getAttribute('title')||'')===t);if(e){e.click();return true;}return false;},title);await sleep(1700);return ok;};
  const esc=async()=>{for(let k=0;k<4;k++){const c=await p.evaluate(()=>{const b=[...document.querySelectorAll('button')].find(x=>/^(عودة|إغلاق|إلغاء|رجوع)$/.test((x.textContent||'').trim())&&x.offsetParent);if(b){b.click();return true;}return false;});if(!c)break;await sleep(700);} await p.keyboard.press('Escape'); await sleep(700);};
  for(const [title,name] of [['الرسائل الخاصة','pm'],['الحالات','statuses'],['الحائط','wall'],['المتجر','store']]){
    const ok=await navClick(title); if(!ok){report.push({ed,w,page:name,missing:'nav '+title});await esc();continue;}
    await shot(name); await esc();
  }
  const profOk=await p.evaluate(()=>{const b=document.querySelector('.z5pq')||[...document.querySelectorAll('aside button,aside a')].find(x=>/الملف|حسابي/.test(x.getAttribute('title')||''));if(b){b.click();return true;}return false;});
  if(profOk){await sleep(1800);await shot('profile');}else report.push({ed,w,page:'profile',missing:'account-btn'});
  await p.close();
 }
 console.log(JSON.stringify(report,null,1));
 adm.close(); await br.close(); process.exit(0);
})().catch(e=>{console.error('FAIL',e.message);process.exit(1);});
