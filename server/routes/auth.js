const express = require('express');
const bcrypt = require('bcryptjs');
const crypto = require('crypto');
const { v4: uuid } = require('uuid');
const { OAuth2Client } = require('google-auth-library');
const { query, withTransaction } = require('../db');
const { signToken, authRequired, publicUser, hasActiveSubscription } = require('../middleware/auth');
const { resolveLocation } = require('../services/locations');

const router = express.Router();

function validateEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

router.post('/register', async (req, res, next) => {
  try {
    const b = req.body || {};
    let googleProfile=null;
    if(b.googleCredential){
      const clientId=String(process.env.GOOGLE_CLIENT_ID||'').trim();
      if(!clientId)return res.status(503).json({error:{code:'GOOGLE_NOT_CONFIGURED',message:'Google sign-in is not configured'}});
      try{
        const ticket=await new OAuth2Client(clientId).verifyIdToken({idToken:b.googleCredential,audience:clientId});
        const payload=ticket.getPayload();
        if(!payload?.sub||!payload.email||payload.email_verified!==true)return res.status(401).json({error:{code:'GOOGLE_EMAIL_UNVERIFIED',message:'Google must verify the email address'}});
        googleProfile={subject:payload.sub,email:payload.email.toLowerCase(),fullName:payload.name||payload.email};
      }catch{return res.status(401).json({error:{code:'INVALID_GOOGLE_CREDENTIAL',message:'Google could not verify this credential'}});}
    }
    const role = b.role === 'landlord' ? 'landlord' : 'seeker';
    const fullName=googleProfile?.fullName||b.fullName;
    const email=googleProfile?.email||b.email;
    if (!fullName || !email || (!b.password && !googleProfile)) {
      return res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'Name, email and password are required' } });
    }
    if (!validateEmail(email)) return res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'Invalid email address' } });
    if (!b.phone || !/^[+()\d\s-]{7,20}$/.test(b.phone)) {
      return res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'Enter a valid phone number' } });
    }
    if (!googleProfile&&!b.password || (!googleProfile&&b.password.length < 8)) {
      return res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'Password must be at least 8 characters' } });
    }
    if (b.confirmPassword != null && b.password !== b.confirmPassword) {
      return res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'Passwords do not match' } });
    }
    if (role && !['landlord','seeker'].includes(role)) {
      return res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'Role must be landlord or seeker' } });
    }
    const location = resolveLocation(b.countyCode, b.subCountyId);
    if (location.error || !location.subCounty) {
      return res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: location.error || 'Select a sub-county' } });
    }

    let identityHash = null;
    if (role === 'landlord') {
      if (!b.residentialAddress || !b.identityNumber || !['national_id','passport'].includes(b.identityType)) {
        return res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'Residential address and identity details are required' } });
      }
      if (!process.env.LANDLORD_ID_HMAC_KEY || process.env.LANDLORD_ID_HMAC_KEY.length < 32) {
        return res.status(503).json({ error: { code: 'IDENTITY_DEDUP_NOT_CONFIGURED', message: 'Landlord identity verification is not configured' } });
      }
      const normalized = String(b.identityNumber).normalize('NFKC').toUpperCase().replace(/[\s-]/g,'');
      if (!/^[A-Z0-9]{5,24}$/.test(normalized)) {
        return res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'Identity number format is invalid' } });
      }
      identityHash = crypto.createHmac('sha256', process.env.LANDLORD_ID_HMAC_KEY).update(normalized).digest('hex');
    }

    const registeredEmail=email.trim().toLowerCase();
    const id = uuid();
    const passwordHash = await bcrypt.hash(googleProfile?crypto.randomBytes(48).toString('base64url'):b.password, 12);
    const user = await withTransaction(async client => {
      const existing = await client.query('SELECT id FROM users WHERE LOWER(email)=LOWER($1)', [registeredEmail]);
      if (existing.rows[0]) {
        const error = new Error('Email already registered');
        error.status = 409;
        error.code = 'VALIDATION_ERROR';
        throw error;
      }
      if (identityHash) {
        const duplicate = await client.query('SELECT id FROM users WHERE identity_hash=$1', [identityHash]);
        if (duplicate.rows[0]) {
          const error = new Error('This identity is already associated with a landlord account');
          error.status = 409;
          error.code = 'DUPLICATE_IDENTITY';
          throw error;
        }
      }
      const result = await client.query(`
        INSERT INTO users (
          id,full_name,email,phone,password_hash,role,account_type,business_name,location,
          county_code,subcounty_id,preferred_location,property_interest,identity_type,identity_hash,
          landlord_verification_status,residential_address,google_sub,email_verified,verified
        ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,false,false)
        RETURNING *`,
        [id,fullName.trim(),registeredEmail,b.phone.trim(),passwordHash,role,b.accountType || null,b.businessName || null,
         role === 'seeker' ? b.preferredLocation : `${location.county.name}, ${location.subCounty.name}`,
         location.county.code,location.subCounty.id,role === 'seeker' ? b.preferredLocation : null,
         role === 'seeker' ? b.propertyInterest : null,         role === 'landlord' ? b.identityType : null,
         identityHash,role === 'landlord' ? 'pending' : 'not_started',
         role === 'landlord' ? b.residentialAddress.trim() : null,
         googleProfile?.subject||null]);
      if(!googleProfile){
        const token=uuid();
        await client.query(
          'INSERT INTO email_verification_tokens(id,user_id,token,expires_at) VALUES($1,$2,$3,NOW()+INTERVAL \'1 day\')',
          [uuid(),id,token]);
        result.rows[0]._verificationToken=token;
      }else{
        await client.query('UPDATE users SET email_verified=true WHERE id=$1',[id]);
        result.rows[0].email_verified=true;
      }
      return result.rows[0];
    });
    res.status(201).json({
      user: publicUser(user),
      accessToken: signToken(user),
      verificationToken: process.env.NODE_ENV !== 'production' && process.env.ALLOW_DEV_EMAIL_VERIFICATION === 'true'
        ? user._verificationToken : undefined
    });
  } catch (error) {
    if (error.status) return res.status(error.status).json({ error: { code: error.code || 'VALIDATION_ERROR', message: error.message } });
    next(error);
  }
});

