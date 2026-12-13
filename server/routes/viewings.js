const express=require('express');
const {v4:uuid}=require('uuid');
const {query}=require('../db');
const {authRequired,requireRole}=require('../middleware/auth');
const router=express.Router();

router.post('/',authRequired,async(req,res,next)=>{
 try{
  const b=req.body||{};
  if(!b.propertyId||!b.seekerName||!b.seekerPhone||!b.preferredDate)return res.status(400).json({error:{code:'VALIDATION_ERROR',message:'Property and viewing details are required'}});
  const date=new Date(`${b.preferredDate}T00:00:00Z`);
  if(Number.isNaN(date.getTime())||date<new Date(new Date().toISOString().slice(0,10)+'T00:00:00Z'))return res.status(400).json({error:{code:'VALIDATION_ERROR',message:'A valid future viewing date is required'}});
  const property=(await query('SELECT * FROM properties WHERE id=$1',[b.propertyId])).rows[0];
  if(!property||property.status!=='published')return res.status(404).json({error:{code:'NOT_FOUND',message:'Property is not available'}});
  const ent=(await query(`SELECT 1 FROM landlord_entitlements WHERE user_id=$1 AND category=$2
    AND ((status='trial_active' AND trial_expires_at>NOW()) OR (status='active' AND expires_at>NOW()) OR (status='overdue' AND expires_at>NOW()))`,
    [property.landlord_id,property.purpose==='sale'?'sale':'rental'])).rows[0];
  if(!ent)return res.status(409).json({error:{code:'LISTING_INACTIVE',message:'This listing is inactive'}});
  const id=uuid(),reference=`VIEW-${uuid().replace(/-/g,'').slice(0,10).toUpperCase()}`;
  await query(`INSERT INTO viewings(id,reference,property_id,landlord_id,seeker_id,seeker_name,seeker_phone,seeker_email,preferred_date,preferred_time,message)
    VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)`,
    [id,reference,property.id,property.landlord_id,req.user.id,b.seekerName,b.seekerPhone,b.seekerEmail||null,b.preferredDate,b.preferredTime||null,b.message||null]);
  await query(`INSERT INTO notifications(id,user_id,type,title,body,data) VALUES($1,$2,'viewing','New viewing request',$3,$4)`,
    [uuid(),property.landlord_id,`Viewing requested for ${b.preferredDate}`,JSON.stringify({propertyId:property.id,viewingId:id})]);
  res.status(201).json({data:{id,reference,status:'pending'}});
 }catch(e){next(e);}
});
router.get('/',authRequired,async(req,res,next)=>{
 try{
  const r=req.user.role==='landlord'?await query('SELECT * FROM viewings WHERE landlord_id=$1 ORDER BY created_at DESC',[req.user.id]):await query('SELECT * FROM viewings WHERE seeker_id=$1 ORDER BY created_at DESC',[req.user.id]);
  res.json({data:r.rows});
 }catch(e){next(e);}
});
router.get('/mine',authRequired,requireRole('landlord','admin'),async(req,res,next)=>{
 try{const r=await query('SELECT * FROM viewings WHERE landlord_id=$1 ORDER BY created_at DESC',[req.user.id]);res.json({data:r.rows});}catch(e){next(e);}
});
router.patch('/:id/status',authRequired,async(req,res,next)=>{
 try{
  const status=req.body?.status;
  if(!['pending','accepted','declined','reschedule_proposed','cancelled','completed'].includes(status))return res.status(400).json({error:{code:'VALIDATION_ERROR',message:'Invalid viewing status'}});
  const row=(await query('SELECT * FROM viewings WHERE id=$1',[req.params.id])).rows[0];
  if(!row)return res.status(404).json({error:{code:'NOT_FOUND',message:'Viewing not found'}});
  if(req.user.role!=='admin'&&row.landlord_id!==req.user.id&&row.seeker_id!==req.user.id)return res.status(403).json({error:{code:'FORBIDDEN',message:'Cannot access another user viewing'}});
  await query('UPDATE viewings SET status=$1,landlord_message=$2,updated_at=NOW() WHERE id=$3',[status,req.body?.message||null,row.id]);
  res.json({ok:true,status});
 }catch(e){next(e);}
});
module.exports=router;
