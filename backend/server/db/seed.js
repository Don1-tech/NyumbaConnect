require('dotenv').config();
if(process.env.NODE_ENV!=='development'||process.env.ALLOW_DEMO_SEED!=='true'){
  throw new Error('Demo data seeding is disabled. Set NODE_ENV=development and ALLOW_DEMO_SEED=true explicitly.');
}
const bcrypt=require('bcryptjs');
const {v4:uuid}=require('uuid');
const {query,closePool}=require('./index');

async function seed(){
  const count=(await query('SELECT COUNT(*)::int c FROM users')).rows[0].c;
  if(count>0){console.log('Database already has users — skipping seed.');return;}
  const hash=await bcrypt.hash('Landlord@123',12);
  const seekerHash=await bcrypt.hash('Seeker@123',12);
  const now=new Date(),expires=new Date(now.getTime()+25*86400000);
  const landlord=uuid(),agent=uuid(),seeker=uuid();
  await query(`INSERT INTO users(id,full_name,email,phone,password_hash,role,account_type,location,verified,email_verified,county_code)
    VALUES($1,'James Mwangi','james.mwangi@example.com','+254712345678',$2,'landlord','individual','Nairobi',true,true,'030'),
      ($3,'Grace Wanjiku','grace@primehomes.co.ke','+254722334455',$2,'landlord','agent','Westlands, Nairobi',true,true,'030'),
      ($4,'Amina Hassan','amina.hassan@example.com','+254733445566',$5,'seeker',null,'Nairobi',false,true,'030')`,
    [landlord,hash,agent,seeker,seekerHash]);
  for(const [uid,category] of [[landlord,'rental'],[agent,'rental'],[agent,'sale']]){
    await query(`INSERT INTO subscriptions(id,user_id,plan_id,status,amount_kes,started_at,expires_at,payment_ref)
      VALUES($1,$2,$3,'active',$4,$5,$6,$7)`,
      [uuid(),uid,category==='sale'?'sale_monthly':'rental_monthly',category==='sale'?10000:3000,now.toISOString(),expires.toISOString(),'SEED-MPESA']);
    await query(`INSERT INTO landlord_entitlements(id,user_id,category,status,started_at,expires_at,renewal_at)
      VALUES($1,$2,$3,'active',$4,$5,$5)`,
      [uuid(),uid,category,now.toISOString(),expires.toISOString()]);
  }
  console.log('PostgreSQL demo seed complete');
}
if(require.main===module){seed().catch(error=>{console.error(error.message);process.exitCode=1;}).finally(closePool);}
module.exports=seed;
