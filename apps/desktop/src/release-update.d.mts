export type ReleaseOffer = { version: string; url: string };
export function releaseOffer(current: unknown, release: unknown): ReleaseOffer | null;
export function checkRelease(current: string): Promise<ReleaseOffer | null>;
