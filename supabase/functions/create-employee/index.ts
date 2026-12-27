import { z,preflight,parseBody,authenticate,requireAdmin,orgAccess,quota,response,failure,HttpError,audit } from '../_shared/security.ts';
const schema=z.object({full_name:z.string().trim().min(2).max(120),email:z.string().trim().toLowerCase().email().max(254),password:z.string().min(8).max(72),organization_id:z.string().uuid(),phone_number:z.string().trim().max(40).nullable().optional(),role:z.enum(['admin','user']).default('user'),location_id:z.string().uuid().nullable().optional(),shift_id:z.string().uuid().nullable().optional()}).strict();
Deno.serve(async(req)=>{const early=preflight(req);if(early)return early;try{
 const {caller,admin,user}=await authenticate(req);await requireAdmin(caller,user.id);const b=await parseBody(req,schema);
 const org=await orgAccess(admin,b.organization_id,user.id,true);await quota(admin,user.id,'employee.create');
 if(b.location_id){const {data,error}=await admin.from('locations').select('id').eq('id',b.location_id).eq('organization_id',org.id).eq('is_active',true).maybeSingle();if(error||!data)throw new HttpError(400,'Sucursal inválida');}
 if(b.shift_id){const {data,error}=await admin.from('work_shifts').select('id').eq('id',b.shift_id).eq('organization_id',org.id).maybeSingle();if(error||!data)throw new HttpError(400,'Turno inválido');}
 const {data:member,error:memberLookup}=await admin.from('organization_members').select('id').eq('organization_id',org.id).eq('invited_email',b.email).maybeSingle();
 if(memberLookup)throw new HttpError(503,'No se pudo comprobar el empleado');if(member)throw new HttpError(409,'Ese correo ya pertenece a esta organización');
 const {data:created,error:createError}=await admin.auth.admin.createUser({email:b.email,password:b.password,email_confirm:true,user_metadata:{full_name:b.full_name}});
 if(createError||!created?.user)throw new HttpError(400,'No se pudo crear la cuenta. Verificá los datos o utilizá una invitación para una cuenta existente.');
 const id=created.user.id;
 try {
  const {error:pe}=await admin.from('profiles').upsert({user_id:id,full_name:b.full_name,email:b.email,phone_number:b.phone_number||null},{onConflict:'user_id'});if(pe)throw new Error('profile');
  const {error:re}=await admin.from('user_roles').update({role:b.role}).eq('user_id',id);if(re)throw new Error('role');
  const {error:me}=await admin.from('organization_members').insert({organization_id:org.id,user_id:id,invited_email:b.email,invited_by:user.id,status:'accepted',accepted_at:new Date().toISOString()});if(me)throw new Error('membership');
  if(b.location_id||b.shift_id){const {error:ae}=await admin.from('employee_assignments').insert({user_id:id,organization_id:org.id,location_id:b.location_id||null,shift_id:b.shift_id||null});if(ae)throw new Error('assignment');}
 }catch{
  const {error:ae}=await admin.from('employee_assignments').delete().eq('user_id',id).eq('organization_id',org.id);
  const {error:me}=await admin.from('organization_members').delete().eq('user_id',id).eq('organization_id',org.id);
  const {error:de}=await admin.auth.admin.deleteUser(id);
  await audit(admin,user.id,de||me||ae?'employee.rollback_failed':'employee.rollback',org.id,id);
  throw new HttpError(503,de||me||ae?'No se completó el alta; requiere revisión administrativa.':'No se completó el alta. No se creó el empleado.');
 }
 await audit(admin,user.id,'employee.create',org.id,id);return response(req,{success:true,user_id:id,email:b.email,full_name:b.full_name,organization_name:org.name});
}catch(e){return failure(req,e);}});
