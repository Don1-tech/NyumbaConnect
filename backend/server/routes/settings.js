const express=require('express');
const {v4:uuid}=require('uuid');
const {query}=require('../db');
const {authRequired,requireRole}=require('../middleware/auth');
const router=express.Router();

router.get('/',async(_req,res,next)=>{try{
  const r=await query("SELECT key,value FROM platform_settings WHERE key IN ('landlord_rental_price_kes','landlord_sale_price_kes','landlord_trial_hours','subscription_days','grace_period_days','rent_price_limit_kes','sale_price_limit_kes')");
  res.json({data:Object.fromEntries(r.rows.map(row=>[row.key,row.value]))});
}catch(e){next(e);}});
router.get('/admin',authRequired,requireRole('admin'),async(_req,res,next)=>{try{
  const r=await query('SELECT key,value,updated_at FROM platform_settings ORDER BY key');
  res.json({data:r.rows});
}catch(e){next(e);}});
router.patch('/admin',authRequired,requireRole('admin'),async(req,res,next)=>{
 try{
  const b=req.body||{};
  const aliasMap={
    landlordPriceKes:'landlord_rental_price_kes',
    seekerPriceKes:'landlord_sale_price_kes',
    subscriptionDays:'subscription_days',
    gracePeriodDays:'grace_period_days'
  };
  for(const [alias,key] of Object.entries(aliasMap)){
    if(b[alias]!==undefined){
      b[key]=b[alias];
      delete b[alias];
    }
  }
  for(const [key,value] of Object.entries(b)){
    if(['landlord_rental_price_kes','landlord_sale_price_kes','subscription_days','grace_period_days'].includes(key)){
      const number=Number(value);
      if(!Number.isSafeInteger(number)||number<0) return res.status(400).json({error:{code:'VALIDATION_ERROR',message:`${key} must be a non-negative integer`}});
    }
  }
  for(const [key,value] of Object.entries(b)){
    if(!/^[-_a-zA-Z0-9]+$/.test(key))continue;
    await query('INSERT INTO platform_settings(key,value,updated_at) VALUES($1,$2,NOW()) ON CONFLICT(key) DO UPDATE SET value=EXCLUDED.value,updated_at=NOW()',[key,String(value)]);
  }
  await query('INSERT INTO admin_audit_log(id,actor_id,action,target_type,target_id,details) VALUES($1,$2,$3,$4,$5,$6)',
    [uuid(),req.user.id,'platform.settings.update','platform_settings',null,JSON.stringify({keys:Object.keys(b)})]);
  res.json({ok:true});
 }catch(e){next(e);}
});
module.exports=router;
