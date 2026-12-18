const express=require('express');
const {query}=require('../db');
const {authRequired}=require('../middleware/auth');
const router=express.Router();
router.get('/',authRequired,async(req,res,next)=>{try{
  const r=await query(`SELECT p.* FROM favourites f JOIN properties p ON p.id=f.property_id WHERE f.user_id=$1 ORDER BY f.created_at DESC`,[req.user.id]);
  res.json({data:r.rows});
}catch(e){next(e);}});
router.post('/:propertyId',authRequired,async(req,res,next)=>{try{
  await query('INSERT INTO favourites(user_id,property_id) VALUES($1,$2) ON CONFLICT DO NOTHING',[req.user.id,req.params.propertyId]);
  res.status(201).json({ok:true});
}catch(e){next(e);}});
router.delete('/:propertyId',authRequired,async(req,res,next)=>{try{
  await query('DELETE FROM favourites WHERE user_id=$1 AND property_id=$2',[req.user.id,req.params.propertyId]);
  res.json({ok:true});
}catch(e){next(e);}});
module.exports=router;
