const puppeteer=require('puppeteer-core');
const B='https://sawalef-v2.onrender.com';
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
 const br=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--disable-dev-shm-usage']});
 for(const W of [390,1440]){
  const p=await br.newPage(); await p.setViewport({width:W,height:W===390?844:900});
  await p.goto(B+'/',{waitUntil:'networkidle2',timeout:90000});
  const nm='زائر'+String(Date.now()%99999);
  const reg=await p.evaluate(async(n)=>{localStorage.setItem('codely-ver','adv');const r=await fetch('/api/auth/guest',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({name:n,gender:1})});return r.status;},nm);
  await p.reload({waitUntil:'networkidle2',timeout:90000});
  await sleep(3000);
  for(let k=0;k<4;k++){await p.evaluate(()=>{const b=[...document.querySelectorAll('button')].find(x=>/^(إغلاق|متابعة)$/.test((x.textContent||'').trim()));b&&b.click();});await sleep(400);}
  await p.evaluate(()=>{const c=document.querySelector('.rcard');c&&c.click();});
  await sleep(4500);
  const state=await p.evaluate(()=>({gate:!!document.querySelector('.gate'),cards:document.querySelectorAll('.rcard').length,msgs:document.querySelectorAll('.c-msgs').length}));
  // افتح قائمة المستخدمين
  await p.evaluate(()=>{const b=[...document.querySelectorAll('button')].find(x=>/^إغلاق$/.test((x.textContent||'').trim()));b&&b.click();});
  await sleep(800);
  const openUsers=await p.evaluate(()=>{
    const el=[...document.querySelectorAll('*')].find(e=>/مستخدمين|قائمة الأعضاء/.test((e.textContent||'').trim())&&e.children.length<=2&&e.offsetParent);
    if(el){ (el.closest('button')||el).click(); return 'clicked-users'; }
    const i=[...document.querySelectorAll('i')].find(e=>/person_2_fill|people_fill/.test(e.textContent||''));
    if(i){(i.closest('button')||i).click();return 'clicked-icon';}
    return 'none';
  });
  await sleep(2500);
  await p.evaluate(()=>{const b=[...document.querySelectorAll('button')].find(x=>/^إغلاق$/.test((x.textContent||'').trim()));b&&b.click();});
  await sleep(600);
  const dom=await p.evaluate(()=>{
    const badge=document.querySelector('.z1cq');
    const rows=[...document.querySelectorAll('.z1hq .z2aq > *, .z2aq > *')].slice(0,2).map(r=>r.outerHTML.slice(0,260));
    const names=[...document.querySelectorAll('.mname')].slice(0,3).map(e=>({t:e.textContent,w:Math.round(e.getBoundingClientRect().width),ws:getComputedStyle(e).whiteSpace,ov:getComputedStyle(e).textOverflow}));
    return {badge:badge?badge.innerText.trim():null,badgeImg:badge&&badge.querySelector('img')?badge.querySelector('img').getAttribute('src'):null,rows,names};
  });
  console.log(W,JSON.stringify({reg,state,openUsers,dom}).slice(0,900));
  await p.screenshot({path:`/downloads/v2/BRAND-members-${W}.png`});
  await p.close();
 }
 await br.close();
})().catch(e=>{console.error('ERR',e.message);process.exit(1)});