router.post('/login', async (req, res, next) => {
  try {
    const { email,password } = req.body || {};
    if (!email || !password) return res.status(400).json({ error: { code:'VALIDATION_ERROR', message:'Email and password required' } });
    const result = await query('SELECT * FROM users WHERE LOWER(email)=LOWER($1)', [email.trim()]);
    const user = result.rows[0];
    if (!user || !(await bcrypt.compare(password,user.password_hash))) {
      return res.status(401).json({ error:{ code:'UNAUTHORIZED', message:'Invalid email or password' } });
    }
    if (!user.email_verified) return res.status(403).json({ error:{ code:'EMAIL_VERIFICATION_REQUIRED', message:'Verify your email address before signing in' } });
    if (user.suspended) return res.status(403).json({ error:{ code:'FORBIDDEN', message:'Account suspended' } });
    res.json({ user:publicUser(user), accessToken:signToken(user) });
  } catch (error) { next(error); }
});

router.post('/logout', authRequired, async (req,res,next) => {
  try {
    await query('UPDATE users SET token_version=token_version+1,updated_at=NOW() WHERE id=$1',[req.user.id]);
    res.json({ ok:true });
  } catch (error) { next(error); }
});

router.get('/me', authRequired, async (req,res,next) => {
  try {
    const sub = await hasActiveSubscription(req.user.id);
    res.json({ user:publicUser(req.user), subscription:sub ? { id:sub.id,status:sub.status,expiresAt:sub.expires_at } : null });
  } catch (error) { next(error); }
});

router.post('/forgot-password', async (req,res,next) => {
  try {
    const email = req.body?.email;
    if (email) {
      const found = await query('SELECT id FROM users WHERE LOWER(email)=LOWER($1)',[email.trim()]);
      if (found.rows[0]) {
        await query('INSERT INTO password_reset_tokens(id,user_id,token,expires_at) VALUES($1,$2,$3,NOW()+INTERVAL \'1 hour\')',
          [uuid(),found.rows[0].id,uuid()]);
      }
    }
    res.json({ message:'If an account exists, a reset link has been sent' });
  } catch (error) { next(error); }
});

