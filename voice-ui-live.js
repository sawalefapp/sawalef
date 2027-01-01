const puppeteer=require('puppeteer-core');
const B=process.env.BASE||'https://sawalef-v2.onrender.com';
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const args=['--no-sandbox','--disable-dev-shm-usage','--use-fake-ui-for-media-stream','--use-fake-device-for-media-stream','--autoplay-policy=no-user-gesture-required','--disable-background-timer-throttling','--disable-renderer-backgrounding','--disable-backgrounding-occluded-windows'];
async function enter(name){
  const br=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args});
  const p=await br.newPage(); await p.setViewport({width:1440,height:900});
  await p.goto(B+'/',{waitUntil:'networkidle2',timeout:90000});
  await p.evaluate(async(n)=>{localStorage.setItem('codely-ver','adv');await fetch('/api/auth/guest',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({name:n,gender:1})});},name);
  await p.reload({waitUntil:'networkidle2',timeout:90000});
  await sleep(3000);
  for(let k=0;k<4;k++){await p.evaluate(()=>{const b=[...document.querySelectorAll('button')].find(x=>/^(إغلاق|متابعة)$/.test((x.textContent||'').trim()));b&&b.click();});await sleep(500);}
  // ادخل الغرفة الصوتية
  const entered=await p.evaluate(()=>{
    const cards=[...document.querySelectorAll('button.rcard,.rcard')];
    const t=cards.find(c=>/الغرفة الصوتية/.test(c.textContent||''));
    if(t){t.click();return 'voice-room';}
    if(cards[0]){cards[0].click();return 'first-room';}
    return 'none';
  });
  await sleep(3500);
  return {br,p,entered};
}
async function micOn(p){
  return p.evaluate(()=>{
    const cands=[...document.querySelectorAll('button,i')].filter(e=>/mic|مايك/i.test((e.getAttribute('aria-label')||'')+(e.textContent||'')));
    const b=cands.map(e=>e.closest('button')||e).find(x=>x&&x.offsetParent!==null);
    if(b){b.click();return (b.getAttribute('aria-label')||b.textContent||'clicked').slice(0,40);}
    return 'no-mic-button';
  });
}
(async()=>{
 const A=await enter('صوت'+String(Date.now()%9999));
 console.log('A entered',A.entered);
 const m1=await micOn(A.p); console.log('A mic click:',m1);
 await sleep(2500);
 const C=await enter('صوت2'+String(Date.now()%9999));
 console.log('C entered',C.entered);
 await sleep(1500);
 const m2=await micOn(C.p); console.log('C mic click:',m2);
 await sleep(6000);
 for(const [n,x] of [['A',A],['C',C]]){
   const st=await x.p.evaluate(()=>({audios:document.querySelectorAll('audio').length, pcs:(window.__rtcDebug||[]).slice(-4)}));
   console.log(n,JSON.stringify(st));
 }
 await A.p.screenshot({path:'/downloads/v2/VOICE-A.png'});
 await C.p.screenshot({path:'/downloads/v2/VOICE-C.png'});
 await A.br.close(); await C.br.close();
})().catch(e=>{console.error('ERR',e.message);process.exit(1)});
