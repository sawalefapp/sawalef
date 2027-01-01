const puppeteer=require('puppeteer-core');
(async()=>{
 const B=process.env.BASE||'http://127.0.0.1:3417';
 const browser=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--disable-dev-shm-usage']});
 const page=await browser.newPage();
 await page.setViewport({width:1440,height:900});
 const frames=[];
 page.on('console',m=>{if(m.type()==='error')frames.push('CONSOLE '+m.text().slice(0,200))});
 page.on('pageerror',e=>frames.push('PAGEERR '+String(e).slice(0,200)));
 await page.evaluateOnNewDocument(()=>{
   window.__sio=[];
   const OrigWS=window.WebSocket;
   window.WebSocket=function(url,protocols){
     const ws=new OrigWS(url,protocols);
     ws.addEventListener('message',(ev)=>{ try{const d=String(ev.data); window.__sio.push('IN '+d.slice(0,260));}catch{} });
     const send=ws.send.bind(ws);
     ws.send=(data)=>{ try{const d=String(data); window.__sio.push('OUT '+d.slice(0,120));}catch{} return send(data); };
     return ws;
   };
   window.WebSocket.prototype=OrigWS.prototype;
   window.__net=[];
   const of=window.fetch;
   window.fetch=async function(...args){
     const url=String(args[0]&&args[0].url||args[0]);
     const r=await of.apply(this,args);
     let body='';
     try{ body=(await r.clone().text()).slice(0,200); }catch{}
     window.__net.push(r.status+' '+url.replace(location.origin,'')+' :: '+body);
     return r;
   };
 });
 await page.goto(B+'/',{waitUntil:'networkidle2',timeout:40000});
 await page.evaluate(async (n)=>{localStorage.setItem('codely-ver','adv');await fetch('/api/auth/guest',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({name:n,gender:1})});},'ضيف تشخيص '+String(Date.now()%9999));
 await page.reload({waitUntil:'networkidle2'});
 await new Promise(r=>setTimeout(r,2500));
 const card=await page.$('button.rcard'); if(card) await card.click();
 await new Promise(r=>setTimeout(r,2200));
 for(let k=0;k<3;k++){ await page.evaluate(()=>{const b=[...document.querySelectorAll('button')].find(x=>/^(إغلاق|متابعة)$/.test((x.textContent||'').trim()));b&&b.click();}); await new Promise(r=>setTimeout(r,600)); }
 await page.evaluate(()=>{const i=[...document.querySelectorAll('i,.f7-icons')].find(x=>(x.textContent||'').trim()==='gift_fill');(i.closest('button,a,[role=button]')||i).click();});
 await new Promise(r=>setTimeout(r,2500));
 const state1=await page.evaluate(()=>({toast:/حدث خطأ/.test(document.body.innerText),text:document.body.innerText.replace(/\n+/g,' | ').slice(-200)}));
 // اضغط كارت الهدايا
 const clicked=await page.evaluate(()=>{const b=[...document.querySelectorAll('button')].find(x=>/الهدايا/.test(x.textContent||''));if(b){b.click();return 'yes'}return 'no'});
 await new Promise(r=>setTimeout(r,2500));
 const state2=await page.evaluate(()=>({toast:/حدث خطأ/.test(document.body.innerText),imgs:[...document.querySelectorAll('img')].filter(i=>i.complete&&i.naturalWidth===0).map(i=>i.getAttribute('src')).slice(0,10),text:document.body.innerText.replace(/\n+/g,' | ').slice(-260)}));
 const sio=await page.evaluate(()=>window.__sio||[]);
 const net=await page.evaluate(()=>window.__net||[]);
 console.log('NET:',JSON.stringify(net.filter(x=>x.includes('/api/')),null,1).slice(0,2500));
 await page.screenshot({path:'/downloads/v2/diag-gifts.png'});
 console.log('after open:',JSON.stringify(state1));
 console.log('gift card click:',clicked);
 console.log('after gifts:',JSON.stringify(state2));
 console.log('SIO:',JSON.stringify(sio.slice(-14),null,1).slice(0,2600));
 console.log('LOGS:',frames.slice(0,6).join(' || '));
 await browser.close();
})();
