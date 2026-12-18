const express = require('express');
const path = require('path');
const fs = require('fs');
const multer = require('multer');
const { v4: uuid } = require('uuid');
const { query, withTransaction } = require('../db');
const { authRequired, optionalAuth, requireRole, hasPropertyEntitlement } = require('../middleware/auth');
const {uploadBuffer,deleteStoredObject}=require('../services/storage');

const router = express.Router();
const uploadDir = path.join(__dirname,'../../storage/uploads/properties');
fs.mkdirSync(uploadDir,{recursive:true});
const upload=multer({
  storage:multer.memoryStorage(),
  limits:{fileSize:5*1024*1024,files:12},
  fileFilter:(_req,file,cb)=>{
    const allowed=['image/jpeg','image/png','image/webp','image/gif'];
    cb(allowed.includes(file.mimetype)?null:new Error('Only JPEG, PNG, WebP and GIF images are allowed'),allowed.includes(file.mimetype));
  }
});

function mapProperty(row){
  return {
    id:row.id,landlordId:row.landlord_id,title:row.title,description:row.description,purpose:row.purpose,type:row.type,
    county:row.county,countyCode:row.county_code,town:row.town,estate:row.estate,street:row.street,
    subCountyId:row.subcounty_id,bedrooms:row.bedrooms,bathrooms:row.bathrooms,toilets:row.toilets,
    size:row.size,sizeUnit:row.size_unit,price:Number(row.price),deposit:row.deposit,serviceCharge:row.service_charge,
    amenities:typeof row.amenities==='string'?JSON.parse(row.amenities):row.amenities||[],
    status:row.status,verified:!!row.verified,views:Number(row.views||0),coverImage:row.cover_image,
    createdAt:row.created_at,updatedAt:row.updated_at
  };
}

router.get('/',optionalAuth,async(req,res,next)=>{
  try{
    const page=Math.max(1,Number(req.query.page||1));
    const limit=Math.min(50,Math.max(1,Number(req.query.limit||12)));
    const offset=(page-1)*limit;
    const conditions=["p.status='published'"];
    const values=[];
    function param(value){values.push(value);return `$${values.length}`;}
    if(req.query.purpose&&['rent','sale','short'].includes(req.query.purpose))conditions.push(`p.purpose=${param(req.query.purpose)}`);
    if(req.query.type)conditions.push(`p.type=${param(req.query.type)}`);
    if(req.query.countyCode)conditions.push(`p.county_code=${param(req.query.countyCode)}`);
    if(req.query.subCountyId)conditions.push(`p.subcounty_id=${param(req.query.subCountyId)}`);
    if(req.query.town)conditions.push(`p.town ILIKE ${param('%'+req.query.town+'%')}`);
    if(req.query.estate)conditions.push(`p.estate ILIKE ${param('%'+req.query.estate+'%')}`);
    if(req.query.county)conditions.push(`(p.county ILIKE ${param('%'+req.query.county+'%')} OR p.county_code=${param(req.query.county)})`);
    if(req.query.subCountyId)conditions.push(`p.subcounty_id=${param(req.query.subCountyId)}`);
    if(req.query.minPrice!==undefined)conditions.push(`p.price>=${param(Number(req.query.minPrice))}`);
    if(req.query.maxPrice!==undefined)conditions.push(`p.price<=${param(Number(req.query.maxPrice))}`);
    if(req.query.bedrooms!==undefined)conditions.push(`p.bedrooms>=${param(Number(req.query.bedrooms))}`);
    if(req.query.bathrooms!==undefined)conditions.push(`p.bathrooms>=${param(Number(req.query.bathrooms))}`);
    if(req.query.furnished!==undefined)conditions.push(`p.furnished=${param(req.query.furnished==='true')}`);
    if(req.query.verified!==undefined)conditions.push(`p.verified=${param(req.query.verified==='true')}`);
    if(req.query.amenities) {
      const amenities = String(req.query.amenities).split(',').map(value => value.trim()).filter(Boolean);
      if (amenities.length) conditions.push(`p.amenities @> ${param(JSON.stringify(amenities))}::jsonb`);
    }
    if(req.query.q)conditions.push(`(p.title ILIKE ${param('%'+req.query.q+'%')} OR p.description ILIKE ${param('%'+req.query.q+'%')})`);
    const sort={price_asc:'p.price ASC',price_desc:'p.price DESC',oldest:'p.created_at ASC'}[req.query.sort]||'p.created_at DESC';
    values.push(limit,offset);
    const sql=`SELECT p.* FROM properties p
      WHERE ${conditions.join(' AND ')}
        AND EXISTS (
          SELECT 1 FROM landlord_entitlements e
          WHERE e.user_id=p.landlord_id AND e.category=(CASE WHEN p.purpose='sale' THEN 'sale' ELSE 'rental' END)
            AND ((e.status='trial_active' AND e.trial_expires_at>NOW())
              OR (e.status='active' AND e.expires_at>NOW())
              OR (e.status='overdue' AND e.expires_at>NOW()))
        )
      ORDER BY ${sort} LIMIT $${values.length-1} OFFSET $${values.length}`;
    const rows=await query(sql,values);
    const count=await query(`SELECT COUNT(*)::int count FROM properties p WHERE ${conditions.join(' AND ')}`,values.slice(0,-2));
    res.json({data:rows.rows.map(mapProperty),pagination:{page,limit,total:count.rows[0].count,pages:Math.ceil(count.rows[0].count/limit)}});
  }catch(error){next(error);}
});

