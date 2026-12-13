export function profileDirectory(root: string, email: string): string;
export function artisys(
  root: string,
  storage: {
    isEncryptionAvailable(): boolean;
    encryptString(value: string): Buffer;
    decryptString(value: Buffer): string;
  },
  send?: (url: string, options: RequestInit) => Promise<Response>,
): Promise<{
  activate(email: string, code: string): Promise<void>;
  refresh(): Promise<boolean>;
  active(): boolean;
  email(): string | undefined;
}>;
