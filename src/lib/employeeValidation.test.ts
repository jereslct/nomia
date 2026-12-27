import { employeeSchema } from './employeeValidation';
const valid={full_name:'Ana Pérez',email:'ana@example.invalid',password:'Temporal123!',organization_id:'b1c07a3b-7182-4f36-a860-a2eecad8f395',phone_number:null,role:'user',location_id:null,shift_id:null};
describe('Alta manual validada',()=>{
 it('acepta los datos necesarios para el alta',()=>expect(employeeSchema.safeParse(valid).success).toBe(true));
 it('rechaza contraseñas temporales demasiado cortas',()=>expect(employeeSchema.safeParse({...valid,password:'short'}).success).toBe(false));
 it('rechaza identificadores de organización malformados',()=>expect(employeeSchema.safeParse({...valid,organization_id:'other'}).success).toBe(false));
 it('rechaza nombres excesivos',()=>expect(employeeSchema.safeParse({...valid,full_name:'a'.repeat(121)}).success).toBe(false));
 it('rechaza teléfonos excesivos',()=>expect(employeeSchema.safeParse({...valid,phone_number:'1'.repeat(41)}).success).toBe(false));
 it('rechaza roles no permitidos',()=>expect(employeeSchema.safeParse({...valid,role:'superadmin'}).success).toBe(false));
 it('rechaza campos adicionales sensibles',()=>expect(employeeSchema.safeParse({...valid,email_confirm:true}).success).toBe(false));
});
