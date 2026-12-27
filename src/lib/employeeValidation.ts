import { z } from 'zod';
export const employeeSchema=z.object({
 full_name:z.string().trim().min(2,'Ingresá el nombre completo.').max(120,'El nombre admite hasta 120 caracteres.'),
 email:z.string().trim().toLowerCase().email('Ingresá un correo válido.').max(254),
 password:z.string().min(8,'La contraseña debe tener al menos 8 caracteres.').max(72,'La contraseña admite hasta 72 caracteres.'),
 organization_id:z.string().uuid('Seleccioná una organización.'),
 phone_number:z.string().trim().max(40,'El teléfono admite hasta 40 caracteres.').nullable(),
 role:z.enum(['user','admin']),location_id:z.string().uuid().nullable(),shift_id:z.string().uuid().nullable(),
}).strict();
