const express=require('express');
const {v4:uuid}=require('uuid');
const {query,withTransaction}=require('../db');
const {authRequired,requireRole}=require('../middleware/auth');
const {normalizePhone,stkPush}=require('../services/mpesa');
const router=express.Router();

router.get('/plans',async(_req,res,next)=>{try{
  const r=await query('SELECT * FROM subscription_plans WHERE active=true ORDER BY category');
  res.json({data:r.rows.map(p=>({id:p.plan_id,category:p.category,name:p.name,priceKes:p.amount_kes,currency:'KES',durationDays:p.billing_period_days,active:p.active,listingLimit:p.listing_limit}))});
}catch(e){next(e);}});

router.get('/me',authRequired,async(req,res,next)=>{try{
  if(req.user.role!=='landlord')return res.json({subscription:null,entitlements:[],history:[],freeCustomerAccess:true});
  const ent=await query('SELECT e.*,p.plan_id,p.name,p.amount_kes,p.billing_period_days FROM landlord_entitlements e LEFT JOIN subscription_plans p ON p.category=e.category WHERE e.user_id=$1 ORDER BY e.category',[req.user.id]);
  const history=await query('SELECT * FROM subscriptions WHERE user_id=$1 ORDER BY created_at DESC LIMIT 20',[req.user.id]);
  res.json({subscription:ent.rows.find(e=>e.status==='active'||e.status==='trial_active')||null,entitlements:ent.rows,history:history.rows});
}catch(e){next(e);}});

router.patch('/plans/:category',authRequired,requireRole('admin'),async(req,res,next)=>{
 try{
  const category=req.params.category;
  if(!['rental','sale'].includes(category))return res.status(404).json({error:{code:'NOT_FOUND',message:'Plan category not found'}});
  const current=(await query('SELECT * FROM subscription_plans WHERE category=$1',[category])).rows[0];
  if(!current)return res.status(404).json({error:{code:'NOT_FOUND',message:'Plan not found'}});
  const b=req.body||{};
  const amount=b.amountKes===undefined?current.amount_kes:Number(b.amountKes);
  const days=b.billingPeriodDays===undefined?current.billing_period_days:Number(b.billingPeriodDays);
  if(!Number.isSafeInteger(amount)||amount<0||!Number.isInteger(days)||days<1)return res.status(400).json({error:{code:'VALIDATION_ERROR',message:'Invalid price or billing period'}});
  const active=b.active===undefined?current.active:!!b.active;
  const limit=b.listingLimit===undefined?current.listing_limit:(b.listingLimit===null?null:Number(b.listingLimit));
  const updated=await query(`UPDATE subscription_plans SET name=$1,amount_kes=$2,billing_period_days=$3,active=$4,listing_limit=$5,updated_at=NOW()
    WHERE category=$6 RETURNING *`,
    [b.name===undefined?current.name:String(b.name).trim(),amount,days,active,limit,category]);
  await query('INSERT INTO admin_audit_log(id,actor_id,action,target_type,target_id,details) VALUES($1,$2,$3,$4,$5,$6)',
    [uuid(),req.user.id,'subscription.plan.update','subscription_plan',category,JSON.stringify({amountKes:amount,billingPeriodDays:days,active,listingLimit:limit})]);
  res.json({data:updated.rows[0]});
 }catch(e){next(e);}
});