router.get('/mine',authRequired,requireRole('landlord','admin'),async(req,res,next)=>{
  try{
    const landlordId=req.user.role==='admin'&&req.query.landlordId?req.query.landlordId:req.user.id;
    const result=await query('SELECT * FROM properties WHERE landlord_id=$1 ORDER BY created_at DESC',[landlordId]);
    res.json({data:result.rows.map(mapProperty)});
  }catch(error){next(error);}
});

router.get('/:id',optionalAuth,async(req,res,next)=>{
  try{
    const result=await query('SELECT * FROM properties WHERE id=$1',[req.params.id]);
    const row=result.rows[0];
    if(!row)return res.status(404).json({error:{code:'NOT_FOUND',message:'Property not found'}});
    if(row.status!=='published'){
      if(!req.user||(req.user.id!==row.landlord_id&&req.user.role!=='admin'))return res.status(404).json({error:{code:'NOT_FOUND',message:'Property not found'}});
    }else{
      const entitlement=await hasPropertyEntitlement(row.landlord_id,row.purpose);
      if(!entitlement)return res.status(404).json({error:{code:'NOT_FOUND',message:'Property not found'}});
      await query('UPDATE properties SET views=views+1 WHERE id=$1',[row.id]);
    }
    res.json({data:mapProperty(row)});
  }catch(error){next(error);}
});

router.post('/',authRequired,requireRole('landlord','admin'),async(req,res,next)=>{
  try{
    const b=req.body||{};
    if(!b.title||!b.purpose||!b.type||!(b.countyCode||b.county)||b.price==null){
      return res.status(400).json({error:{code:'VALIDATION_ERROR',message:'title, purpose, type, county and price are required'}});
    }
    if(!['rent','sale','short'].includes(b.purpose))return res.status(400).json({error:{code:'VALIDATION_ERROR',message:'Invalid purpose'}});
    const price=Number(b.price);
    if(!Number.isSafeInteger(price)||price<=0)return res.status(400).json({error:{code:'VALIDATION_ERROR',message:'Price must be a positive whole KES amount'}});
    const status=b.status||'draft';
    if(!['draft','pending','published','unavailable','occupied','sold','expired'].includes(status))return res.status(400).json({error:{code:'VALIDATION_ERROR',message:'Invalid listing status'}});
    if(status==='published'&&req.user.role!=='admin'){
      if(!req.user.verified)return res.status(403).json({error:{code:'LANDLORD_VERIFICATION_REQUIRED',message:'Landlord verification is required'}});
      if(!await hasPropertyEntitlement(req.user.id,b.purpose))return res.status(402).json({error:{code:'SUBSCRIPTION_REQUIRED',message:'An active trial or subscription is required'}});
    }
    const id=uuid();
    const result=await query(`INSERT INTO properties(
      id,landlord_id,title,description,purpose,type,county,county_code,subcounty_id,town,estate,street,address_notes,
      bedrooms,bathrooms,toilets,size,size_unit,furnished,price,deposit,service_charge,negotiable,amenities,status,cover_image
    ) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23,$24,$25,$26) RETURNING *`,
      [id,req.user.id,b.title.trim(),b.description||null,b.purpose,b.type,b.county||null,b.countyCode||null,b.subCountyId||null,
       b.town||null,b.estate||null,b.street||null,b.addressNotes||null,b.bedrooms??null,b.bathrooms??null,b.toilets??null,
       b.size??null,b.sizeUnit||'sqft',!!b.furnished,price,b.deposit??null,b.serviceCharge??null,!!b.negotiable,
       JSON.stringify(Array.isArray(b.amenities)?b.amenities:[]),status,b.coverImage||null]);
    if(Array.isArray(b.images)){
      for(let i=0;i<b.images.length;i++){
        await query('INSERT INTO property_images(id,property_id,url,sort_order,is_cover) VALUES($1,$2,$3,$4,$5)',
          [uuid(),id,b.images[i],i,i===0]);
      }
    }
    res.status(201).json({data:mapProperty(result.rows[0])});
  }catch(error){next(error);}
});

