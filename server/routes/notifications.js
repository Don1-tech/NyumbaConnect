const express=require('express');
const {query}=require('../db');
const {authRequired}=require('../middleware/auth');
const router=express.Router();
router.get('/',authRequired,async(req,res,next)=>{try{
  const r=await query('SELECT * FROM notifications WHERE user_id=$1 ORDER BY created_at DESC LIMIT 100',[req.user.id]);
  res.json({data:r.rows});
}catch(e){next(e);}});
router.patch('/:id/read',authRequired,async(req,res,next)=>{try{
  await query('UPDATE notifications SET read_at=NOW() WHERE id=$1 AND user_id=$2',[req.params.id,req.user.id]);
  res.json({ok:true});
}catch(e){next(e);}});
router.patch('/read-all',authRequired,async(req,res,next)=>{try{
  await query('UPDATE notifications SET read_at=NOW() WHERE user_id=$1 AND read_at IS NULL',[req.user.id]);
  res.json({ok:true});
}catch(e){next(e);}});
module.exports=router;
