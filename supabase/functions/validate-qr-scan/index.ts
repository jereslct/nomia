import { z,preflight,parseBody,authenticate,quota,response,failure,HttpError,signingKey } from '../_shared/security.ts';
const schema=z.object({qr_code:z.string().min(1).max(300),force_reentry:z.boolean().default(false),request_id:z.string().uuid().optional()}).strict();
Deno.serve(async(req)=>{const early=preflight(req);if(early)return early;try{
 const {admin,user}=await authenticate(req);const body=await parseBody(req,schema);await quota(admin,user.id,'qr.scan');
 if(!body.qr_code.startsWith('nomia:'))throw new HttpError(400,'Código QR inválido','INVALID_FORMAT');
 const parts=body.qr_code.slice(6).split('|');if(parts.length!==4||!z.string().uuid().safeParse(parts[0]).success||!z.string().uuid().safeParse(parts[1]).success||!/^\d{13}$/.test(parts[2])||!/^[A-Za-z0-9_-]{43}$/.test(parts[3]))throw new HttpError(400,'Estructura QR inválida','INVALID_STRUCTURE');
 const expiry=Number(parts[2]);if(Date.now()>expiry)throw new HttpError(400,'Código QR expirado','QR_EXPIRED');
 const sig=Uint8Array.from(atob(parts[3].replace(/-/g,'+').replace(/_/g,'/')+'='),c=>c.charCodeAt(0));
 if(!await crypto.subtle.verify('HMAC',await signingKey(),sig,new TextEncoder().encode(parts.slice(0,3).join('|'))))throw new HttpError(400,'Código QR no auténtico','INVALID_SIGNATURE');
 const {data:qr,error}=await admin.from('qr_codes').select('id,location_id').eq('code',body.qr_code).gt('expires_at',new Date().toISOString()).maybeSingle();
 if(error||!qr||qr.location_id!==parts[1])throw new HttpError(400,'Código QR no válido','QR_NOT_FOUND');
 const {data,error:recordError}=await admin.rpc('record_verified_attendance',{_user:user.id,_qr:qr.id,_request:body.request_id||crypto.randomUUID(),_force:body.force_reentry});
 if(recordError)throw new HttpError(403,'No se pudo registrar en esta ubicación','USER_NOT_IN_ORG');return response(req,data);
}catch(e){return failure(req,e);}});
