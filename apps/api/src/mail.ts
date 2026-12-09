/** Optional self-hosted delivery. No paid service or third-party runtime dependency. */
export function resetMailer(url?:string,token?:string){
 if(!url||!token||token.length<32)return undefined;
 const endpoint=new URL(url);if(endpoint.protocol!=='https:'||endpoint.username||endpoint.password||endpoint.hash)throw new Error('Configure HTTPS para o relay');
 return async(recipient:string,code:string)=>{const r=await fetch(endpoint,{method:'POST',headers:{authorization:'Bearer '+token,'content-type':'application/json'},body:JSON.stringify({recipient,code}),redirect:'error',signal:AbortSignal.timeout(8000)});if(!r.ok)throw new Error('Relay de e-mail indisponível');};
}
