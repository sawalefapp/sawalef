const B='https://sawalef-v2.onrender.com';
(async()=>{
 const name='اختبار'+String(Date.now()%9999);
 const r=await fetch(B+'/api/auth/guest',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({name,gender:1})});
 const j=await r.json();
 console.log(JSON.stringify({name,status:r.status,id:j.user&&j.user.id,cookie:(r.headers.getSetCookie?r.headers.getSetCookie():[]).join(';').split(';')[0]}));
})();
