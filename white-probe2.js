const puppeteer=require('puppeteer-core');
const B='https://sawalef-v2.onrender.com';
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
 const br=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--disable-dev-shm-usage']});
 const p=await br.newPage(); await p.setViewport({width:1440,height:900});
 const errs=[];
 p.on('console',m=>{if(m.type()==='error')errs.push('console: '+m.text().slice(0,300));});
 p.on('pageerror',e=>errs.push('pageerror: '+String(e.message).slice(0,200)+' || '+String(e.stack||'').split('\n').slice(0,5).join(' | ')));
 await p.goto(B+'/',{waitUntil:'networkidle2',timeout:90000});
 await p.evaluate(async()=>{localStorage.setItem('codely-ver','adv');
   await fetch('/api/auth/guest',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({name:'بياض'+String(Date.now()%9999),gender:1})});});
 await p.reload({waitUntil:'networkidle2',timeout:90000});
 await sleep(3500);
 await p.evaluate(()=>{const c=document.querySelector('.rcard');c&&c.click();});
 await sleep(2500);
 await p.evaluate(()=>{const b=[...document.querySelectorAll('button')].find(x=>/gift/i.test(x.textContent||''));b&&b.click();});
 await sleep(2500);
 const sheetText=await p.evaluate(()=>{
   const els=[...document.querySelectorAll('div')].filter(d=>d.offsetParent&&/مشترياتي/.test(d.textContent||''));
   const t=els.length?els[els.length-1].innerText:document.body.innerText;
   return t.slice(0,400);
 });
 console.log('SHEET:',JSON.stringify(sheetText));
 const r=await p.evaluate(()=>{
   const all=[...document.querySelectorAll('*')].filter(e=>(e.textContent||'').trim()==='مشترياتي');
   if(!all.length) return 'notfound';
   const el=all[all.length-1];
   el.click();
   return 'clicked:'+el.tagName+'.'+String(el.className).slice(0,20);
 });
 console.log('tab',r);
 await sleep(3000);
 console.log('bodyLen',await p.evaluate(()=>document.body.innerText.length));
 console.log('errors',JSON.stringify(errs.slice(-5),null,1).slice(0,1200));
 await p.screenshot({path:'/downloads/v2/WHITE-purchases2.png'});
 await br.close();
})().catch(e=>{console.error('ERR',e.message);process.exit(1)});
