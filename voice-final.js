const puppeteer=require('puppeteer-core');
const B='https://sawalef-v2.onrender.com';
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const args=['--no-sandbox','--disable-dev-shm-usage','--use-fake-ui-for-media-stream','--use-fake-device-for-media-stream','--autoplay-policy=no-user-gesture-required','--disable-background-timer-throttling','--disable-renderer-backgrounding','--disable-backgrounding-occluded-windows'];
async function join(name,idx){
  const br=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args});
  const p=await br.newPage(); await p.setViewport({width:1440,height:900});
  await p.goto(B+'/',{waitUntil:'networkidle2',timeout:90000});
  await p.evaluate(async(n)=>{localStorage.setItem('codely-ver','adv');const r=await fetch('/api/auth/register',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({name:n,password:'Test12345',gender:1})});if(!r.ok)await fetch('/api/auth/guest',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({name:n,gender:1})});},name);
  await p.reload({waitUntil:'networkidle2',timeout:90000});
  await sleep(3500);
  for(let k=0;k<4;k++){await p.evaluate(()=>{const b=[...document.querySelectorAll('button')].find(x=>/^(إغلاق|متابعة)$/.test((x.textContent||'').trim()));b&&b.click();});await sleep(400);}
  await p.evaluate(()=>{const t=document.querySelector('.rt-voice');t&&t.click();});
  await sleep(1200);
  await p.evaluate(()=>{const c=[...document.querySelectorAll('.rcard')].find(x=>/صوت/.test(x.textContent||''));c&&c.click();});
  await sleep(4500);
  await p.evaluate((i)=>{const seats=[...document.querySelectorAll('.vb-seat')];(seats[i]||seats[0])&&(seats[i]||seats[0]).click();},idx);
  await sleep(3000);
  return {br,p};
}
(async()=>{
 const A=await join('م'+String(Date.now()%9999),0);
 const C=await join('ن'+String(Date.now()%9999),1);
 await sleep(8000);
 for(const [n,x] of [['A',A],['C',C]]){
   const st=await x.p.evaluate(()=>({audios:document.querySelectorAll('audio').length,videos:document.querySelectorAll('video').length,dbg:(window.__rtcDebug||[]).slice(-6),seats:[...document.querySelectorAll('.vb-seat')].map(s=>s.className.replace('vb-seat ','')).slice(0,4)}));
   console.log(n,JSON.stringify(st));
 }
 await A.p.screenshot({path:'/downloads/v2/VOICE-final-A.png'});
 await C.p.screenshot({path:'/downloads/v2/VOICE-final-C.png'});
 await A.br.close(); await C.br.close();
})().catch(e=>{console.error('ERR',e.message);process.exit(1)});
