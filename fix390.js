const puppeteer=require('puppeteer-core');
(async()=>{
 const B=process.env.BASE||'http://127.0.0.1:3411';
 const browser=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--disable-dev-shm-usage']});
 const missing=new Set();
 for(const ed of ['basic','adv']){
  const page=await browser.newPage();
  await page.setViewport({width:390,height:844,deviceScaleFactor:1,isMobile:true,hasTouch:true});
  page.on('response',r=>{if(r.status()===404)missing.add(r.url().replace(B,''))});
  await page.goto(B+'/',{waitUntil:'networkidle2',timeout:30000});
  await page.evaluate(async (n,ed)=>{localStorage.setItem('codely-ver',ed);await fetch('/api/auth/guest',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({name:n,gender:1})});},'زائر '+ed+' '+Date.now()%10000,ed);
  await page.reload({waitUntil:'networkidle2'});
  await new Promise(r=>setTimeout(r,2500));
  await page.evaluate(()=>{const els=[...document.querySelectorAll('*')].filter(x=>x.children.length<=3&&/^الغرفة العامة$/.test((x.textContent||'').trim()));for(const el of els){const r=el.getBoundingClientRect();if(r.width>60){el.click();return;}}});
  await new Promise(r=>setTimeout(r,3000));
  // اقفل أي شيت مفتوح
  for(let k=0;k<3;k++){
    const closed=await page.evaluate(()=>{
      const x=[...document.querySelectorAll('button,[role=button]')].find(b=>/^(إغلاق|×|xmark|إلغاء)$/.test((b.textContent||'').trim()));
      if(x){x.click();return true} return false;
    });
    await new Promise(r=>setTimeout(r,600));
    if(!closed) break;
  }
  await new Promise(r=>setTimeout(r,800));
  await page.screenshot({path:`/downloads/v2/m-390-${ed}.png`});
  const t=(await page.evaluate(()=>document.body.innerText.replace(/\n+/g,' | '))).slice(0,180);
  console.log(ed,'text:',t);
  await page.close();
 }
 console.log('404s:',[...missing].join('\n'));
 await browser.close();
})();
