export const MAX_HR_BYTES=10*1024*1024;
export function validateFileBytes(bytes:Uint8Array,name:string,mime:string,bucket:string) {
 if(!bytes.length||bytes.length>MAX_HR_BYTES)throw new Error('El archivo debe tener entre 1 byte y 10 MB');
 const ext=name.split('.').pop()?.toLowerCase();
 const pdf=bytes.length>=8 && new TextDecoder().decode(bytes.slice(0,5))==='%PDF-' && /%%EOF/.test(new TextDecoder().decode(bytes.slice(-2048)));
 const png=bytes.length>=24 && [137,80,78,71,13,10,26,10].every((n,i)=>bytes[i]===n);
 const jpg=bytes.length>=4 && bytes[0]===255 && bytes[1]===216 && bytes[2]===255 && bytes[bytes.length-2]===255 && bytes[bytes.length-1]===217;
 if(pdf&&ext==='pdf'&&mime==='application/pdf')return {extension:'pdf',contentType:'application/pdf'};
 if(bucket!=='pay-stubs'&&png&&ext==='png'&&mime==='image/png')return {extension:'png',contentType:'image/png'};
 if(bucket!=='pay-stubs'&&jpg&&['jpg','jpeg'].includes(ext||'')&&mime==='image/jpeg')return {extension:'jpg',contentType:'image/jpeg'};
 throw new Error('Contenido o formato inválido. Usá PDF, JPG o PNG; los recibos deben ser PDF.');
}
