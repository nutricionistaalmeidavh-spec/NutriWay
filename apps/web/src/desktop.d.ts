export {};
declare global {
 interface Window {
  nutriwayDesktop?: {
   load(): Promise<string[][] | null>;
   save(draft:string[][]):Promise<void>;
   backup():Promise<void>;
   restore():Promise<string[][] | null>;
  };
 }
}
