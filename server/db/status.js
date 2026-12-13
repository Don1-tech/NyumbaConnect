require('dotenv').config();
const {healthCheck,closePool}=require('./index');
healthCheck().then(()=>{
  console.log(JSON.stringify({database:'connected'}));
}).catch(error=>{
  console.error(JSON.stringify({database:'unavailable',error:error.message}));
  process.exitCode=1;
}).finally(closePool);
