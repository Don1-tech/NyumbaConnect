const express=require('express');
const {query}=require('../db');
const {authRequired,requireRole}=require('../middleware/auth');
const router=express.Router();

router.get('/landlord',authRequired,requireRole('landlord','admin'),async(req,res,next)=>{
  try{
    const uid=req.user.id;
    const [properties,pending,accepted,enquiries,notifications,subscription]=await Promise.all([
      query('SELECT status,views FROM properties WHERE landlord_id=$1',[uid]),
      query("SELECT COUNT(*)::int c FROM viewings WHERE landlord_id=$1 AND status='pending'",[uid]),
      query("SELECT COUNT(*)::int c FROM viewings WHERE landlord_id=$1 AND status='accepted'",[uid]),
      query("SELECT COUNT(*)::int c FROM enquiries WHERE landlord_id=$1 AND status='new'",[uid]),
      query('SELECT COUNT(*)::int c FROM notifications WHERE user_id=$1 AND read_at IS NULL',[uid]),
      query(`SELECT status,expires_at,plan_id FROM landlord_entitlements e
        LEFT JOIN subscription_plans p ON p.category=e.category
        WHERE e.user_id=$1 AND ((e.status='active' AND e.expires_at>NOW()) OR (e.status='trial_active' AND e.trial_expires_at>NOW()))
        ORDER BY COALESCE(e.expires_at,e.trial_expires_at) DESC LIMIT 1`,[uid])
    ]);
    const total=properties.rows.length;
    res.json({stats:{
      totalListings:total,publishedListings:properties.rows.filter(r=>r.status==='published').length,
      draftListings:properties.rows.filter(r=>r.status==='draft').length,
      totalViews:properties.rows.reduce((sum,r)=>sum+Number(r.views||0),0),
      pendingViewings:pending.rows[0].c,acceptedViewings:accepted.rows[0].c,
      unreadEnquiries:enquiries.rows[0].c,unreadNotifications:notifications.rows[0].c
    },subscription:subscription.rows[0]||null});
  }catch(error){next(error);}
});

router.get('/seeker',authRequired,requireRole('seeker','admin'),async(req,res,next)=>{
  try{
    const uid=req.user.id;
    const [favourites,pending,accepted,enquiries,notifications]=await Promise.all([
      query('SELECT COUNT(*)::int c FROM favourites WHERE user_id=$1',[uid]),
      query("SELECT COUNT(*)::int c FROM viewings WHERE seeker_id=$1 AND status='pending'",[uid]),
      query("SELECT COUNT(*)::int c FROM viewings WHERE seeker_id=$1 AND status='accepted'",[uid]),
      query('SELECT COUNT(*)::int c FROM enquiries WHERE seeker_id=$1',[uid]),
      query('SELECT COUNT(*)::int c FROM notifications WHERE user_id=$1 AND read_at IS NULL',[uid])
    ]);
    res.json({stats:{favourites:favourites.rows[0].c,pendingViewings:pending.rows[0].c,acceptedViewings:accepted.rows[0].c,enquiries:enquiries.rows[0].c,unreadNotifications:notifications.rows[0].c},subscription:null});
  }catch(error){next(error);}
});

router.get('/admin',authRequired,requireRole('admin'),async(req,res,next)=>{
  try{
    const [roles,properties,published,active,revenue,viewings,enquiries]=await Promise.all([
      query('SELECT role,COUNT(*)::int c FROM users GROUP BY role'),
      query('SELECT COUNT(*)::int c FROM properties'),
      query("SELECT COUNT(*)::int c FROM properties WHERE status='published'"),
      query("SELECT COUNT(*)::int c FROM subscriptions WHERE status='active' AND expires_at>NOW()"),
      query("SELECT COALESCE(SUM(amount_kes),0)::bigint s FROM payments WHERE status='completed'"),
      query('SELECT COUNT(*)::int c FROM viewings'),
      query('SELECT COUNT(*)::int c FROM enquiries')
    ]);
    const byRole=Object.fromEntries(roles.rows.map(r=>[r.role,r.c]));
    res.json({stats:{totalUsers:roles.rows.reduce((sum,r)=>sum+r.c,0),landlords:byRole.landlord||0,seekers:byRole.seeker||0,properties:properties.rows[0].c,published:published.rows[0].c,activeSubscriptions:active.rows[0].c,revenueKes:Number(revenue.rows[0].s),viewings:viewings.rows[0].c,enquiries:enquiries.rows[0].c}});
  }catch(error){next(error);}
});
module.exports=router;
