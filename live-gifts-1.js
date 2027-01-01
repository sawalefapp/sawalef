const puppeteer=require('puppeteer-core');
const B='https://sawalef-v2.onrender.com';
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
 const br=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--disable-dev-shm-usage']});
 const p=await br.newPage(); await p.setViewport({width:1440,height:900});
 await p.goto(B+'/',{waitUntil:'networkidle2',timeout:90000});
 await p.evaluate(async()=>{localStorage.setItem('codely-ver','adv');await fetch('/api/auth/guest',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({name:'فحص هدايا '+String(Date.now()%9999),gender:1})});});
 await p.reload({waitUntil:'networkidle2',timeout:90000});
 await sleep(3000);
 for(let k=0;k<4;k++){await p.evaluate(()=>{const b=[...document.querySelectorAll('button')].find(x=>/^(إغلاق|متابعة)$/.test((x.textContent||'').trim()));b&&b.click();});await sleep(500);}
 const c=await p.$('button.rcard'); if(c) await c.click(); await sleep(3000);
 await p.evaluate(()=>{const i=[...document.querySelectorAll('i')].find(x=>(x.textContent||'').trim()==='gift_fill');if(i)(i.closest('button,a')||i).click();});
 await sleep(2500);
 await p.screenshot({path:'/downloads/v2/LIVE-shop-1440.png'});
 await p.evaluate(()=>{const b=[...document.querySelectorAll('button')].find(x=>/الهدايا/.test(x.textContent||''));b&&b.click();});
 await sleep(2500);
 await p.screenshot({path:'/downloads/v2/LIVE-gifts-1440.png'});
 const info=await p.evaluate(()=>({
   gifts:[...document.querySelectorAll('img')].filter(i=>/emoticon/.test(i.src)).map(i=>({src:i.src.split('/').pop(),w:i.naturalWidth})),
   art:[...document.querySelectorAll('.shx-art')].map(e=>({txt:e.textContent,fam:getComputedStyle(e).fontFamily.slice(0,40)})),
   fontOK:document.fonts.check('16px "Suwalif Emoji"'),
   txt:(document.body.innerText||'').replace(/\n+/g,' | ').slice(-120)
 }));
 console.log('LIVE',JSON.stringify(info));
 await br.close();
})();
