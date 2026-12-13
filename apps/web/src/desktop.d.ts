export {};
declare global {
  interface Window {
    nutriwayDesktop?: {
      license?(
        email?: string,
        code?: string,
      ): Promise<{ commercial: boolean; active: boolean; error?: string }>;
      load(): Promise<string[][] | null>;
      save(draft: string[][]): Promise<void>;
      backup(): Promise<void>;
      restore(): Promise<string[][] | null>;
      syncRequest?(
        action:
          | 'progress'
          | 'connect'
          | 'patients'
          | 'reconcile'
          | 'workspace'
          | 'disconnect'
          | 'autoStatus'
          | 'autoStop',
        input?: unknown,
      ): Promise<unknown>;
      exportDocument?(format: 'pdf' | 'json' | 'jpg' | 'png', bytes: Uint8Array): Promise<boolean>;
      clinicalBackup?(
        mode: 'backup' | 'restore' | 'schedule' | 'stop' | 'status',
        password: string,
      ): Promise<boolean>;
      clinicRequest?(
        path: string,
        method: string,
        data?: unknown,
      ): Promise<{ status: number; data: unknown }>;
    };
  }
}
