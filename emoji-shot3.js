const puppeteer=require('puppeteer-core');
const B='http://127.0.0.1:3419';
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
 const browser=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--disable-dev-shm-usage']});
 for(const w of [1440,390]){
  const page=await browser.newPage();
  await page.setViewport({width:w,height:w===1440?900:844});
  await page.goto(B+'/',{waitUntil:'networkidle2',timeout:40000});
  await page.evaluate(async (n)=>{localStorage.setItem('codely-ver','adv');await fetch('/api/auth/guest',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({name:n,gender:1})});},'ضيف هدايا '+String(Date.now()%9999));
  await page.reload({waitUntil:'networkidle2'});
  await sleep(2500);
  const card=await page.$('button.rcard'); if(card) await card.click();
  await sleep(2200);
  for(let k=0;k<3;k++){await page.evaluate(()=>{const b=[...document.querySelectorAll('button')].find(x=>/^(إغلاق|متابعة)$/.test((x.textContent||'').trim()));b&&b.click();});await sleep(600);}
  await page.evaluate(()=>{const i=[...document.querySelectorAll('i,.f7-icons')].find(x=>(x.textContent||'').trim()==='gift_fill');(i.closest('button,a,[role=button]')||i).click();});
  await sleep(2500);
  await page.screenshot({path:`/downloads/v2/g3-shop-${w}.png`});
  await page.evaluate(()=>{const b=[...document.querySelectorAll('button')].find(x=>/الهدايا/.test(x.textContent||''));b&&b.click();});
  await sleep(2500);
  await page.screenshot({path:`/downloads/v2/g3-gifts-${w}.png`});
  const info=await page.evaluate(()=>({
    gifts:[...document.querySelectorAll('img')].filter(i=>/emoticon/.test(i.src)).map(i=>({src:i.src.split('/').pop(),w:i.naturalWidth})),
    txt:(document.body.innerText||'').replace(/\n+/g,' | ').slice(-160)}));
  console.log(w,JSON.stringify(info));
  await page.close();
 }
 await browser.close();
})();
