export type GrowthReference={standard:'WHO2006'|'WHO2007';indicator:'bmi'|'height'|'weight';sex:'F'|'M';ageMonths:number;l:number;m:number;s:number;ageDays?:number};
export type GrowthInput={sex:'F'|'M';ageMonths:number;ageDays?:number;weight:number;height:number;reference:GrowthReference;measurement?:'standing'|'recumbent'};
export function calculateGrowth(i:GrowthInput){
 const r=i.reference;
 if(!['F','M'].includes(i.sex)||!Number.isInteger(i.ageMonths)||i.ageMonths<0||i.ageMonths>228||!Number.isFinite(i.weight)||i.weight<0.5||i.weight>250||!Number.isFinite(i.height)||i.height<30||i.height>220)throw new Error('Medidas ou idade pediátrica inválidas');
 if(!r||r.sex!==i.sex||r.ageMonths!==i.ageMonths||!['bmi','height','weight'].includes(r.indicator)||![r.l,r.m,r.s].every(Number.isFinite)||r.m<=0||r.s<=0||Math.abs(r.l)>10||r.s>1)throw new Error('Referência LMS incompatível');
 if(i.ageMonths<60){if(r.standard!=='WHO2006'||!Number.isInteger(i.ageDays)||i.ageDays===undefined||i.ageDays<0||i.ageDays>1826||i.ageDays!==r.ageDays||Math.abs(i.ageDays/30.4375-i.ageMonths)>1.1||!i.measurement)throw new Error('Informe idade em dias e posição de medição, conforme OMS 2006');if(i.ageMonths<24&&i.measurement!=='recumbent'||i.ageMonths>=24&&i.measurement!=='standing')throw new Error('Use comprimento deitado antes de 2 anos e altura em pé a partir de 2 anos');}
 else{if(r.standard!=='WHO2007'||i.measurement==='recumbent'||r.indicator==='weight'&&i.ageMonths>120)throw new Error('Referência OMS 2007 fora do intervalo');}
 const bmi=i.weight/(i.height/100)**2,y=r.indicator==='bmi'?bmi:r.indicator==='height'?i.height:i.weight;
 const {l,m,s}=r;
 const inv=(z:number)=>l===0?m*Math.exp(s*z):m*Math.pow(1+l*s*z,1/l);
 let z=l===0?Math.log(y/m)/s:(Math.pow(y/m,l)-1)/(l*s);
 if(r.indicator!=='height'&&Math.abs(z)>3){const sign=z>0?1:-1;const edge=inv(3*sign),inner=inv(2*sign);z=3*sign+(y-edge)/Math.abs(edge-inner);}
 if(!Number.isFinite(z))throw new Error('Valor não calculável');
 const rounded=Math.round(z*10000)/10000||0;
 return {version:'who-lms-review-v1',kind:'pediatric' as const,standard:r.standard,indicator:r.indicator,bmi,z:rounded,flag:Math.abs(rounded)>(r.indicator==='height'?6:r.indicator==='weight'?5:5),source:r.standard==='WHO2006'?'https://www.who.int/tools/child-growth-standards':'https://www.who.int/tools/growth-reference-data-for-5to19-years',limitations:'LMS informado e conferido pelo profissional. Sem classificação automática ou prescrição. Valores extremos exigem revisão.'};
}

/** Read an explicitly supplied WHO TSV table. No hidden downloads or redistributed reference files. */
export function selectWhoReference(raw:string,input:{standard:GrowthReference['standard'];indicator:GrowthReference['indicator'];sex:'F'|'M';ageMonths:number;ageDays?:number;measurement?:'standing'|'recumbent'}):GrowthReference{
 if(raw.length>1000000)throw new Error('Arquivo acima de 1 MB');
 const lines=raw.trim().replace(/^\uFEFF/,'').split(/\r?\n/),header=lines.shift()?.toLowerCase().trim().split(/\s+/)??[];
 const index=(name:string)=>header.indexOf(name);
 if(!['sex','age','l','m','s'].every(k=>index(k)>=0))throw new Error('Cabeçalho WHO esperado: sex age l m s');
 const age=input.standard==='WHO2006'?input.ageDays:input.ageMonths,sex=input.sex==='M'?'1':'2',position=input.measurement==='recumbent'?'L':'H';
 const matching=lines.map(line=>line.trim().split(/\s+/)).filter(row=>row[index('sex')]===sex&&Number(row[index('age')])===age&&(index('loh')<0||row[index('loh')]===position));
 if(matching.length!==1)throw new Error('Referência ausente ou duplicada para idade, sexo e postura');
 const row=matching[0],l=Number(row[index('l')]),m=Number(row[index('m')]),s=Number(row[index('s')]);if(![l,m,s].every(Number.isFinite)||m<=0||s<=0)throw new Error('Coeficientes inválidos');
 return {standard:input.standard,indicator:input.indicator,sex:input.sex,ageMonths:input.ageMonths,ageDays:input.ageDays,l,m,s};
}
