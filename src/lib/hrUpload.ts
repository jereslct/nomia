import { supabase } from '@/integrations/supabase/client';
import type { HrBucket } from './storageFiles';
import { validateFileBytes } from '../../supabase/functions/_shared/fileValidation';
export async function uploadHrFile(bucket:HrBucket,file:File,organizationId:string,userId:string) {
 validateFileBytes(new Uint8Array(await file.arrayBuffer()),file.name,file.type,bucket);
 const body=new FormData();body.set('bucket',bucket);body.set('organization_id',organizationId);body.set('user_id',userId);body.set('file',file);
 const {data,error}=await supabase.functions.invoke('upload-hr-file',{body});
 if(error||!data?.path)throw new Error(data?.error||'No se pudo subir el archivo');return data.path as string;
}