router.post('/reset-password', async (req,res,next) => {
  try {
    const {token,password}=req.body || {};
    if (!token || !password || password.length<8) return res.status(400).json({ error:{code:'VALIDATION_ERROR',message:'Valid token and password (min 8) required'} });
    await withTransaction(async client=>{
      const row=await client.query('SELECT * FROM password_reset_tokens WHERE token=$1 AND used_at IS NULL AND expires_at>NOW()',[token]);
      if (!row.rows[0]) {
        const error=new Error('Invalid or expired reset token'); error.status=400; error.code='VALIDATION_ERROR'; throw error;
      }
      const hash=await bcrypt.hash(password,12);
      await client.query('UPDATE users SET password_hash=$1,token_version=token_version+1,updated_at=NOW() WHERE id=$2',[hash,row.rows[0].user_id]);
      await client.query('UPDATE password_reset_tokens SET used_at=NOW() WHERE user_id=$1 AND used_at IS NULL',[row.rows[0].user_id]);
    });
    res.json({ message:'Password updated successfully' });
  } catch(error){ if(error.status)return res.status(error.status).json({error:{code:error.code,message:error.message}}); next(error); }
});

router.post('/verify-email', async (req,res,next) => {
  try {
    const token=req.body?.token;
    if(!token)return res.status(400).json({error:{code:'VALIDATION_ERROR',message:'Token required'}});
    await withTransaction(async client=>{
      const row=await client.query('SELECT * FROM email_verification_tokens WHERE token=$1 AND used_at IS NULL AND expires_at>NOW()',[token]);
      if(!row.rows[0]){const error=new Error('Invalid or expired token');error.status=400;error.code='VALIDATION_ERROR';throw error;}
      await client.query('UPDATE users SET email_verified=true,updated_at=NOW() WHERE id=$1',[row.rows[0].user_id]);
      await client.query('UPDATE email_verification_tokens SET used_at=NOW() WHERE id=$1',[row.rows[0].id]);
    });
    res.json({message:'Email verified'});
  }catch(error){if(error.status)return res.status(error.status).json({error:{code:error.code,message:error.message}});next(error);}
});

router.get('/google/config', (_req,res)=>{
  const clientId=String(process.env.GOOGLE_CLIENT_ID||'').trim();
  res.json({enabled:!!clientId,clientId:clientId||null});
});

router.post('/google/login', async (req,res,next)=>{
  try{
    const credential=req.body?.credential;
    const clientId=String(process.env.GOOGLE_CLIENT_ID||'').trim();
    if(!clientId)return res.status(503).json({error:{code:'GOOGLE_NOT_CONFIGURED',message:'Google sign-in is not configured'}});
    if(!credential)return res.status(400).json({error:{code:'GOOGLE_CREDENTIAL_REQUIRED',message:'A Google credential is required'}});
    const ticket=await new OAuth2Client(clientId).verifyIdToken({idToken:credential,audience:clientId});
    const payload=ticket.getPayload();
    if(!payload?.sub||!payload.email||payload.email_verified!==true)return res.status(401).json({error:{code:'GOOGLE_EMAIL_UNVERIFIED',message:'Google must verify the email address'}});
    const found=await query('SELECT * FROM users WHERE google_sub=$1',[payload.sub]);
    let user=found.rows[0];
    if(!user){
      const email=payload.email.toLowerCase();
      const existing=await query('SELECT id FROM users WHERE LOWER(email)=LOWER($1)',[email]);
      if(existing.rows[0])return res.status(409).json({error:{code:'GOOGLE_ACCOUNT_LINK_REQUIRED',message:'An account already uses this email'}});
      return res.status(404).json({error:{code:'GOOGLE_REGISTRATION_REQUIRED',message:'Create an account before linking Google'}});
    }
    if(user.suspended)return res.status(403).json({error:{code:'FORBIDDEN',message:'Account suspended'}});
    res.json({user:publicUser(user),accessToken:signToken(user)});
  }catch(error){if(error.message?.includes('Wrong recipient')||error.message?.includes('Invalid'))return res.status(401).json({error:{code:'INVALID_GOOGLE_CREDENTIAL',message:'Google could not verify this credential'}});next(error);}
});

module.exports=router;
