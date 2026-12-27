export function escapeCsvField(field:string|number):string {
 let str=String(field);
 if(typeof field==='string' && (/^[\s\uFEFF]*[=+\-@]/.test(str)||/^[\t\r\n]/.test(str)))str="'"+str;
 return /[,"\r\n]/.test(str)?`"${str.replace(/"/g,'""')}"`:str;
}
