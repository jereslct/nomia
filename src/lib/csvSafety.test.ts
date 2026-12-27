import { escapeCsvField } from './csvSafety';
describe('Exportaciones de datos de empleados',()=>{
 it.each(['=HYPERLINK("https://example.invalid")','+1','-1','@SUM(A1)','  =1','\t=1','\r=1','\n=1'])('neutraliza fórmulas en texto: %j',text=>{expect(escapeCsvField(text)).toContain("'");});
 it('mantiene números negativos legítimos',()=>{expect(escapeCsvField(-12)).toBe('-12');});
 it('escapa separadores y comillas',()=>{expect(escapeCsvField('Apellido, "Nombre"')).toBe('"Apellido, ""Nombre"""');});
 it('mantiene nombres normales',()=>{expect(escapeCsvField('Diego Ramírez')).toBe('Diego Ramírez');});
});
