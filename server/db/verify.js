require('dotenv').config();
const {query,closePool}=require('./index');
async function verify(){
  const tables=['users','subscriptions','payments','properties','property_images','favourites','viewings','enquiries','notifications','platform_settings','location_counties','location_subcounties','landlord_entitlements','landlord_trial_claims','landlord_verification_history','admin_audit_log','subscription_plans'];
  const counts={};
  for(const table of tables){
    const r=await query(`SELECT COUNT(*)::int c FROM ${table}`);
    counts[table]=r.rows[0].c;
  }
  console.log(JSON.stringify(counts,null,2));
}
verify().catch(error=>{console.error(error.message);process.exitCode=1;}).finally(closePool);
