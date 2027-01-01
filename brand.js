const puppeteer=require('puppeteer-core');
const fs=require('fs');
const mark=fs.readFileSync('public/codely360-mark.svg','utf8');
(async()=>{
 const browser=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--disable-dev-shm-usage','--force-device-scale-factor=2']});
 const shot=async(html,w,h,out)=>{
   const page=await browser.newPage();
   await page.setViewport({width:w,height:h,deviceScaleFactor:2});
   await page.setContent(`<html dir="rtl"><head><style>
     html,body{margin:0;background:transparent;font-family:"Noto Sans Arabic","Tajawal",sans-serif}
     .wrap{display:flex;align-items:center;gap:10px;justify-content:center;height:100vh}
     .name{font-weight:800;color:#1b3b2a;font-size:34px;line-height:1}
     .wm{opacity:.14}
   </style></head><body>${html}</body></html>`);
   await new Promise(r=>setTimeout(r,300));
   await page.screenshot({path:out,omitBackground:true});
   await page.close();
 };
 const markOnly=`<div class="wrap"><div class="wm" style="width:110px;height:110px">${mark}</div></div>`;
 await shot(markOnly,150,140,'public/codely-watermark.png');
 const wordmark=(color)=>`<div class="wrap"><div style="width:46px;height:46px">${mark}</div><div class="name" style="color:${color}">سوالف</div></div>`;
 await shot(wordmark('#1b3b2a'),220,64,'public/codely360-logo-light.png');
 await shot(wordmark('#ffffff'),220,64,'public/codely360-logo-night.png');
 await shot(wordmark('#1b3b2a'),220,64,'public/codely360-logo.png');
 await browser.close();
 console.log('brand images written');
})();
