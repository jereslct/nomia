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
   checks=await page.evaluate('''async(f)=>{const {supabase:s}=await import('/src/integrations/supabase/client.ts');const checks=[];const check=(ok,name)=>{if(!ok)throw new Error(name);checks.push(name);};
    let r=await s.from('employee_documents').select('id').eq('organization_id',f.org);check(!r.error&&r.data.length>0,'admin miembro puede ver legajos');
    r=await s.functions.invoke('generate-secure-qr',{body:{location_id:'a08e8d35-a510-44a2-9225-71d5153120b3',duration_seconds:30}});check(!r.error&&r.data.qr_code,'admin miembro puede generar QR propio');const qr=r.data.qr_code;
    r=await s.from('locations').update({is_active:false}).eq('id','a08e8d35-a510-44a2-9225-71d5153120b3');check(!r.error,'ubicación de prueba desactivada');
    try{
     r=await s.functions.invoke('generate-secure-qr',{body:{location_id:'a08e8d35-a510-44a2-9225-71d5153120b3',duration_seconds:30}});check(r.error?.context?.status===403,'no genera QR de ubicación inactiva');
     r=await s.functions.invoke('validate-qr-scan',{body:{qr_code:qr}});check(r.error?.context?.status===403,'no ficha en ubicación inactiva');
    }finally{await s.from('locations').update({is_active:true}).eq('id','a08e8d35-a510-44a2-9225-71d5153120b3');}
    const invalid=await Promise.all(Array.from({length:17},()=>s.functions.invoke('validate-qr-scan',{body:{qr_code:'nomia:invalid'}})));check(invalid.filter(x=>x.error?.context?.status===429).length>=2,'cuota compartida bloquea abuso concurrente');
    return checks;}''',f)
   for c in checks:print('PASS:',c)
   await page.goto('http://localhost:8080/admin/qr',wait_until='domcontentloaded');await expect(page.get_by_role('heading',name='Código QR Seguro',exact=True)).to_be_visible();await expect(page.get_by_text('Sin organización',exact=True)).to_have_count(0);print('PASS: pantalla QR de administrador miembro')
  except Exception:
   print('FAILED at',page.url);print(await page.locator('body').aria_snapshot());await page.screenshot(path='/tmp/browser/security-member/failure.png');raise
  await browser.close()
asyncio.run(main())
