import { supabase } from '@/integrations/supabase/client';
export async function resolveOrganizationId(userId:string,isAdmin:boolean):Promise<string|null> {
 if(isAdmin){const {data,error}=await supabase.from('organizations').select('id').eq('owner_id',userId).order('created_at',{ascending:true}).limit(1);if(error)throw error;if(data?.length)return data[0].id;}
 const {data,error}=await supabase.from('organization_members').select('organization_id').eq('user_id',userId).eq('status','accepted').order('created_at',{ascending:true}).limit(1);
 if(error)throw error;return data?.[0]?.organization_id||null;
}
