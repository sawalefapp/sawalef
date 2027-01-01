const B='https://sawalef-v2.onrender.com';
const cookie=process.argv[2];
(async()=>{
 const me=await fetch(B+'/api/me',{headers:{cookie}});
 const j=await me.json().catch(()=>null);
 console.log('me',me.status,JSON.stringify(j).slice(0,200));
 const bc=await fetch(B+'/api/ban/check',{headers:{cookie}});
 console.log('ban/check',bc.status,(await bc.text()).slice(0,120));
})();
