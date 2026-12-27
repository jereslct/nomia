import { validateFileBytes,MAX_HR_BYTES } from '../../supabase/functions/_shared/fileValidation';
const pdf=new TextEncoder().encode('%PDF-1.7\n1 0 obj\n<<>>\nendobj\n%%EOF');
describe('Archivos de RRHH',()=>{
 it('acepta un PDF con encabezado y final PDF',()=>expect(validateFileBytes(pdf,'recibo.pdf','application/pdf','pay-stubs').extension).toBe('pdf'));
 it('rechaza HTML disfrazado de PDF',()=>expect(()=>validateFileBytes(new TextEncoder().encode('<script>alert(1)</script>'),'archivo.pdf','application/pdf','employee-documents')).toThrow());
 it('rechaza extensión distinta del contenido',()=>expect(()=>validateFileBytes(pdf,'archivo.jpg','image/jpeg','employee-documents')).toThrow());
 it('rechaza archivos mayores a 10 MB',()=>expect(()=>validateFileBytes(new Uint8Array(MAX_HR_BYTES+1),'archivo.pdf','application/pdf','pay-stubs')).toThrow());
 it('rechaza archivos vacíos',()=>expect(()=>validateFileBytes(new Uint8Array(),'archivo.pdf','application/pdf','pay-stubs')).toThrow());
 it('rechaza MIME distinto del contenido',()=>expect(()=>validateFileBytes(pdf,'archivo.pdf','text/html','pay-stubs')).toThrow());
});
