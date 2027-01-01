const puppeteer=require('puppeteer-core');const sleep=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--disable-dev-shm-usage']});
const p=await b.newPage();await p.setViewport({width:900,height:400});
await p.goto('http://127.0.0.1:3419/',{waitUntil:'networkidle2'});
await sleep(1500);
await p.evaluate(()=>{
  const box=document.createElement('div');
  box.style.cssText='position:fixed;inset:0;background:#fff;z-index:999999;font-size:26px;padding:20px;line-height:2';
  box.innerHTML='<div id="t1">🎁 أرسل لك فلان هدية قلب (inherit)</div>'+
    '<div id="t2" style="font-family:Vazirmatn,\'Noto Sans Arabic\',Tahoma,sans-serif">🎁 أرسل لك فلان هدية قلب (Vazirmatn)</div>'+
    '<div id="t3" style="font-family:\'Noto Sans Arabic\',Arial">🎁💍🌹 نجمة تاج (Noto only)</div>'+
    '<div id="t4" style="font-family:\'Suwalif Emoji\'">🎁💍🌹</div>';
  document.body.appendChild(box);
});
await sleep(2500);
await p.screenshot({path:'/downloads/v2/emoji-probe.png'});
console.log(JSON.stringify(await p.evaluate(()=>({f1:getComputedStyle(document.getElementById('t1')).fontFamily, f2:getComputedStyle(document.getElementById('t2')).fontFamily, loaded:[...document.fonts].filter(f=>f.family==='Vazirmatn'||f.family==='Suwalif Emoji').map(f=>f.family+':'+f.status)}))));
await b.close();})();
