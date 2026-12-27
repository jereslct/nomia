import { z,preflight,limitedBytes,authenticate,orgAccess,quota,response,failure,HttpError,requireAdmin } from '../_shared/security.ts';
import { validateFileBytes,MAX_HR_BYTES } from '../_shared/fileValidation.ts';
const schema=z.object({bucket:z.enum(['employee-documents','absence-certificates','pay-stubs']),organization_id:z.string().uuid(),user_id:z.string().uuid()}).strict();
Deno.serve(async(req)=>{const early=preflight(req);if(early)return early;try{
 const {admin,caller,user}=await authenticate(req);await quota(admin,user.id,'file.upload');
 const bytes=await limitedBytes(req,MAX_HR_BYTES+16384);
 const form=await new Response(bytes,{headers:{'Content-Type':req.headers.get('content-type')||''}}).formData();
 const b=schema.parse({bucket:form.get('bucket'),organization_id:form.get('organization_id'),user_id:form.get('user_id')});
 const adminOnly=b.bucket==='pay-stubs'||b.user_id!==user.id;if(adminOnly)await requireAdmin(caller,user.id);
 await orgAccess(admin,b.organization_id,user.id,adminOnly);await orgAccess(admin,b.organization_id,b.user_id);
 const file=form.get('file');if(!(file instanceof File))throw new HttpError(400,'Archivo inválido');
 let info;try{info=validateFileBytes(new Uint8Array(await file.arrayBuffer()),file.name,file.type,b.bucket);}catch(e){throw new HttpError(400,(e as Error).message);}
 const path=`${b.organization_id}/${b.user_id}/${crypto.randomUUID()}.${info.extension}`;
 const {error}=await admin.storage.from(b.bucket).upload(path,file,{contentType:info.contentType,upsert:false});if(error)throw new HttpError(503,'No se pudo subir el archivo');
 return response(req,{success:true,path,size:file.size});
}catch(e){if(e instanceof z.ZodError)return failure(req,new HttpError(400,'Datos inválidos'));return failure(req,e);}});
