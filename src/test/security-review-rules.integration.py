import asyncio
from pathlib import Path
from playwright.async_api import async_playwright, expect
from lovable_playwright_defaults import signed_in_context
D=Path(__file__).parent
expect.set_options(timeout=20_000)
LOC='11111111-aaaa-4bbb-8ccc-000000000002'; ABS='11111111-aaaa-4bbb-8ccc-000000000003'
async def main():
    async with async_playwright() as p:
        browser=await p.chromium.launch(headless=True)
        context=await signed_in_context(browser,viewport={'width':1280,'height':1800})
        page=await context.new_page()
        page.on('pageerror',lambda e: print('PAGEERROR:',e))
        try:
            await page.goto('http://localhost:8080/admin/ausencias',wait_until='domcontentloaded')
            btn=page.get_by_role('button',name='Exportar CSV')
            await expect(btn).to_be_enabled()
            async with page.expect_download() as dl:
                await btn.click()
            d=await dl.value
            path=D/'out.csv'; await d.save_as(str(path))
            text=path.read_text(encoding='utf-8-sig')
            line=[x for x in text.splitlines() if 'HYPERLINK' in x][0]
            print('CSV line:',line)
            assert "\"'=HYPERLINK" in line, 'formula not neutralized'
            print('PASS: fórmula neutralizada en la exportación de faltas')
            res=await page.evaluate('''async({LOC,ABS})=>{const {supabase:s}=await import('/src/integrations/supabase/client.ts');const out=[];
              let r=await s.functions.invoke('generate-secure-qr',{body:{location_id:LOC,duration_seconds:300}});if(r.error)throw new Error('qr gen '+r.error.message);
              const qr=r.data.qr_code;
              r=await s.functions.invoke('validate-qr-scan',{body:{qr_code:qr,request_id:crypto.randomUUID(),force_reentry:true}});
              let body=null;try{body=await r.error?.context?.json();}catch(e){}
              out.push(['self qr status',r.error?.context?.status,body?.code]);
              r=await s.from('absences').update({status:'approved'}).eq('id',ABS).select('id');out.push(['self approve absence',r.error?.message||('rows '+r.data.length)]);
              r=await s.from('absences').update({reviewed_at:'2020-01-01T00:00:00Z'}).eq('id',ABS).select('reviewed_at');out.push(['backdate',r.error?.message||JSON.stringify(r.data)]);
              r=await s.from('attendance_records').select('id').eq('location_id',LOC);out.push(['attendance rows',r.data?.length]);
              return out;}''',{'LOC':LOC,'ABS':ABS})
            for x in res: print(x)
            assert res[0][1]==403 and res[0][2]=='SELF_GENERATED_QR'
            assert 'propia falta' in res[1][1]
            assert '"reviewed_at":null' in res[2][1]
            assert res[3][1]==0
            print('PASS: QR propio rechazado, autoaprobación rechazada, fecha de revisión protegida')
        except Exception:
            print('FAILED at',page.url); print(await page.locator('body').aria_snapshot()); await page.screenshot(path=str(D/'failure.png')); raise
        await browser.close()
asyncio.run(main())
