const puppeteer=require('puppeteer-core');
const {io}=require('socket.io-client');
const B='https://sawalef-v2.onrender.com';
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
 const DT='n1Ul2CcDs0NgLwFwPZvdTOexyeLunJ3S';
 const adm=io(B,{transports:['websocket'],auth:{dt:DT}});
 const call=(sk,ev,p)=>new Promise((res,rej)=>{const t=setTimeout(()=>rej(new Error('timeout '+ev)),15000);sk.emit(ev,p,(a)=>{clearTimeout(t);res(a);});});
 await new Promise(r=>adm.on('connect',r));
 await call(adm,'room:join',{roomId:1});
 const br=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--disable-dev-shm-usage']});
 const p=await br.newPage();
 const out={};
 for(const [ver,w,h] of [['adv',1440,900],['adv',390,844]]){
  await p.setViewport({width:w,height:h});
  await p.goto(B+'/',{waitUntil:'networkidle2',timeout:90000});
  const g=await p.evaluate(async()=>{
    localStorage.setItem('codely-ver','adv');
    const r=await fetch('/api/auth/guest',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({name:'اطار'+String(Date.now()%99999),gender:1})});
    const j=await r.json();
    await fetch('/api/shop/frame',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({code:'look_gold'})});
    return {id:(j.user||j).id,name:(j.user||j).name};
  });
  await p.reload({waitUntil:'networkidle2',timeout:90000});
  await sleep(3000);
  await p.evaluate(()=>{const c=document.querySelector('.rcard');c&&c.click();});
  await sleep(3000);
  // اقفل أي شيت بيطلع لوحده (شيت الصورة للعضو الجديد)
  for(let k=0;k<3;k++){ const closed=await p.evaluate(()=>{const o=[...document.querySelectorAll('.overlay')].filter(x=>x.offsetParent); if(!o.length) return false; for(const s of o){const c=[...s.querySelectorAll('button')].find(b=>/^(إلغاء|إغلاق)$/.test((b.textContent||'').trim())); if(c){c.click();return true;}} return false;}); if(!closed) break; await sleep(700); }
  await sleep(800);
  await call(adm,'msg:send',{roomId:1,text:'اختبار الإطار '+w});
  await call(adm,'pm:send',{peerId:g.id,text:'رسالة خاصة لاختبار الإطار'});
  await sleep(2500);
  // صورة الغرفة كاملة
  await p.screenshot({path:`/downloads/v2/FR-${w}-room.png`});
  // قائمة الأعضاء
  const memBox=await p.evaluate(()=>{const el=document.querySelector('.z1wq');if(!el)return null;const r=el.getBoundingClientRect();return {x:Math.max(0,r.x-14),y:Math.max(0,r.y-40),width:Math.min(360,r.width+40),height:r.height+60};});
  if(memBox) await p.screenshot({path:`/downloads/v2/FR-${w}-members.png`,clip:memBox});
  // مربع الكتابة
  const compBox=await p.evaluate(()=>{const el=document.querySelector('.z4kq');if(!el)return null;const r=el.getBoundingClientRect();return {x:Math.max(0,r.x-16),y:Math.max(0,r.y-16),width:Math.min(400,r.width+220),height:r.height+32};});
  if(compBox) await p.screenshot({path:`/downloads/v2/FR-${w}-composer.png`,clip:compBox});
  // صف الرسالة
  const msgBox=await p.evaluate(()=>{const rows=[...document.querySelectorAll('.msg')];const el=rows[rows.length-1];if(!el)return null;const r=el.getBoundingClientRect();return {x:Math.max(0,r.x-6),y:Math.max(0,r.y-6),width:Math.min(560,r.width+30),height:r.height+12};});
  if(msgBox) await p.screenshot({path:`/downloads/v2/FR-${w}-msg.png`,clip:msgBox});
  // قائمة المحادثات (الرسائل الخاصة)
  const opened=await p.evaluate(()=>{const b=[...document.querySelectorAll('header button, header a, .topbar button, .topbar a')].find(e=>/الرسائل الخاصة/.test(e.getAttribute('title')||''));if(b){b.click();return true;}return false;});
  await sleep(2000);
  const convBox=await p.evaluate(()=>{const el=document.querySelector('.z1wq')||document.querySelector('.overlay section');if(!el)return null;const r=el.getBoundingClientRect();return {x:Math.max(0,r.x-8),y:Math.max(0,r.y-8),width:Math.min(420,r.width+30),height:Math.min(400,r.height+30)};});
  if(convBox) await p.screenshot({path:`/downloads/v2/FR-${w}-convs.png`,clip:convBox});
  await p.screenshot({path:`/downloads/v2/FR-${w}-convfull.png`});
  out[w]=await p.evaluate(()=>({
    fr:[...document.querySelectorAll('.fr')].map(e=>e.tagName+'.'+String(e.className).slice(0,40)),
    convFr:[...document.querySelectorAll('.overlay .fr')].length,
    memberRow:(()=>{const r=document.querySelector('.z1wq');return r?r.outerHTML.slice(0,220):null;})(),
    opened:!!document.querySelector('.overlay')
  }));
  out[w].guest=g.name; out[w].pmOpened=opened;
  await p.evaluate(()=>{for(const o of [...document.querySelectorAll('.overlay')]){const c=[...o.querySelectorAll('button')].find(b=>/إغلاق|إلغاء/.test(b.textContent||''));if(c)c.click();}});
  await sleep(600);
 }
 adm.close(); await br.close();
 console.log(JSON.stringify(out,null,1));
})().catch(e=>{console.error('ERR',e.message);process.exit(1)});