router.patch('/:id',authRequired,requireRole('landlord','admin'),async(req,res,next)=>{
  try{
    const found=await query('SELECT * FROM properties WHERE id=$1',[req.params.id]);
    const row=found.rows[0];
    if(!row)return res.status(404).json({error:{code:'NOT_FOUND',message:'Property not found'}});
    if(req.user.role!=='admin'&&row.landlord_id!==req.user.id)return res.status(403).json({error:{code:'FORBIDDEN',message:'Cannot modify another landlord property'}});
    const b=req.body||{};
    const fields=[];const values=[];
    function add(column,value){values.push(value);fields.push(`${column}=$${values.length}`);}
    for(const [key,column] of Object.entries({title:'title',description:'description',purpose:'purpose',type:'type',county:'county',countyCode:'county_code',subCountyId:'subcounty_id',town:'town',estate:'estate',street:'street',bedrooms:'bedrooms',bathrooms:'bathrooms',toilets:'toilets',size:'size',price:'price',deposit:'deposit',serviceCharge:'service_charge',coverImage:'cover_image'})){
      if(b[key]!==undefined)add(column,b[key]);
    }
    if(b.amenities!==undefined)add('amenities',JSON.stringify(b.amenities));
    if(!fields.length)return res.json({data:mapProperty(row)});
    fields.push('updated_at=NOW()');values.push(row.id);
    const updated=await query(`UPDATE properties SET ${fields.join(',')} WHERE id=$${values.length} RETURNING *`,values);
    res.json({data:mapProperty(updated.rows[0])});
  }catch(error){next(error);}
});

router.delete('/:id',authRequired,requireRole('landlord','admin'),async(req,res,next)=>{
  try{
    const row=(await query('SELECT * FROM properties WHERE id=$1',[req.params.id])).rows[0];
    if(!row)return res.status(404).json({error:{code:'NOT_FOUND',message:'Property not found'}});
    if(req.user.role!=='admin'&&row.landlord_id!==req.user.id)return res.status(403).json({error:{code:'FORBIDDEN',message:'Cannot delete another landlord property'}});
    await query("UPDATE properties SET status='expired',updated_at=NOW() WHERE id=$1",[row.id]);
    res.json({ok:true,status:'expired'});
  }catch(error){next(error);}
});

router.post('/:id/publish',authRequired,requireRole('landlord','admin'),async(req,res,next)=>{
  try{
    const row=(await query('SELECT * FROM properties WHERE id=$1',[req.params.id])).rows[0];
    if(!row)return res.status(404).json({error:{code:'NOT_FOUND',message:'Property not found'}});
    if(req.user.role!=='admin'&&row.landlord_id!==req.user.id)return res.status(403).json({error:{code:'FORBIDDEN',message:'Cannot publish another landlord property'}});
    if(req.user.role!=='admin'&&!await hasPropertyEntitlement(req.user.id,row.purpose))return res.status(402).json({error:{code:'SUBSCRIPTION_REQUIRED',message:'An active trial or subscription is required'}});
    const updated=await query("UPDATE properties SET status='published',updated_at=NOW() WHERE id=$1 RETURNING *",[row.id]);
    res.json({data:mapProperty(updated.rows[0])});
  }catch(error){next(error);}
});

