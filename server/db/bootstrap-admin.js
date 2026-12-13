require('dotenv').config();
const bcrypt=require('bcryptjs');
const {v4:uuid}=require('uuid');
const {query,closePool}=require('./index');

async function main(){
  const email=String(process.env.INITIAL_ADMIN_EMAIL||'').trim().toLowerCase();
  const password=process.env.INITIAL_ADMIN_PASSWORD||'';
  if(!email||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))throw new Error('INITIAL_ADMIN_EMAIL is required');
  if(password.length<16||!/[a-z]/.test(password)||!/[A-Z]/.test(password)||!/\d/.test(password)||!/[^\w\s]/.test(password)){
    throw new Error('INITIAL_ADMIN_PASSWORD must be at least 16 characters with upper/lowercase, number and symbol');
  }
  const existing=await query("SELECT id FROM users WHERE role='admin' LIMIT 1");
  if(existing.rows[0])throw new Error('An admin account already exists');
  const duplicate=await query('SELECT id FROM users WHERE LOWER(email)=LOWER($1)',[email]);
  if(duplicate.rows[0])throw new Error('The initial admin email is already in use');
  const hash=await bcrypt.hash(password,12);
  await query(`INSERT INTO users(id,full_name,email,password_hash,role,email_verified,verified,suspended)
    VALUES($1,$2,$3,$4,'admin',true,true,false)`,
    [uuid(),'Platform Administrator',email,hash]);
  console.log('Initial administrator created');
}

if(require.main===module){main().catch(error=>{console.error(error.message);process.exitCode=1;}).finally(closePool);}
module.exports=main;
