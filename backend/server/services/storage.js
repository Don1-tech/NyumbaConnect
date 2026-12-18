const path=require('path');
const fs=require('fs');

function localUrl(fileName){
  return `/uploads/properties/${fileName}`;
}

async function uploadBuffer(file){
  if(process.env.STORAGE_PROVIDER==='cloudinary'){
    if(!process.env.CLOUDINARY_CLOUD_NAME||!process.env.CLOUDINARY_API_KEY||!process.env.CLOUDINARY_API_SECRET){
      throw new Error('CLOUDINARY configuration is incomplete');
    }
    const cloudinary=require('cloudinary').v2;
    cloudinary.config({
      cloud_name:process.env.CLOUDINARY_CLOUD_NAME,
      api_key:process.env.CLOUDINARY_API_KEY,
      api_secret:process.env.CLOUDINARY_API_SECRET,
      secure:true
    });
    return new Promise((resolve,reject)=>{
      const stream=cloudinary.uploader.upload_stream({
        folder:'propertyconnect/properties',
        resource_type:'image',
        transformation:[{width:1600,height:1600,crop:'limit',quality:'auto',fetch_format:'auto'}]
      },(error,result)=>{
        if(error)return reject(error);
        resolve({url:result.secure_url,publicId:result.public_id});
      });
      stream.end(file.buffer);
    });
  }
  const uploadDir=path.join(__dirname,'../../storage/uploads/properties');
  fs.mkdirSync(uploadDir,{recursive:true});
  const name=`${require('crypto').randomUUID()}${path.extname(file.originalname||'').toLowerCase()||'.jpg'}`;
  fs.writeFileSync(path.join(uploadDir,name),file.buffer);
  return {url:localUrl(name),publicId:name};
}

async function deleteStoredObject(publicIdOrUrl){
  if(process.env.STORAGE_PROVIDER==='cloudinary'&&publicIdOrUrl&&!/^https?:/.test(publicIdOrUrl)){
    const cloudinary=require('cloudinary').v2;
    cloudinary.config({
      cloud_name:process.env.CLOUDINARY_CLOUD_NAME,
      api_key:process.env.CLOUDINARY_API_KEY,
      api_secret:process.env.CLOUDINARY_API_SECRET,
      secure:true
    });
    await cloudinary.uploader.destroy(publicIdOrUrl);
  }else if(process.env.STORAGE_PROVIDER!=='cloudinary'&&publicIdOrUrl?.startsWith('/uploads/properties/')){
    const fileName=path.basename(publicIdOrUrl);
    const filePath=path.join(__dirname,'../../storage/uploads/properties',fileName);
    if(fs.existsSync(filePath))fs.unlinkSync(filePath);
  }
}

module.exports={uploadBuffer,deleteStoredObject,localUrl};