router.post('/:id/status',authRequired,requireRole('landlord','admin'),async(req,res,next)=>{
  try{
    const status=req.body?.status;
    const allowed={available:'published',occupied:'occupied',sold:'sold',draft:'draft',expired:'expired'};
    if(!allowed[status])return res.status(400).json({error:{code:'VALIDATION_ERROR',message:'Invalid property status'}});
    const row=(await query('SELECT * FROM properties WHERE id=$1',[req.params.id])).rows[0];
    if(!row)return res.status(404).json({error:{code:'NOT_FOUND',message:'Property not found'}});
    if(req.user.role!=='admin'&&row.landlord_id!==req.user.id)return res.status(403).json({error:{code:'FORBIDDEN',message:'Cannot modify another landlord property'}});
    const updated=await query('UPDATE properties SET status=$1,updated_at=NOW() WHERE id=$2 RETURNING *',[allowed[status],row.id]);
    res.json({data:mapProperty(updated.rows[0])});
  }catch(error){next(error);}
});

router.post('/:id/images',authRequired,requireRole('landlord','admin'),upload.array('images',12),async(req,res,next)=>{
  try{
    const row=(await query('SELECT * FROM properties WHERE id=$1',[req.params.id])).rows[0];
    if(!row)return res.status(404).json({error:{code:'NOT_FOUND',message:'Property not found'}});
    if(req.user.role!=='admin'&&row.landlord_id!==req.user.id)return res.status(403).json({error:{code:'FORBIDDEN',message:'Cannot modify another landlord property'}});
    const max=await query('SELECT COALESCE(MAX(sort_order),-1)::int max FROM property_images WHERE property_id=$1',[row.id]);
    let sort=max.rows[0].max+1;
    for(const file of req.files||[]){
      const stored=await uploadBuffer(file);
      await query('INSERT INTO property_images(id,property_id,url,sort_order,is_cover) VALUES($1,$2,$3,$4,$5)',
        [uuid(),row.id,stored.url,sort++,false]);
    }
    const images=await query('SELECT * FROM property_images WHERE property_id=$1 ORDER BY sort_order',[row.id]);
    res.status(201).json({data:images.rows});
  }catch(error){next(error);}
});

router.delete('/:id/images/:imageId',authRequired,requireRole('landlord','admin'),async(req,res,next)=>{
  try{
    const row=(await query('SELECT * FROM properties WHERE id=$1',[req.params.id])).rows[0];
    if(!row)return res.status(404).json({error:{code:'NOT_FOUND',message:'Property not found'}});
    if(req.user.role!=='admin'&&row.landlord_id!==req.user.id)return res.status(403).json({error:{code:'FORBIDDEN',message:'Cannot modify another landlord property'}});
    const image=(await query('SELECT * FROM property_images WHERE id=$1 AND property_id=$2',[req.params.imageId,row.id])).rows[0];
    if(image)await deleteStoredObject(image.url);
    await query('DELETE FROM property_images WHERE id=$1 AND property_id=$2',[req.params.imageId,row.id]);
    res.json({ok:true});
  }catch(error){next(error);}
});

router.patch('/:id/images/reorder', authRequired, requireRole('landlord','admin'), async (req, res, next) => {
  try {
    const row = (await query('SELECT * FROM properties WHERE id=$1', [req.params.id])).rows[0];
    if (!row) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Property not found' } });
    if (req.user.role !== 'admin' && row.landlord_id !== req.user.id) return res.status(403).json({ error: { code: 'FORBIDDEN', message: 'Cannot modify another landlord property' } });
    const ids = Array.isArray(req.body?.imageIds) ? req.body.imageIds : null;
    if (!ids) return res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'imageIds array is required' } });
    await withTransaction(async client => {
      for (let index = 0; index < ids.length; index++) {
        const result = await client.query('UPDATE property_images SET sort_order=$1,is_cover=$2 WHERE id=$3 AND property_id=$4',
          [index, index === 0, ids[index], row.id]);
        if (result.rowCount !== 1) throw Object.assign(new Error('One or more images do not belong to this property'), { status: 400, code: 'VALIDATION_ERROR' });
      }
    });
    const images = await query('SELECT * FROM property_images WHERE property_id=$1 ORDER BY sort_order', [row.id]);
    res.json({ data: images.rows });
  } catch (error) {
    if (error.status) return res.status(error.status).json({ error: { code: error.code, message: error.message } });
    next(error);
  }
});

module.exports=router;
