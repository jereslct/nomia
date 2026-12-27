import asyncio,json
from pathlib import Path
from playwright.async_api import async_playwright,expect
from lovable_playwright_defaults import signed_in_context
import os
A=os.environ['SECURITY_ORG_A']; B=os.environ['SECURITY_ORG_B']
LA=os.environ['SECURITY_LOCATION_A']; LB=os.environ['SECURITY_LOCATION_B']
async def main():
 async with async_playwright() as p:
  browser=await p.chromium.launch(headless=True);context=await signed_in_context(browser,viewport={'width':1280,'height':1800});page=await context.new_page()
  page.on('pageerror',lambda e: print('PAGEERROR:',e))
  try:
   await page.goto('http://localhost:8080/admin/empleados',wait_until='domcontentloaded');await expect(page.get_by_role('heading',name='Empleados',exact=True)).to_be_visible()
   await expect(page.get_by_role('button',name='Dar de alta empleado',exact=True)).to_be_visible();await page.get_by_role('button',name='Dar de alta empleado',exact=True).click();await expect(page.get_by_role('dialog')).to_be_visible();await expect(page.get_by_label('Nombre completo *',exact=True)).to_be_visible();await page.get_by_role('button',name='Cerrar',exact=True).click() if await page.get_by_role('button',name='Cerrar',exact=True).count() else await page.keyboard.press('Escape')
   print('PASS: panel y formulario de alta administrativo')
   results=await page.evaluate('''async ({A,B,LA,LB})=>{
    const {supabase:s}=await import('/src/integrations/supabase/client.ts');const {data:{user}}=await s.auth.getUser();
    const checks=[];const check=(ok,name)=>{if(!ok)throw new Error(name);checks.push(name);};
    let r=await s.from('locations').select('id').eq('id',LB);check(!r.error&&r.data.length===0,'admin no puede leer ubicación ajena');
    r=await s.from('locations').update({name:'Denied attempt'}).eq('id',LB).select('id');check(!r.error&&r.data.length===0,'admin no puede cambiar ubicación ajena');
    r=await s.from('user_roles').update({role:'user'}).eq('user_id',user.id);check(!!r.error,'roles no editables desde cliente');
    r=await s.functions.invoke('generate-secure-qr',{body:{location_id:LB,duration_seconds:30}});check(r.error?.context?.status===403,'QR de otra organización rechazado');
    r=await s.functions.invoke('generate-secure-qr',{body:{location_id:LA,duration_seconds:300}});check(!r.error&&r.data?.qr_code?.startsWith('nomia:'),'QR autorizado generado');const qr=r.data.qr_code;
    const req=crypto.randomUUID();r=await s.functions.invoke('validate-qr-scan',{body:{qr_code:qr,request_id:req,force_reentry:true}});check(!r.error&&r.data?.success,'fichaje firmado autorizado: '+(r.data?.code||r.error?.message||''));const ts=r.data.recorded_at;
    const both=await Promise.all([1,2].map(()=>s.functions.invoke('validate-qr-scan',{body:{qr_code:qr,request_id:req,force_reentry:true}})));check(both.every(x=>!x.error&&x.data.success&&x.data.recorded_at===ts),'reintentos concurrentes sin duplicar fichajes');
    r=await s.from('attendance_records').select('id',{count:'exact'}).eq('user_id',user.id).eq('request_id',req);check(r.count===1,'un solo registro por solicitud');
    r=await s.functions.invoke('validate-qr-scan',{body:{qr_code:{bad:'input'}}});check(r.error?.context?.status===400,'tipo inválido rechazado');
    r=await s.functions.invoke('validate-qr-scan',{body:{qr_code:qr.slice(0,-1)+(qr.endsWith('A')?'B':'A')}});check(r.error?.context?.status===400,'firma alterada rechazada');
    r=await s.from('vacation_balances').upsert({organization_id:A,user_id:user.id,year:2026,total_days:10,used_days:0},{onConflict:'user_id,organization_id,year'}).select('id').single();check(!r.error,'saldo sintético creado');const balance=r.data.id;
    r=await s.from('vacation_requests').insert({organization_id:A,user_id:user.id,start_date:'2026-12-28',end_date:'2026-12-29',days_count:2}).select('id').single();check(!r.error,'vacaciones de prueba creadas: '+(r.error?.message||''));const vacation=r.data.id;
    r=await s.from('vacation_requests').update({status:'approved',reviewed_by:user.id,reviewed_at:new Date().toISOString()}).eq('id',vacation);check(!r.error,'aprobación autorizada');
    r=await s.from('vacation_requests').update({status:'approved'}).eq('id',vacation);check(!r.error,'repetición de aprobación válida');
    r=await s.from('vacation_balances').select('used_days').eq('id',balance).single();check(!r.error&&r.data.used_days===2,'descuento atómico una sola vez');
    r=await s.from('absences').insert({organization_id:A,user_id:user.id,date:'2026-12-27',type:'unjustified',reported_by:user.id}).select('id').single();check(!r.error,'falta sintética creada');const absence=r.data.id;
    const upload=async(bucket)=>{const form=new FormData();form.set('bucket',bucket);form.set('organization_id',A);form.set('user_id',user.id);form.set('file',new File(['%PDF-1.7\\n1 0 obj\\n<<>>\\nendobj\\n%%EOF'],'check.pdf',{type:'application/pdf'}));return s.functions.invoke('upload-hr-file',{body:form});};
    r=await upload('pay-stubs');check(!r.error&&r.data?.path,'PDF validado y subido');const payPath=r.data.path;
    r=await s.from('pay_stubs').insert({organization_id:A,user_id:user.id,period_month:12,period_year:2026,file_name:'check.pdf',file_url:payPath,file_size:45,uploaded_by:user.id}).select('id').single();check(!r.error,'recibo vinculado al archivo validado: '+(r.error?.message||''));const pay=r.data.id;
    const form=new FormData();form.set('bucket','employee-documents');form.set('organization_id',A);form.set('user_id',user.id);form.set('file',new File(['<script>bad</script>'],'fake.pdf',{type:'application/pdf'}));r=await s.functions.invoke('upload-hr-file',{body:form});check(r.error?.context?.status===400,'PDF falso rechazado en servidor');
    r=await s.functions.invoke('send-invitation-email',{body:{to_email:'nobody@example.invalid',organization_name:'fake',inviter_name:'fake',app_url:'https://example.invalid'}});check(r.error?.context?.status===400,'invitar con enlace y destinatario arbitrarios rechazado');
    r=await s.functions.invoke('create-employee',{body:{full_name:'Test',email:'nobody@example.invalid',password:'Test1234!',organization_id:A,location_id:LB}});check(r.error?.context?.status===400,'alta con sucursal ajena rechazada antes de crear cuenta');
    return {checks,fixtures:{user:user.id,org:A,absence,pay,payPath,vacation,balance}};
   }''',{'A':A,'B':B,'LA':LA,'LB':LB})
   for c in results['checks']:print('PASS:',c)
   Path('/tmp/browser/security-admin/fixtures.json').write_text(json.dumps(results['fixtures']))
   for route,title in [('/admin/qr','Código QR Seguro'),('/admin/reportes','Reportes'),('/admin/ausencias','Reporte de Faltas'),('/admin/legajos','Legajos'),('/admin/vacaciones','Vacaciones')]:
    await page.goto('http://localhost:8080'+route,wait_until='domcontentloaded');await expect(page.get_by_role('heading',name=title,exact=True)).to_be_visible();print('PASS: pantalla',route)
   await page.screenshot(path='/tmp/browser/security-admin/success.png')
  except Exception:
   print('FAILED at',page.url);print(await page.locator('body').aria_snapshot());await page.screenshot(path='/tmp/browser/security-admin/failure.png');raise
  await browser.close()
asyncio.run(main())
