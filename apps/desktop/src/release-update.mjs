const repo = 'nutricionistaalmeidavh-spec/NutriWay';
const pattern = /^(0|[1-9]\d{0,5})\.(0|[1-9]\d{0,5})\.(0|[1-9]\d{0,5})(-rc\.[1-9]\d{0,5})?$/;

export function releaseOffer(current, release) {
  if (
    typeof current !== 'string' ||
    !release ||
    release.draft !== false ||
    release.prerelease !== false ||
    typeof release.tag_name !== 'string' ||
    !release.tag_name.startsWith('v')
  )
    return null;
  const version = release.tag_name.slice(1);
  const a = pattern.exec(current);
  const b = pattern.exec(version);
  if (!a || !b || b[4]) return null;
  for (let i = 1; i <= 3; i++) {
    if (Number(b[i]) < Number(a[i])) return null;
    if (Number(b[i]) > Number(a[i])) return offer(version);
  }
  return a[4] ? offer(version) : null;
}

function offer(version) {
  return { version, url: 'https://github.com/' + repo + '/releases/tag/v' + version };
}

export async function checkRelease(current) {
  const response = await fetch('https://api.github.com/repos/' + repo + '/releases/latest', {
    headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'NutriWay' },
    signal: AbortSignal.timeout(5000),
    redirect: 'error',
  });
  if (!response.ok) return null;
  return releaseOffer(current, await response.json());
}
