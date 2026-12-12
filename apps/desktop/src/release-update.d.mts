export type InstallerAsset = { name: string; url: string; size: number; sha256: string };
export type ReleaseOffer = { version: string; url: string; installer?: InstallerAsset };
export function releaseOffer(current: unknown, release: unknown): ReleaseOffer | null;
export function checkRelease(current: string, platform?: string, arch?: string): Promise<ReleaseOffer | null>;
export function installerAsset(current: unknown, release: unknown): InstallerAsset | null;
export function verifyInstaller(
  size: number,
  sha256: string,
  asset: Pick<InstallerAsset, 'size' | 'sha256'>,
): boolean;
export type DownloadedInstaller = { file: string; cleanup: () => Promise<void> };
export function downloadInstaller(asset: InstallerAsset): Promise<DownloadedInstaller>;
