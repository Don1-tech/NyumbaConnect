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
router.get('/preferences', authRequired, async (req, res, next) => {
  try {
    const result = await query('SELECT * FROM notification_preferences WHERE user_id=$1', [req.user.id]);
    res.json({ data: result.rows[0] || { emailEnabled: true, pushEnabled: true, marketingEnabled: false } });
  } catch (error) { next(error); }
});
router.patch('/preferences', authRequired, async (req, res, next) => {
  try {
    const b = req.body || {};
    const result = await query(`
      INSERT INTO notification_preferences(user_id,email_enabled,push_enabled,marketing_enabled)
      VALUES($1,$2,$3,$4)
      ON CONFLICT(user_id) DO UPDATE SET
        email_enabled=EXCLUDED.email_enabled,
        push_enabled=EXCLUDED.push_enabled,
        marketing_enabled=EXCLUDED.marketing_enabled,
        updated_at=NOW()
      RETURNING *`,
      [req.user.id, b.emailEnabled !== false, b.pushEnabled !== false, b.marketingEnabled === true]);
    res.json({ data: result.rows[0] });
  } catch (error) { next(error); }
});
module.exports=router;
