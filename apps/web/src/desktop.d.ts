export {};
declare global {
 interface Window {
  nutriwayDesktop?: {
   load(): Promise<string[][] | null>;
   save(draft:string[][]):Promise<void>;
   backup():Promise<void>;
   restore():Promise<string[][] | null>;
   clinicRequest?(path:string,method:string,data?:unknown):Promise<{status:number;data:unknown}>;
  };
 }
}
