const puppeteer=require('puppeteer-core');
const B='https://sawalef-v2.onrender.com';
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
 const br=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--disable-dev-shm-usage']});
 const p=await br.newPage(); await p.setViewport({width:390,height:844});
 await p.goto(B+'/',{waitUntil:'networkidle2',timeout:90000});
 await p.evaluate(async(n)=>{localStorage.setItem('codely-ver','adv');await fetch('/api/auth/guest',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({name:n,gender:1})});},'عضو 35808');
 await p.reload({waitUntil:'networkidle2',timeout:90000});
 await sleep(3500);
 for(let k=0;k<4;k++){await p.evaluate(()=>{const b=[...document.querySelectorAll('button')].find(x=>/^(إغلاق|متابعة)$/.test((x.textContent||'').trim()));b&&b.click();});await sleep(400);}
 await p.evaluate(()=>{const c=document.querySelector('.rcard');c&&c.click();});
 await sleep(4500);
 const info=await p.evaluate(()=>{
   const out={};
   out.codely=[...document.querySelectorAll('*')].filter(e=>e.children.length===0&&/codely/i.test(e.textContent||'')).slice(0,8).map(e=>({tag:e.tagName,c:String(e.className).slice(0,50),t:(e.textContent||'').trim().slice(0,40),parent:String(e.parentElement&&e.parentElement.className).slice(0,50)}));
   out.imgsCodely=[...document.querySelectorAll('img')].filter(i=>/codely/i.test(i.src||'')).slice(0,5).map(i=>({src:i.src.split('/').pop(),cls:String(i.className).slice(0,30),w:i.naturalWidth}));
   const row=document.querySelector('.z8wq');
   out.memberRow=row?{cls:row.className,html:row.outerHTML.slice(0,400)}:null;
   const nameEls=[...document.querySelectorAll('*')].filter(e=>e.children.length===0&&/عضو\s*3\s*5/.test((e.textContent||'').replace(/\s+/g,''))).slice(0,3);
   out.nameEls=nameEls.map(e=>({c:String(e.className).slice(0,40),t:(e.textContent||'').slice(0,20),w:e.getBoundingClientRect().width,ws:getComputedStyle(e).whiteSpace,ow:getComputedStyle(e).overflowWrap,fs:getComputedStyle(e).fontSize}));
   out.msgNames=[...document.querySelectorAll('.z8wq,.mname,[class*=name]')].slice(0,6).map(e=>({c:String(e.className).slice(0,30),t:(e.textContent||'').trim().slice(0,16),w:Math.round(e.getBoundingClientRect().width),ws:getComputedStyle(e).whiteSpace}));
   return out;
 });
 require('fs').writeFileSync('/tmp/ui.json',JSON.stringify(info,null,1));console.log('codely',JSON.stringify(info.codely));console.log('imgs',JSON.stringify(info.imgsCodely));console.log('row',(info.memberRow&&info.memberRow.html||'').slice(0,600));
 await p.screenshot({path:'/downloads/v2/UI-390-before.png'});
 await br.close();
})().catch(e=>{console.error('ERR',e.message);process.exit(1)});
