const express = require('express');
const { v4: uuid } = require('uuid');
const { query, withTransaction } = require('../db');
const { authRequired, requireRole, publicUser } = require('../middleware/auth');

const router = express.Router();

router.get('/me', authRequired, (req,res)=>res.json({user:publicUser(req.user)}));

router.patch('/me', authRequired, async (req,res,next)=>{
  try {
    const b=req.body||{};
    const fields=[];
    const values=[];
    function add(column,value){values.push(value);fields.push(`${column}=$${values.length}`);}
    if(b.fullName!==undefined)add('full_name',String(b.fullName).trim());
    if(b.phone!==undefined)add('phone',String(b.phone).trim());
    if(b.businessName!==undefined)add('business_name',b.businessName);
    if(b.location!==undefined)add('location',b.location);
    if(b.countyCode!==undefined)add('county_code',b.countyCode);
    if(b.subCountyId!==undefined)add('subcounty_id',b.subCountyId);
    if(b.preferredLocation!==undefined)add('preferred_location',b.preferredLocation);
    if(b.propertyInterest!==undefined)add('property_interest',b.propertyInterest);
    if(b.showPhone!==undefined)add('show_phone',!!b.showPhone);
    if(!fields.length)return res.json({user:publicUser(req.user)});
    fields.push(`updated_at=NOW()`);
    values.push(req.user.id);
    const result=await query(`UPDATE users SET ${fields.join(',')} WHERE id=$${values.length} RETURNING *`,values);
    res.json({user:publicUser(result.rows[0])});
  }catch(error){next(error);}
});

router.get('/',authRequired,requireRole('admin'),async(req,res,next)=>{
  try{
    const page=Math.max(1,Number(req.query.page||1));
    const limit=Math.min(100,Math.max(1,Number(req.query.limit||50)));
    const offset=(page-1)*limit;
    const result=await query('SELECT * FROM users ORDER BY created_at DESC LIMIT $1 OFFSET $2',[limit,offset]);
    res.json({data:result.rows.map(publicUser),page,limit});
  }catch(error){next(error);}
});

router.get('/:id', authRequired, requireRole('admin'), async (req, res, next) => {
  try {
    const result = await query('SELECT * FROM users WHERE id=$1', [req.params.id]);
    if (!result.rows[0]) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'User not found' } });
    res.json({ data: publicUser(result.rows[0]) });
  } catch (error) { next(error); }
});

router.patch('/:id/role', authRequired, requireRole('admin'), async (req, res, next) => {
  try {
    const role = req.body?.role;
    if (!['landlord', 'seeker', 'admin'].includes(role)) return res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'Invalid role' } });
    const result = await query('UPDATE users SET role=$1,token_version=token_version+1,updated_at=NOW() WHERE id=$2 RETURNING *', [role, req.params.id]);
    if (!result.rows[0]) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'User not found' } });
    await query('INSERT INTO admin_audit_log(id,actor_id,action,target_type,target_id,details) VALUES($1,$2,$3,$4,$5,$6)',
      [uuid(), req.user.id, 'user.role.update', 'user', req.params.id, JSON.stringify({ role })]);
    res.json({ data: publicUser(result.rows[0]) });
  } catch (error) { next(error); }
});

router.patch('/:id/suspend',authRequired,requireRole('admin'),async(req,res,next)=>{
  try{
    const suspended=req.body?.suspended===true;
    await withTransaction(async client=>{
      await client.query('UPDATE users SET suspended=$1,updated_at=NOW() WHERE id=$2',[suspended,req.params.id]);
      await client.query('INSERT INTO admin_audit_log(id,actor_id,action,target_type,target_id,details) VALUES($1,$2,$3,$4,$5,$6)',
        [uuid(),req.user.id,suspended?'user.suspend':'user.unsuspend','user',req.params.id,JSON.stringify({suspended})]);
    });
    res.json({ok:true,suspended});
  }catch(error){next(error);}
});

router.patch('/:id/verification',authRequired,requireRole('admin'),async(req,res,next)=>{
  try{
    const b=req.body||{};
    const allowed=['pending','under_review','verified','rejected','additional_information_required','suspended'];
    if(!allowed.includes(b.status)||!b.note||String(b.note).length>500){
      return res.status(400).json({error:{code:'VALIDATION_ERROR',message:'A valid verification status and review note are required'}});
    }
    await withTransaction(async client=>{
      const found=await client.query("SELECT * FROM users WHERE id=$1 AND role='landlord'",[req.params.id]);
      const user=found.rows[0];
      if(!user){
        const error=new Error('Landlord not found');error.status=404;error.code='NOT_FOUND';throw error;
      }
      if(b.status==='verified'&&(!user.identity_hash||!user.email_verified||b.phoneVerified!==true||user.property_authority_status!=='approved')){
        const error=new Error('Verified email, phone, identity and property authority are required');
        error.status=409;error.code='VERIFICATION_REQUIREMENTS_NOT_MET';throw error;
      }
      const authority=b.propertyAuthorityStatus||user.property_authority_status;
      await client.query(`UPDATE users SET landlord_verification_status=$1,property_authority_status=$2,
        phone_verified=CASE WHEN $3 THEN true ELSE phone_verified END,verified=$4,updated_at=NOW() WHERE id=$5`,
        [b.status,authority,!!b.phoneVerified,b.status==='verified',user.id]);
      await client.query('INSERT INTO landlord_verification_history(id,user_id,actor_id,status,note) VALUES($1,$2,$3,$4,$5)',
        [uuid(),user.id,req.user.id,b.status,String(b.note).trim()]);
      await client.query('INSERT INTO admin_audit_log(id,actor_id,action,target_type,target_id,details) VALUES($1,$2,$3,$4,$5,$6)',
        [uuid(),req.user.id,'landlord.verification','user',user.id,JSON.stringify({status:b.status,authority,note:String(b.note).trim()})]);
      if(b.status==='verified'){
        const claim=await client.query('INSERT INTO landlord_trial_claims(identity_hash,user_id) VALUES($1,$2) ON CONFLICT(identity_hash) DO NOTHING RETURNING identity_hash',[user.identity_hash,user.id]);
        if(claim.rows[0]){
          await client.query(`INSERT INTO landlord_entitlements(id,user_id,category,status,trial_started_at,trial_expires_at)
            VALUES($1,$2,'rental','trial_active',NOW(),NOW()+INTERVAL '48 hours')
            ON CONFLICT(user_id,category) DO NOTHING`,[uuid(),user.id]);
          await client.query(`INSERT INTO landlord_entitlements(id,user_id,category,status,trial_started_at,trial_expires_at)
            VALUES($1,$2,'sale','trial_active',NOW(),NOW()+INTERVAL '48 hours')
            ON CONFLICT(user_id,category) DO NOTHING`,[uuid(),user.id]);
        }
      }
    });
    const updated=await query('SELECT * FROM users WHERE id=$1',[req.params.id]);
    res.json({user:publicUser(updated.rows[0])});
  }catch(error){if(error.status)return res.status(error.status).json({error:{code:error.code,message:error.message}});next(error);}
});

module.exports=router;