router.post('/checkout',authRequired,requireRole('landlord'),async(req,res,next)=>{
 try{
  const {phone,category,method='mpesa'}=req.body||{};
  if(!['rental','sale'].includes(category))return res.status(400).json({error:{code:'VALIDATION_ERROR',message:'Choose a rental or sale subscription'}});
  if(method!=='mpesa')return res.status(400).json({error:{code:'PAYMENT_METHOD_UNAVAILABLE',message:'M-Pesa is the only supported payment method'}});
  if(!req.user.verified||!req.user.email_verified||!req.user.phone_verified)return res.status(403).json({error:{code:'LANDLORD_VERIFICATION_REQUIRED',message:'Verified landlord identity, email and phone are required'}});
  const plan=(await query('SELECT * FROM subscription_plans WHERE category=$1',[category])).rows[0];
  if(!plan||!plan.active)return res.status(409).json({error:{code:'PLAN_UNAVAILABLE',message:'This subscription plan is not available'}});
  let normalized;
  try{normalized=normalizePhone(phone||req.user.phone);}catch{return res.status(400).json({error:{code:'VALIDATION_ERROR',message:'Enter a valid Kenyan M-Pesa phone number'}});}
  if(!process.env.MPESA_CONSUMER_KEY||!process.env.MPESA_CONSUMER_SECRET||!process.env.MPESA_SHORTCODE||!process.env.MPESA_PASSKEY||!process.env.MPESA_CALLBACK_URL){
    return res.status(503).json({error:{code:'PROVIDER_NOT_CONFIGURED',message:'M-Pesa payment processing is not configured'}});
  }
  if(process.env.NODE_ENV==='production'&&!process.env.MPESA_CALLBACK_SECRET)return res.status(503).json({error:{code:'PROVIDER_NOT_CONFIGURED',message:'A protected M-Pesa callback secret is required in production'}});
  const pending=(await query("SELECT id FROM payments WHERE user_id=$1 AND plan_id=$2 AND method='mpesa' AND status='pending'",[req.user.id,plan.plan_id])).rows[0];
  if(pending)return res.status(409).json({error:{code:'PAYMENT_PENDING',message:'A payment request for this plan is already awaiting confirmation'}});
  const paymentId=uuid(),reference=`NC-${uuid().replace(/-/g,'').slice(0,18).toUpperCase()}`;
  await query(`INSERT INTO payments(id,user_id,plan_id,amount_kes,method,reference,status) VALUES($1,$2,$3,$4,'mpesa',$5,'pending')`,
    [paymentId,req.user.id,plan.plan_id,plan.amount_kes,reference]);
  try{
    const result=await stkPush({phone:normalized,amount:plan.amount_kes,accountReference:reference,transactionDesc:`PropertyConnect ${plan.name}`});
    if(!result.CheckoutRequestID)throw new Error('Missing checkout request ID');
    await query('UPDATE payments SET provider_ref=$1,updated_at=NOW() WHERE id=$2',[result.CheckoutRequestID,paymentId]);
    res.status(202).json({paymentId,reference,status:'pending',provider:'mpesa',checkoutRequestId:result.CheckoutRequestID});
  }catch(error){
    await query("UPDATE payments SET status='failed',metadata=$1,updated_at=NOW() WHERE id=$2",[JSON.stringify({failure:'provider_request_failed'}),paymentId]);
    res.status(502).json({error:{code:'PAYMENT_FAILED',message:'M-Pesa could not start the payment request'}});
  }
 }catch(e){next(e);}
});

// Canonical payment API aliases share the checkout implementation below.
router.post('/mpesa/stk-push', (req, res, next) => {
  req.url = '/checkout';
  router.handle(req, res, next);
});

function callbackItems(callback){
  const items=callback?.CallbackMetadata?.Item;
  return Object.fromEntries((Array.isArray(items)?items:[]).map(item=>[item.Name,item.Value]));
}

