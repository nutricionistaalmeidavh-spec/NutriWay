import {d1Port,type D1PortBinding} from './d1-port.ts';
import {clinicalApi} from './clinical.ts';
interface Env{DB:D1PortBinding;CLINICAL_PREVIEW?:string}
export default {async fetch(req:Request,env:Env):Promise<Response>{const path=new URL(req.url).pathname;if(path==='/health'){try{await env.DB.prepare('SELECT 1').first();return Response.json({ok:true,service:'nutriway',database:'connected'},{headers:{'Cache-Control':'no-store'}});}catch{return Response.json({ok:false},{status:503});}}
 if(path.startsWith('/api/')){if(env.CLINICAL_PREVIEW!=='true')return Response.json({error:'Ambiente clínico em homologação. Não insira dados reais.'},{status:503,headers:{'Cache-Control':'no-store'}});return clinicalApi(req,d1Port(env.DB));}
 return new Response('Not found',{status:404});}};
