// One repository, two Vercel projects. Never choose a role from browser input.
export function siteTarget(env) {
  const host = env.VERCEL_PROJECT_PRODUCTION_URL;
  if (host === 'aurum-play-admin.vercel.app') return 'staff';
  if (host === 'aurum-play.vercel.app') return 'player';
  throw new Error('Unrecognized deployment domain. Check VERCEL_PROJECT_PRODUCTION_URL. For local builds use build:player or build:staff.');
}
