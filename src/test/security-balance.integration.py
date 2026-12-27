import asyncio
from playwright.async_api import async_playwright,expect
from lovable_playwright_defaults import signed_in_context
A='a73e4630-087f-47a1-9bc2-135ab68382b9'
async def main():
 async with async_playwright() as p:
  b=await p.chromium.launch(headless=True);c=await signed_in_context(b,viewport={'width':1280,'height':1800});page=await c.new_page()
  try:
   await page.goto('http://localhost:8080/admin/empleados',wait_until='domcontentloaded');await expect(page.get_by_role('heading',name='Empleados',exact=True)).to_be_visible();await expect(page.get_by_text('Security check A',exact=True)).to_be_visible();await expect(page.get_by_text('Security check B',exact=True)).to_have_count(0);print('PASS: administrador miembro ve solo su organización')
   await expect(page.get_by_role('button',name='Eliminar organización',exact=True)).to_be_disabled();print('PASS: no puede borrar organización ajena')
   await page.get_by_role('button',name='Dar de alta empleado',exact=True).click();await expect(page.get_by_label('Nombre completo *',exact=True)).to_be_visible();await expect(page.get_by_label('Contraseña temporal *',exact=True)).to_have_attribute('type','password');await page.keyboard.press('Escape');print('PASS: formulario de alta con contraseña protegida')
   checks=await page.evaluate('''async(A)=>{const {supabase:s}=await import('/src/integrations/supabase/client.ts');const {data:{user}}=await s.auth.getUser();const checks=[];const check=(ok,n)=>{if(!ok)throw new Error(n);checks.push(n);};
    let r=await s.from('vacation_balances').upsert({organization_id:A,user_id:user.id,year:2026,total_days:10,used_days:0},{onConflict:'user_id,organization_id,year'}).select('id').single();check(!r.error,'saldo propio creado por admin miembro');const id=r.data.id;
    r=await s.from('vacation_balances').update({total_days:12}).eq('id',id);check(!r.error,'ajuste propio autorizado conservado');
    r=await s.from('security_audit_events').select('details,actor_id').eq('resource_id',id).eq('event','vacation_balance.update').order('created_at',{ascending:false}).limit(1).single();check(!r.error&&r.data.actor_id===user.id&&r.data.details.total_days===12&&r.data.details.previous_total_days===10,'registro privado con actor y días anteriores y nuevos');
    for(const bucket of ['employee-documents','absence-certificates','pay-stubs']){const body=new FormData();body.set('bucket',bucket);body.set('organization_id',A);body.set('user_id',user.id);body.set('file',new File(['%PDF-1.7\\n1 0 obj\\n<<>>\\nendobj\\n%%EOF'],'final.pdf',{type:'application/pdf'}));const up=await s.functions.invoke('upload-hr-file',{body});check(!up.error&&up.data.path,'PDF válido en '+bucket);const del=await s.storage.from(bucket).remove([up.data.path]);check(!del.error&&del.data.length===1,'archivo sintético eliminado de '+bucket);}
    const member=await s.from('organization_members').insert({organization_id:A,invited_by:user.id,invited_email:'security-check@example.invalid',status:'pending'}).select('id').single();check(!member.error,'admin miembro puede guardar invitación autorizada');
    r=await s.from('organization_members').delete().eq('id',member.data.id).select('id');check(!r.error&&r.data.length===1,'invitación sintética eliminada sin enviar correo');return checks;}''',A)
   for check in checks:print('PASS:',check)
   for route,title in [('/admin/reportes','Reportes'),('/admin/ausencias','Reporte de Faltas'),('/admin/ubicaciones','Gestión de Ubicaciones')]:
    await page.goto('http://localhost:8080'+route,wait_until='domcontentloaded');await expect(page.get_by_role('heading',name=title,exact=True)).to_be_visible();print('PASS: administrador miembro abre',route)
   await page.screenshot(path='/tmp/browser/security-last/success.png')
  except Exception:
   print('FAILED at',page.url);print(await page.locator('body').aria_snapshot());await page.screenshot(path='/tmp/browser/security-last/failure.png');raise
  await b.close()
asyncio.run(main())
