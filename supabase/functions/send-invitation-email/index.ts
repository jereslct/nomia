import { Resend } from 'npm:resend@2.0.0';
import { z,preflight,parseBody,authenticate,requireAdmin,orgAccess,quota,response,failure,HttpError,escapeHtml,APP_ORIGIN,audit } from '../_shared/security.ts';
const schema=z.object({invitation_id:z.string().uuid()}).strict();
Deno.serve(async(req)=>{const early=preflight(req);if(early)return early;try{
 const {caller,admin,user}=await authenticate(req);await requireAdmin(caller,user.id);const b=await parseBody(req,schema);
 const {data:invitation,error}=await admin.from('organization_members').select('id,organization_id,invited_email,status').eq('id',b.invitation_id).maybeSingle();
 if(error||!invitation||invitation.status!=='pending')throw new HttpError(403,'Invitación no autorizada');
 const org=await orgAccess(admin,invitation.organization_id,user.id,true);await quota(admin,user.id,'invitation.send');
 const {data:profile}=await caller.from('profiles').select('full_name').eq('user_id',user.id).maybeSingle();
 const to_email=z.string().email().max(254).parse(invitation.invited_email);
 const safeOrgName=escapeHtml(org.name);const safeInviterName=escapeHtml(profile?.full_name||'Un administrador');const safeToEmail=escapeHtml(to_email);const safeAppUrl=APP_ORIGIN;
 const key=Deno.env.get('RESEND_API_KEY');if(!key)throw new HttpError(503,'Servicio de correo no disponible');
 const emailResponse=await new Resend(key).emails.send({from:'Nomia <onboarding@resend.dev>',to:[to_email],subject:`Te han invitado a unirte a ${org.name.slice(0,100)}`,
      html: `
        <!DOCTYPE html>
        <html>
        <head>
          <meta charset="utf-8">
          <meta name="viewport" content="width=device-width, initial-scale=1.0">
          <title>Invitación a ${safeOrgName}</title>
        </head>
        <body style="margin: 0; padding: 0; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif; background-color: #f4f4f5;">
          <table width="100%" cellpadding="0" cellspacing="0" style="background-color: #f4f4f5; padding: 40px 20px;">
            <tr>
              <td align="center">
                <table width="100%" cellpadding="0" cellspacing="0" style="max-width: 500px; background-color: #ffffff; border-radius: 12px; box-shadow: 0 4px 6px rgba(0, 0, 0, 0.1);">
                  <!-- Header -->
                  <tr>
                    <td style="padding: 32px 32px 24px; text-align: center; border-bottom: 1px solid #e4e4e7;">
                      <h1 style="margin: 0; font-size: 24px; font-weight: 700; color: #18181b;">
                        🎉 ¡Estás invitado!
                      </h1>
                    </td>
                  </tr>
                  
                  <!-- Body -->
                  <tr>
                    <td style="padding: 32px;">
                      <p style="margin: 0 0 16px; font-size: 16px; line-height: 24px; color: #3f3f46;">
                        Hola,
                      </p>
                      <p style="margin: 0 0 24px; font-size: 16px; line-height: 24px; color: #3f3f46;">
                        <strong>${safeInviterName}</strong> te ha invitado a unirte a la organización <strong>"${safeOrgName}"</strong> en Nomia.
                      </p>
                      
                      <p style="margin: 0 0 24px; font-size: 16px; line-height: 24px; color: #3f3f46;">
                        Nomia es una plataforma de control de asistencia donde podrás registrar tu entrada y salida de forma fácil y rápida.
                      </p>
                      
                      <!-- CTA Button -->
                      <table width="100%" cellpadding="0" cellspacing="0">
                        <tr>
                          <td align="center" style="padding: 8px 0 24px;">
                            <a href="${safeAppUrl}/acceso?mode=signup" 
                               style="display: inline-block; padding: 14px 32px; background-color: #3b82f6; color: #ffffff; text-decoration: none; font-weight: 600; font-size: 16px; border-radius: 8px;">
                              Crear mi cuenta
                            </a>
                          </td>
                        </tr>
                      </table>
                      
                      <p style="margin: 0; font-size: 14px; line-height: 20px; color: #71717a;">
                        Regístrate usando este correo electrónico (<strong>${safeToEmail}</strong>) para unirte automáticamente a la organización.
                      </p>
                    </td>
                  </tr>
                  
                  <!-- Footer -->
                  <tr>
                    <td style="padding: 24px 32px; background-color: #fafafa; border-top: 1px solid #e4e4e7; border-radius: 0 0 12px 12px;">
                      <p style="margin: 0; font-size: 12px; line-height: 18px; color: #a1a1aa; text-align: center;">
                        Si no esperabas esta invitación, puedes ignorar este correo.
                      </p>
                    </td>
                  </tr>
                </table>
              </td>
            </tr>
          </table>
        </body>
        </html>
      `,
 });
 if(emailResponse.error)throw new HttpError(503,'No se pudo enviar la invitación. La invitación sigue guardada.');
 await audit(admin,user.id,'invitation.send',org.id,invitation.id);return response(req,{success:true});
}catch(e){return failure(req,e);}});
