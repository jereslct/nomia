import asyncio,json
from pathlib import Path
from playwright.async_api import async_playwright,expect
from lovable_playwright_defaults import signed_in_context
async def main():
 f=json.loads(Path('/tmp/browser/security-admin/fixtures.json').read_text())
 async with async_playwright() as p:
  browser=await p.chromium.launch(headless=True);context=await signed_in_context(browser,viewport={'width':1280,'height':1800});page=await context.new_page()
  try:
   await page.goto('http://localhost:8080/admin/legajos',wait_until='domcontentloaded');await expect(page.get_by_role('heading',name='Legajos',exact=True)).to_be_visible()
   checks=await page.evaluate('''async(f)=>{const {supabase:s}=await import('/src/integrations/supabase/client.ts');const checks=[];const c=(ok,n)=>{if(!ok)throw new Error(n);checks.push(n)};
    let r=await s.from('locations').select('id').eq('id','d793e78a-78c3-4c0d-944d-4d5d1b5d0b2e');c(!r.error&&r.data.length===0,'aislamiento tras unificar políticas');
    r=await s.from('employee_documents').select('id').eq('organization_id',f.org);c(!r.error&&r.data.length>0,'lectura legítima de administrador miembro');
    r=await s.from('attendance_records').insert({user_id:f.user,location_id:'a08e8d35-a510-44a2-9225-71d5153120b3',record_type:'entrada',recorded_at:'2026-12-01T09:00:00Z'}).select('id').single();c(!r.error,'fichaje manual administrativo conservado');
    r=await s.from('attendance_records').insert({user_id:f.user,location_id:'d793e78a-78c3-4c0d-944d-4d5d1b5d0b2e',record_type:'entrada'});c(!!r.error,'fichaje manual en organización ajena rechazado');
    r=await s.from('profiles').update({email:'forged@example.invalid'}).eq('user_id',f.user);c(!!r.error,'identidad del perfil protegida');
    r=await s.rpc('record_verified_attendance',{_user:f.user,_qr:crypto.randomUUID(),_request:crypto.randomUUID(),_force:false});c(!!r.error,'operación verificada exclusiva del servidor');
    r=await s.rpc('consume_security_quota',{_actor:f.user,_action:'employee.create'});c(!!r.error,'cuota no manipulable por cliente');return checks;}''',f)
   for c in checks:print('PASS:',c)
  except Exception:
   print('FAILED at',page.url);print(await page.locator('body').aria_snapshot());raise
  await browser.close()
asyncio.run(main())
