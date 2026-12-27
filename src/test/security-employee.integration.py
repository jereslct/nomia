import asyncio,json
from pathlib import Path
from playwright.async_api import async_playwright,expect
from lovable_playwright_defaults import signed_in_context
async def main():
 f=json.loads(Path('/tmp/browser/security-admin/fixtures.json').read_text())
 async with async_playwright() as p:
  browser=await p.chromium.launch(headless=True);context=await signed_in_context(browser,viewport={'width':1280,'height':1800});page=await context.new_page();page.on('pageerror',lambda e:print('PAGEERROR:',e))
  try:
   await page.goto('http://localhost:8080/perfil/documentos',wait_until='domcontentloaded');await expect(page.get_by_role('heading',name='Mi Legajo',exact=True)).to_be_visible();print('PASS: pantalla de documentos del empleado')
   checks=await page.evaluate('''async (f)=>{const {supabase:s}=await import('/src/integrations/supabase/client.ts');const checks=[];const check=(ok,name)=>{if(!ok)throw new Error(name);checks.push(name);};
    let r=await s.from('attendance_records').insert({user_id:f.user,location_id:'a08e8d35-a510-44a2-9225-71d5153120b3',record_type:'entrada',recorded_at:'2020-01-01T00:00:00Z'});check(!!r.error,'fichaje directo sin QR rechazado');
    r=await s.from('absences').update({status:'approved',reviewed_by:f.user}).eq('id',f.absence).select('status');check(!!r.error,'empleado no puede aprobar su propia falta');
    r=await s.from('absences').update({justification:'Justificación de prueba',status:'pending'}).eq('id',f.absence).select('justification').single();check(!r.error&&r.data.justification==='Justificación de prueba','justificación legítima permitida');
    r=await s.from('pay_stubs').update({file_url:'otra/ruta.pdf'}).eq('id',f.pay);check(!!r.error,'recibo no puede ser manipulado');
    r=await s.from('pay_stubs').update({downloaded_at:'2099-01-01T00:00:00Z'}).eq('id',f.pay).select('downloaded_at').single();check(!r.error&&new Date(r.data.downloaded_at).getFullYear()!==2099,'descarga usa la hora del servidor');
    r=await s.storage.from('pay-stubs').createSignedUrl(f.payPath,60);check(!r.error&&r.data.signedUrl,'empleado puede descargar su recibo privado');
    r=await s.storage.from('pay-stubs').remove([f.payPath]);check(r.error||r.data.length===0,'empleado no puede borrar su recibo');
    r=await s.storage.from('employee-documents').upload(f.org+'/'+f.user+'/unvalidated.html',new Blob(['<script>bad</script>'],{type:'text/html'}));check(!!r.error,'subida directa sin validar rechazada');
    r=await s.from('vacation_requests').insert({organization_id:f.org,user_id:f.user,start_date:'2026-12-30',end_date:'2026-12-31',days_count:2,status:'approved'});check(!!r.error,'vacaciones autoaprobadas rechazadas');
    r=await s.from('vacation_requests').insert({organization_id:f.org,user_id:f.user,start_date:'2026-12-30',end_date:'2026-12-31',days_count:2}).select('id').single();check(!r.error,'solicitud pendiente legítima permitida');const id=r.data.id;
    r=await s.from('vacation_requests').update({status:'approved'}).eq('id',id);check(!!r.error,'empleado no puede aprobar una solicitud pendiente');
    r=await s.from('vacation_requests').update({status:'cancelled'}).eq('id',id).select('status').single();check(!r.error&&r.data.status==='cancelled','cancelación legítima permitida');
    r=await s.from('vacation_balances').update({total_days:999}).eq('id',f.balance).select('id');check(!r.error&&r.data.length===0,'empleado no puede elevar su saldo');
    const body=new FormData();body.set('bucket','employee-documents');body.set('organization_id',f.org);body.set('user_id',f.user);body.set('file',new File(['%PDF-1.7\\n1 0 obj\\n<<>>\\nendobj\\n%%EOF'],'employee.pdf',{type:'application/pdf'}));
    r=await s.functions.invoke('upload-hr-file',{body});check(!r.error&&r.data.path,'empleado puede subir PDF validado');const path=r.data.path;
    r=await s.from('employee_documents').insert({organization_id:f.org,user_id:f.user,file_name:'employee.pdf',file_url:path,file_size:45,category:'other',uploaded_by:f.user,status:'approved'});check(!!r.error,'legajo autoaprobado rechazado');
    r=await s.from('employee_documents').insert({organization_id:f.org,user_id:f.user,file_name:'employee.pdf',file_url:path,file_size:45,category:'other',uploaded_by:f.user}).select('id').single();check(!r.error,'legajo pendiente legítimo permitido');const doc=r.data.id;
    r=await s.from('employee_documents').update({status:'approved'}).eq('id',doc).select('id');check(!r.error&&r.data.length===0,'empleado no puede aprobar legajo');
    r=await s.functions.invoke('create-employee',{body:{full_name:'Test',email:'nobody@example.invalid',password:'Test1234!',organization_id:f.org,role:'admin'}});check(r.error?.context?.status===403,'empleado no puede crear administradores');
    r=await s.functions.invoke('generate-secure-qr',{body:{location_id:'a08e8d35-a510-44a2-9225-71d5153120b3',duration_seconds:30}});check(r.error?.context?.status===403,'empleado no puede generar QR');
    return checks;}''',f)
   for c in checks:print('PASS:',c)
   await page.goto('http://localhost:8080/admin/empleados',wait_until='domcontentloaded');await expect(page).to_have_url('http://localhost:8080/panel');print('PASS: ruta administrativa rechazada')
   await page.screenshot(path='/tmp/browser/security-employee/success.png')
   r=await context.request.post('https://xlcxdmbuhbcfdwzesuos.supabase.co/functions/v1/generate-secure-qr',headers={'Origin':'https://example.invalid'},data={});assert r.status==403;print('PASS: origen externo rechazado')
   r=await context.request.post('https://xlcxdmbuhbcfdwzesuos.supabase.co/functions/v1/create-employee',data={});assert r.status==401;print('PASS: petición sin sesión rechazada')
  except Exception:
   print('FAILED at',page.url);print(await page.locator('body').aria_snapshot());await page.screenshot(path='/tmp/browser/security-employee/failure.png');raise
  await browser.close()
asyncio.run(main())