router.post('/payments/mpesa/callback',async(req,res,next)=>{
 if(process.env.MPESA_CALLBACK_SECRET&&req.query.token!==process.env.MPESA_CALLBACK_SECRET)return res.status(403).json({error:{code:'FORBIDDEN',message:'Invalid callback token'}});
 if(process.env.NODE_ENV==='production'&&!process.env.MPESA_CALLBACK_SECRET)return res.status(503).json({error:{code:'PROVIDER_NOT_CONFIGURED',message:'Callback protection is not configured'}});
 const acknowledge=()=>res.json({ResultCode:0,ResultDesc:'Accepted'});
 try{
  const callback=req.body?.Body?.stkCallback;
  const checkout=callback?.CheckoutRequestID;
  const resultCode=Number(callback?.ResultCode);
  if(!checkout||!Number.isInteger(resultCode))return acknowledge();
  await withTransaction(async client=>{
    const payment=(await client.query("SELECT * FROM payments WHERE provider_ref=$1 AND status='pending' AND processed_at IS NULL FOR UPDATE",[checkout])).rows[0];
    if(!payment)return;
    const items=callbackItems(callback),amount=Number(items.Amount),receipt=items.MpesaReceiptNumber;
    if(resultCode===0&&receipt&&Number.isFinite(amount)&&amount===Number(payment.amount_kes)){
      const plan=(await client.query('SELECT * FROM subscription_plans WHERE plan_id=$1',[payment.plan_id])).rows[0];
      const user=(await client.query('SELECT * FROM users WHERE id=$1',[payment.user_id])).rows[0];
      if(!plan||!user||!user.verified)return;
      const active=(await client.query(`SELECT expires_at FROM landlord_entitlements WHERE user_id=$1 AND category=$2 AND status='active' AND expires_at>NOW()`,[payment.user_id,plan.category])).rows[0];
      const start=active&&new Date(active.expires_at)>new Date()?new Date(active.expires_at):new Date();
      const expires=new Date(start.getTime()+plan.billing_period_days*86400000);
      const subscriptionId=uuid();
      await client.query("UPDATE subscriptions SET status='expired',updated_at=NOW() WHERE user_id=$1 AND plan_id=$2 AND status='active'",[payment.user_id,plan.plan_id]);
      await client.query(`INSERT INTO subscriptions(id,user_id,plan_id,status,amount_kes,started_at,expires_at,payment_ref)
        VALUES($1,$2,$3,'active',$4,$5,$6,$7)`,
        [subscriptionId,payment.user_id,plan.plan_id,payment.amount_kes,start.toISOString(),expires.toISOString(),receipt]);
      await client.query(`INSERT INTO landlord_entitlements(id,user_id,category,status,started_at,expires_at,renewal_at)
        VALUES($1,$2,$3,'active',$4,$5,$6)
        ON CONFLICT(user_id,category) DO UPDATE SET status='active',started_at=LEAST(landlord_entitlements.started_at,EXCLUDED.started_at),
          expires_at=GREATEST(landlord_entitlements.expires_at,EXCLUDED.expires_at),renewal_at=EXCLUDED.renewal_at,updated_at=NOW()`,
        [uuid(),payment.user_id,plan.category,start.toISOString(),expires.toISOString(),expires.toISOString()]);
      await client.query(`UPDATE payments SET status='completed',subscription_id=$1,provider_transaction_id=$2,provider_result_code='0',
        processed_at=NOW(),metadata=$3,updated_at=NOW() WHERE id=$4`,
        [subscriptionId,receipt,JSON.stringify({amount}),payment.id]);
    }else{
      await client.query(`UPDATE payments SET status='failed',provider_result_code=$1,processed_at=NOW(),metadata=$2,updated_at=NOW() WHERE id=$3`,
        [String(resultCode),JSON.stringify({failure:resultCode===0?'amount_or_receipt_mismatch':'provider_declined'}),payment.id]);
    }
  });

  router.post('/mpesa/callback', (req, res, next) => {
    req.url = '/payments/mpesa/callback';
    router.handle(req, res, next);
  });

  router.post('/paypal/create-order', authRequired, requireRole('landlord'), async (_req, res) => {
    res.status(503).json({ error: { code: 'PROVIDER_NOT_CONFIGURED', message: 'PayPal payment processing is not configured' } });
  });

  router.post('/paypal/capture', authRequired, requireRole('landlord'), async (_req, res) => {
    res.status(503).json({ error: { code: 'PROVIDER_NOT_CONFIGURED', message: 'PayPal payment processing is not configured' } });
  });

  router.get('/me', authRequired, async (req, res, next) => {
    try {
      const r = await query('SELECT * FROM payments WHERE user_id=$1 ORDER BY created_at DESC LIMIT 50', [req.user.id]);
      res.json({ data: r.rows });
    } catch (error) { next(error); }
  });
  return acknowledge();
 }catch(e){next(e);}
});

router.get('/payments/history',authRequired,async(req,res,next)=>{try{
  const r=await query('SELECT * FROM payments WHERE user_id=$1 ORDER BY created_at DESC LIMIT 50',[req.user.id]);
  res.json({data:r.rows});
}catch(e){next(e);}});
router.get('/payments',authRequired,requireRole('admin'),async(req,res,next)=>{try{
  const r=await query('SELECT * FROM payments ORDER BY created_at DESC LIMIT 100');res.json({data:r.rows});
}catch(e){next(e);}});

module.exports=router;
