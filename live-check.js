const { io } = require('socket.io-client');
const B='https://sawalef-v2.onrender.com';
const s=io(B,{path:'/socket.io',transports:['websocket'],auth:{dt:'LivePersistToken12345678'}});
s.on('connect',()=>{s.timeout(9000).emit('room:join',{roomId:1},(e,d)=>{if(e){console.log('ERR',String(e));process.exit(1)}const m=d.data.messages;console.log('messages after restart:',m.length, m.map(x=>x.text).slice(-3));s.close();process.exit(0)})});
s.on('connect_error',e=>{console.log('connect_error',e.message);process.exit(1)});
setTimeout(()=>{console.log('timeout');process.exit(1)},20000);
