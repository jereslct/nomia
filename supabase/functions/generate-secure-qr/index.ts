import { z,preflight,parseBody,authenticate,requireAdmin,orgAccess,quota,response,failure,HttpError,signingKey,audit } from '../_shared/security.ts';
const schema=z.object({location_id:z.string().uuid(),duration_seconds:z.union([z.literal(30),z.literal(60),z.literal(300)]).default(30)}).strict();
Deno.serve(async(req)=>{const early=preflight(req);if(early)return early;try{
 const {caller,admin,user}=await authenticate(req);await requireAdmin(caller,user.id);const body=await parseBody(req,schema);
 const {data:location,error}=await admin.from('locations').select('id,organization_id,is_active').eq('id',body.location_id).maybeSingle();
 if(error||!location?.organization_id||!location.is_active)throw new HttpError(403,'Ubicación no autorizada');
 await orgAccess(admin,location.organization_id,user.id,true);await quota(admin,user.id,'qr.generate');
 const expiresAt=Date.now()+body.duration_seconds*1000;const payload=`${crypto.randomUUID()}|${location.id}|${expiresAt}`;
 const bytes=new Uint8Array(await crypto.subtle.sign('HMAC',await signingKey(),new TextEncoder().encode(payload)));
 const signature=btoa(String.fromCharCode(...bytes)).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
 const {data:qr,error:insertError}=await admin.from('qr_codes').insert({location_id:location.id,code:`nomia:${payload}|${signature}`,signature,expires_at:new Date(expiresAt).toISOString(),created_by:user.id}).select('id,code,expires_at').single();
 if(insertError)throw new HttpError(503,'No se pudo generar el QR');await audit(admin,user.id,'qr.generate',location.organization_id,qr.id);
 return response(req,{success:true,qr_code:qr.code,qr_id:qr.id,expires_at:qr.expires_at,expires_in_seconds:body.duration_seconds});
}catch(e){return failure(req,e);}});
