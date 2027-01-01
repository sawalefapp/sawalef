const puppeteer=require('puppeteer-core');
const B=process.env.BASE||'https://sawalef-v2.onrender.com';
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function guest(page,name){
  await page.goto(B+'/',{waitUntil:'networkidle2',timeout:90000});
  await page.evaluate(async (n)=>{localStorage.setItem('codely-ver','adv');await fetch('/api/auth/guest',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({name:n,gender:1})});},name);
  await page.reload({waitUntil:'networkidle2'});
  await sleep(3500);
  for(let k=0;k<4;k++){await page.evaluate(()=>{const b=[...document.querySelectorAll('button')].find(x=>/^(إغلاق|متابعة)$/.test((x.textContent||'').trim()));b&&b.click();});await sleep(600);}
  const c=await page.$('button.rcard'); if(c) await c.click();
  await sleep(3000);
}
(async()=>{
 const br=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--disable-dev-shm-usage']});
 const A=await br.newPage(); await A.setViewport({width:1440,height:900});
 const Bp=await br.newPage(); await Bp.setViewport({width:1440,height:900});
 const stamp=String(Date.now()%100000);
 const nameA='مرسل'+stamp, nameB='مستلم'+stamp;
 await guest(A,nameA); await guest(Bp,nameB);
 await sleep(2000);
 // A: افتح قائمة الأعضاء واختار المستلم
 const opened=await A.evaluate((nm)=>{
   const rows=[...document.querySelectorAll('*')].filter(e=>e.children.length===0 && (e.textContent||'').trim()===nm);
   if(!rows.length) return 'not-found';
   (rows[0].closest('button,li,div[role=button]')||rows[0]).click();
   return 'clicked';
 },nameB);
 await sleep(2500);
 const prof=await A.evaluate(()=>{
   const btns=[...document.querySelectorAll('button')].map(b=>(b.textContent||'').trim()).filter(Boolean);
   const g=[...document.querySelectorAll('button')].find(b=>/إرسال هدية/.test(b.textContent||''));
   if(g){g.click();return 'gift-btn:'+btns.slice(0,8).join('|');}
   return 'no-gift-btn:'+btns.slice(0,10).join('|');
 });
 await sleep(2500);
 const sheet=await A.evaluate(()=>{
   const s=document.querySelector('.gsheet');
   if(!s) return {ok:false,txt:(document.body.innerText||'').slice(-200)};
   return {ok:true,txt:s.innerText.replace(/\n+/g,' | '),btns:[...s.querySelectorAll('button')].map(b=>(b.textContent||'').trim()).filter(Boolean)};
 });
 const goldBefore=await A.evaluate(()=>{const el=[...document.querySelectorAll('*')].find(e=>e.children.length===0&&/^\d[\d,]*$/.test((e.textContent||'').trim())&&/gold|رصيد|coins/i.test(e.className||''));return el?el.textContent.trim():null;});
 // اختار أول هدية (قلب) وابعت
 const send=await A.evaluate(()=>{
   const s=document.querySelector('.gsheet'); if(!s) return 'no-sheet';
   const gifts=[...s.querySelectorAll('button.zgeq')];
   if(!gifts.length) return 'no-gifts:'+s.innerText.slice(0,120);
   gifts[0].click();
   return 'picked:'+gifts[0].innerText.replace(/\n/g,' ');
 });
 await sleep(1500);
 const afterPick=await A.evaluate(()=>{
   const s=document.querySelector('.gsheet'); if(!s) return {open:false};
   return {open:true,txt:s.innerText.replace(/\n+/g,' | ').slice(0,300),btns:[...s.querySelectorAll('button')].map(b=>(b.textContent||'').trim()).filter(Boolean)};
 });
 let sent='n/a';
 if(afterPick.open){
   sent=await A.evaluate(()=>{
     const s=document.querySelector('.gsheet');
     const b=[...s.querySelectorAll('button')].find(x=>/^(إرسال|تأكيد|إرسال الهدية|أرسل)/.test((x.textContent||'').trim()));
     if(!b) return 'no-send-btn:'+[...s.querySelectorAll('button')].map(x=>(x.textContent||'').trim()).join('|');
     b.click(); return 'clicked:'+(b.textContent||'').trim();
   });
 }
 await sleep(3500);
 const toast=await A.evaluate(()=>{const t=document.querySelector('.toast,.f7-toast,[class*=toast]');return t?t.innerText.trim():null;});
 const bMsg=await Bp.evaluate(()=>{const m=[...document.querySelectorAll('*')].filter(e=>e.children.length===0&&/هدية|قلب/.test(e.textContent||'')&&(e.textContent||'').length<80);return m.slice(-3).map(e=>e.textContent.trim());});
 console.log(JSON.stringify({opened,prof,sheet,send,afterPick,sent,toast,bMsg},null,1));
 await A.screenshot({path:'/downloads/v2/live-gift-A.png'});
 await Bp.screenshot({path:'/downloads/v2/live-gift-B.png'});
 await br.close();
})();
