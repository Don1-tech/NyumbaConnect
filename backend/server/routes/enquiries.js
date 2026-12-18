const express=require('express');
const {v4:uuid}=require('uuid');
const {query}=require('../db');
const {authRequired,requireRole}=require('../middleware/auth');
const router=express.Router();

router.post('/',authRequired,async(req,res,next)=>{
 try{
  const b=req.body||{};
  if(!b.propertyId||!b.name||!b.phone||!b.message)return res.status(400).json({error:{code:'VALIDATION_ERROR',message:'propertyId, name, phone and message are required'}});
  const property=(await query('SELECT * FROM properties WHERE id=$1',[b.propertyId])).rows[0];
  if(!property||property.status!=='published')return res.status(404).json({error:{code:'NOT_FOUND',message:'Property is not available'}});
  const ent=(await query(`SELECT 1 FROM landlord_entitlements WHERE user_id=$1 AND category=$2
    AND ((status='trial_active' AND trial_expires_at>NOW()) OR (status='active' AND expires_at>NOW()) OR (status='overdue' AND expires_at>NOW()))`,
    [property.landlord_id,property.purpose==='sale'?'sale':'rental'])).rows[0];
  if(!ent)return res.status(409).json({error:{code:'LISTING_INACTIVE',message:'This listing is inactive'}});
  const id=uuid();
  await query(`INSERT INTO enquiries(id,property_id,landlord_id,seeker_id,name,phone,email,message)
    VALUES($1,$2,$3,$4,$5,$6,$7,$8)`,[id,property.id,property.landlord_id,req.user.id,b.name,b.phone,b.email||null,b.message]);
  await query(`INSERT INTO notifications(id,user_id,type,title,body,data) VALUES($1,$2,'enquiry','New property enquiry',$3,$4)`,
    [uuid(),property.landlord_id,b.message,JSON.stringify({propertyId:property.id,enquiryId:id})]);
  res.status(201).json({data:{id,propertyId:property.id,status:'new'}});
 }catch(e){next(e);}
});
router.get('/',authRequired,async(req,res,next)=>{
 try{
  let r;
  if(req.user.role==='landlord'||req.user.role==='admin')r=await query('SELECT * FROM enquiries WHERE landlord_id=$1 ORDER BY created_at DESC',[req.user.id]);
  else r=await query('SELECT * FROM enquiries WHERE seeker_id=$1 ORDER BY created_at DESC',[req.user.id]);
  res.json({data:r.rows});
 }catch(e){next(e);}
});
router.get('/mine',authRequired,requireRole('landlord','admin'),async(req,res,next)=>{
 try{const r=await query('SELECT * FROM enquiries WHERE landlord_id=$1 ORDER BY created_at DESC',[req.user.id]);res.json({data:r.rows});}catch(e){next(e);}
});
router.patch('/:id/status',authRequired,async(req,res,next)=>{
 try{
  const status=req.body?.status;
  if(!['new','read','replied','viewing_confirmed','closed'].includes(status))return res.status(400).json({error:{code:'VALIDATION_ERROR',message:'Invalid enquiry status'}});
  const row=(await query('SELECT * FROM enquiries WHERE id=$1',[req.params.id])).rows[0];
  if(!row)return res.status(404).json({error:{code:'NOT_FOUND',message:'Enquiry not found'}});
  if(req.user.role!=='admin'&&row.landlord_id!==req.user.id&&row.seeker_id!==req.user.id)return res.status(403).json({error:{code:'FORBIDDEN',message:'Cannot access another user enquiry'}});
  await query('UPDATE enquiries SET status=$1,updated_at=NOW() WHERE id=$2',[status,row.id]);
  res.json({ok:true,status});
 }catch(e){next(e);}
});
module.exports=router;
