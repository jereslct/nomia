import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors';
import { createClient } from 'npm:@supabase/supabase-js@2';
import { z } from 'npm:zod@4.6.6';
export { z };
export const APP_ORIGIN = 'https://nomia.letschange.space';
export const ALLOWED_ORIGINS = new Set([APP_ORIGIN, 'https://beam-in-out.lovable.app', 'https://id-preview--1539dcd7-61f9-4b18-aa24-9138241e66ed.lovable.app', 'http://localhost:8080', 'http://localhost:8081']);
export class HttpError extends Error { constructor(public status: number, message: string, public code = 'VALIDATION_FAILED') { super(message); } }
export function response(req: Request, body: unknown, status=200) {
 const origin=req.headers.get('origin');
 return new Response(JSON.stringify(body), {status,headers:{...corsHeaders,'Access-Control-Allow-Origin':origin && ALLOWED_ORIGINS.has(origin)?origin:APP_ORIGIN,'Access-Control-Allow-Methods':'POST, OPTIONS','Vary':'Origin','Content-Type':'application/json','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
}
export function preflight(req: Request) {
 const origin=req.headers.get('origin');
 if(origin && !ALLOWED_ORIGINS.has(origin)) return response(req,{error:'Origen no permitido'},403);
 if(req.method==='OPTIONS') return response(req,{},200);
 if(req.method!=='POST') return response(req,{error:'Método no permitido'},405);
 return null;
}
export async function limitedBytes(req: Request, limit=16384) {
 if(Number(req.headers.get('content-length'))>limit) throw new HttpError(413,'Solicitud demasiado grande');
 const reader=req.body?.getReader(); if(!reader) throw new HttpError(400,'Datos inválidos');
 const chunks:Uint8Array[]=[];let size=0;
 try { while(true) {const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>limit){await reader.cancel();throw new HttpError(413,'Solicitud demasiado grande');}chunks.push(value);} } finally {reader.releaseLock();}
 const bytes=new Uint8Array(size);let offset=0;for(const c of chunks){bytes.set(c,offset);offset+=c.length;}return bytes;
}
export async function parseBody<T>(req: Request, schema: z.ZodType<T>):Promise<T> {
 if(!req.headers.get('content-type')?.includes('application/json'))throw new HttpError(415,'Usá datos JSON');
 let raw;try{raw=JSON.parse(new TextDecoder().decode(await limitedBytes(req)));}catch(e){if(e instanceof HttpError)throw e;throw new HttpError(400,'Datos inválidos');}
 const result=schema.safeParse(raw);if(!result.success)throw new HttpError(400,'Datos inválidos');return result.data;
}
export async function authenticate(req:Request) {
 const header=req.headers.get('authorization');if(!header?.startsWith('Bearer '))throw new HttpError(401,'No autorizado','AUTH_REQUIRED');
 const url=Deno.env.get('SUPABASE_URL');const anon=Deno.env.get('SUPABASE_ANON_KEY');const service=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
 if(!url||!anon||!service)throw new HttpError(503,'Servicio no disponible');
 const caller=createClient(url,anon,{global:{headers:{Authorization:header}},auth:{persistSession:false}});
 const {data,error}=await caller.auth.getUser();if(error||!data.user)throw new HttpError(401,'No autorizado','AUTH_REQUIRED');
 const admin=createClient(url,service,{auth:{persistSession:false}});return {caller,admin,user:data.user};
}
export async function requireAdmin(caller:any,userId:string) {
 const {data,error}=await caller.from('user_roles').select('role').eq('user_id',userId).eq('role','admin').limit(1);
 if(error||!data?.length)throw new HttpError(403,'Se requiere acceso de administrador');
}
export async function orgAccess(admin:any,orgId:string,userId:string,adminOnly=false) {
 const {data:org,error}=await admin.from('organizations').select('id,name,owner_id').eq('id',orgId).maybeSingle();
 if(error||!org)throw new HttpError(403,'Organización no autorizada');
 if(org.owner_id===userId)return org;
 const {data:member,error:me}=await admin.from('organization_members').select('id').eq('organization_id',orgId).eq('user_id',userId).eq('status','accepted').limit(1);
 if(me||!member?.length)throw new HttpError(403,'No pertenecés a esta organización','USER_NOT_IN_ORG');
 if(adminOnly){const {data:role,error:re}=await admin.from('user_roles').select('role').eq('user_id',userId).eq('role','admin').limit(1);if(re||!role?.length)throw new HttpError(403,'Organización no autorizada');}
 return org;
}
export async function quota(admin:any,userId:string,action:string) {
 const {data,error}=await admin.rpc('consume_security_quota',{_actor:userId,_action:action});
 if(error)throw new HttpError(503,'No se pudo validar el límite');if(!data)throw new HttpError(429,'Demasiadas solicitudes. Esperá un momento.','RATE_LIMITED');
}
export async function audit(admin:any,actor:string,event:string,organizationId:string|null=null,resourceId:string|null=null) {
 const {error}=await admin.from('security_audit_events').insert({actor_id:actor,event,organization_id:organizationId,resource_id:resourceId});if(error)console.error('audit-write-failed');
}
export function failure(req:Request,error:unknown) {
 const id=crypto.randomUUID();const known=error instanceof HttpError;console.error(JSON.stringify({event:'request.failed',correlation_id:id,status:known?error.status:500}));
 return response(req,{error:known?error.message:'Error interno del servidor',code:known?error.code:'INTERNAL_ERROR',correlation_id:id},known?error.status:500);
}
export function escapeHtml(s:string){return s.replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#039;'}[c]!));}
export async function signingKey() {const secret=Deno.env.get('QR_SIGNING_SECRET');if(!secret||secret.length<32)throw new HttpError(503,'Firma QR no disponible');return crypto.subtle.importKey('raw',new TextEncoder().encode(secret),{name:'HMAC',hash:'SHA-256'},false,['sign','verify']);}
