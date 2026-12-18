const {query}=require('../db');

async function expireLandlordListings(){
  await query(`UPDATE landlord_entitlements SET status='trial_expired',updated_at=NOW()
    WHERE status='trial_active' AND trial_expires_at<=NOW()`);
  await query(`UPDATE landlord_entitlements SET status='expired',updated_at=NOW()
    WHERE status='active' AND expires_at<=NOW()`);
  await query(`UPDATE properties p SET status='expired',updated_at=NOW()
    WHERE p.status='published' AND NOT EXISTS (
      SELECT 1 FROM landlord_entitlements e
      WHERE e.user_id=p.landlord_id
        AND e.category=(CASE WHEN p.purpose='sale' THEN 'sale' ELSE 'rental' END)
        AND ((e.status='trial_active' AND e.trial_expires_at>NOW())
          OR (e.status='active' AND e.expires_at>NOW()))
    )`);
}
async function hasPublicEntitlement(userId,purpose){
  const category=purpose==='sale'?'sale':'rental';
  const r=await query(`SELECT 1 FROM landlord_entitlements WHERE user_id=$1 AND category=$2
    AND ((status='trial_active' AND trial_expires_at>NOW()) OR (status='active' AND expires_at>NOW()) OR (status='overdue' AND expires_at>NOW())) LIMIT 1`,
    [userId,category]);
  return !!r.rows[0];
}
module.exports={expireLandlordListings,hasPublicEntitlement};
