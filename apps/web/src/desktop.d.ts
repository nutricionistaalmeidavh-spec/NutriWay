export {};
declare global {
 interface Window {
  nutriwayDesktop?: {
   load(): Promise<string[][] | null>;
   save(draft:string[][]):Promise<void>;
   backup():Promise<void>;
   restore():Promise<string[][] | null>;
   exportDocument?(format:'pdf'|'json',bytes:Uint8Array):Promise<boolean>;
   clinicalBackup?(mode:'backup'|'restore',password:string):Promise<boolean>;
   clinicRequest?(path:string,method:string,data?:unknown):Promise<{status:number;data:unknown}>;
  };
 }
}
