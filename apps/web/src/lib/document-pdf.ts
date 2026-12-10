import {imagePagesPdf,type DocumentData} from '../../../../packages/shared/src/documents';
export async function brandedPdf(doc:DocumentData){
 await document.fonts.ready;
 const logo=doc.logo?await new Promise<HTMLImageElement>((resolve,reject)=>{const img=new Image();img.onload=()=>resolve(img);img.onerror=()=>reject(Error('Logotipo inválido'));img.src=doc.logo!;}):null;
 const canvas=document.createElement('canvas');canvas.width=1190;canvas.height=1684;const ctx=canvas.getContext('2d');if(!ctx)throw Error('Canvas indisponível');
 const pages:{width:number;height:number;jpeg:Uint8Array}[]=[];let y=0;
 const line=(text:string,bold=false,size=24)=>{ctx.font=(bold?'700 ':'400 ')+size+'px "Plus Jakarta Sans Variable", sans-serif';ctx.fillStyle='#15241b';const words=Array.from(text);let buffer='';for(const ch of words){if(ch==='\n'||ctx.measureText(buffer+ch).width>1030){if(y>1530){flush();header();ctx.font=(bold?'700 ':'400 ')+size+'px "Plus Jakarta Sans Variable", sans-serif';ctx.fillStyle='#15241b';}ctx.fillText(buffer,80,y);y+=size+12;buffer=ch==='\n'?'':ch;}else buffer+=ch;}if(y>1530){flush();header();ctx.font=(bold?'700 ':'400 ')+size+'px "Plus Jakarta Sans Variable", sans-serif';ctx.fillStyle='#15241b';}ctx.fillText(buffer,80,y);y+=size+12;};
 function header(){ctx!.fillStyle='white';ctx!.fillRect(0,0,1190,1684);ctx!.fillStyle='#2f7d4f';ctx!.fillRect(0,0,1190,16);y=76;if(logo){const ratio=Math.min(240/logo.width,100/logo.height);ctx!.drawImage(logo,80,y,logo.width*ratio,logo.height*ratio);y+=logo.height*ratio+52;}line(doc.brandName||'NutriWay',true,30);line(doc.title,true,32);y+=12;}
 function flush(){if(pages.length>=120)throw Error('Documento excede 120 páginas');ctx!.font='20px sans-serif';ctx!.fillStyle='#56685c';ctx!.fillText('Página '+(pages.length+1),80,1620);const b=atob(canvas.toDataURL('image/jpeg',.88).split(',')[1]);pages.push({width:1190,height:1684,jpeg:Uint8Array.from(b,c=>c.charCodeAt(0))});}
 header();line('Profissional: '+doc.professional);line('Paciente: '+doc.patient);line('Referência: '+doc.reference);line('AMBIENTE DE HOMOLOGAÇÃO — dados fictícios',true);for(const section of doc.sections){y+=12;line(section.title,true,26);for(const text of section.lines)line(text);}
 flush();return imagePagesPdf(pages);
}
