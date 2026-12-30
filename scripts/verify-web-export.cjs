// Expo static export can succeed without serializing client assets. Ensure
// the pages Vercel serves can actually hydrate before allowing deployment.
const { readFileSync, statSync } = require('node:fs');
const { join, resolve } = require('node:path');

const root = resolve(process.argv[2] || 'dist');
const pages = [
  'index.html', 'home/index.html', 'passport/index.html', 'discover/index.html',
  'profile/index.html', 'auth.html', 'checkin.html', 'trail/new.html',
  'trail/[id].html', 'user/[slug].html',
];

for (const page of pages) {
  const html = readFileSync(join(root, page), 'utf8');
  const scripts = [...html.matchAll(/<script\b[^>]*\bsrc=["']([^"']+)["'][^>]*>/gi)].map(match => match[1]);
  if (!scripts.some(src => src.startsWith('/_expo/static/js/web/') && /\/entry-[^/]+\.js$/.test(src))) {
    throw new Error(`${page}: missing Expo browser runtime, cannot hydrate`);
  }
  if (!/<style\b[^>]*\bid=["']react-native-stylesheet["']/i.test(html)) {
    throw new Error(`${page}: missing React Native Web prerender stylesheet`);
  }
  for (const src of scripts) {
    if (src.startsWith('/_expo/')) {
      const asset = join(root, decodeURIComponent(src.split('?')[0]));
      if (!statSync(asset).isFile()) throw new Error(`${page}: missing ${src}`);
    }
  }
}
console.log(`Verified browser runtime and styles on ${pages.length} static routes.`);
