// HEGEVA Growth V2 offline SEO evaluation helpers. No network, filesystem or writes.
export const ORIGIN = 'https://hegevaai.co.uk';
export const EXPECTED_ROUTES = Object.freeze([
  '/', '/challenge', '/ai-for-small-business', '/ai-business-assistant',
  '/quote-and-invoice-software', '/ai-for-trades', '/ai-for-electricians',
  '/for-electricians', '/for-builders', '/for-plumbers', '/for-cleaners',
  '/for-property-maintenance', '/for-consultants', '/free-tools',
  '/pricing', '/enterprise', '/contact', '/privacy', '/terms',
]);
const status = (ok, finding, severity = 'error') => ({status:ok?'pass':'fail',finding,severity:ok?'info':severity});
const unknown = finding => ({status:'unverified',finding,severity:'info'});
function normalizedUrl(raw) {
  try {
    const u = new URL(raw);
    if (u.origin !== ORIGIN || u.username || u.password || u.search || u.hash) return null;
    return u.pathname === '/' ? ORIGIN : `${ORIGIN}${u.pathname.replace(/\/$/,'')}`;
  } catch {return null;}
}
export function evaluateSitemap(xml, expected = EXPECTED_ROUTES) {
  if (typeof xml !== 'string' || !xml.trim()) return [unknown('Sitemap response not available')];
  if (!/<urlset\b[^>]*>/i.test(xml) || !/<\/urlset>/i.test(xml)) return [status(false,'Invalid sitemap urlset')];
  const locs = [...xml.matchAll(/<loc>\s*([^<]*)\s*<\/loc>/gi)].map(m=>m[1].trim().replace(/&amp;/g,'&'));
  const good = locs.map(normalizedUrl);
  const checks = [status(locs.length>0,'Sitemap contains URLs'),status(good.every(Boolean),'URLs canonical and first-party')];
  checks.push(status(new Set(good).size === good.length,'No duplicate sitemap URLs'));
  const found = new Set(good);
  for (const route of expected) checks.push(status(found.has(`${ORIGIN}${route==='/'?'':route}`),`Expected route ${route} listed`));
  return checks;
}
export function evaluateRobots(txt) {
  if (typeof txt !== 'string' || !txt.trim()) return [unknown('Robots response not available')];
  const lines = txt.split(/\r?\n/).map(s=>s.replace(/#.*/,'').trim()).filter(Boolean);
  const sitemap = lines.filter(s=>/^sitemap\s*:/i.test(s)).map(s=>s.split(/:\s*/).slice(1).join(':').trim());
  // Only wildcard directives can impose a site-wide block.
  let appliesToAll = false;
  let inAgentHeader = false;
  let blocked = false;
  for (const line of lines) {
    const agent = line.match(/^user-agent\s*:\s*(.+)$/i);
    if (agent) {
      if (!inAgentHeader) appliesToAll = false;
      appliesToAll ||= agent[1].trim() === '*';
      inAgentHeader = true;
      continue;
    }
    if (/^(allow|disallow|crawl-delay)\s*:/i.test(line)) {
      if (appliesToAll && /^disallow\s*:\s*\/\s*$/i.test(line)) blocked = true;
      inAgentHeader = false;
    }
  }
  return [status(sitemap.includes(`${ORIGIN}/sitemap.xml`),'Sitemap declared in robots.txt'),status(!blocked,'No site-wide Disallow: /')];
}
export function evaluatePage({url,httpStatus,html}) {
  const normalized=normalizedUrl(url);
  if(!normalized) return [status(false,'Untrusted or noncanonical page URL')];
  if (httpStatus == null || typeof html !== 'string') return [unknown(`Page ${url} could not be verified`)];
  const checks=[status(httpStatus===200,'HTTP 200', 'error')];
  if (httpStatus!==200) return checks;
  const robotsMeta = [...html.matchAll(/<meta\b[^>]*>/gi)].some(([tag]) => {
    const name = tag.match(/\bname\s*=\s*(["'])(.*?)\1/i)?.[2]?.toLowerCase();
    const content = tag.match(/\bcontent\s*=\s*(["'])(.*?)\1/i)?.[2];
    return (name === 'robots' || name === 'googlebot') && /(?:^|[,\s])noindex(?:$|[,\s])/i.test(content || '');
  });
  checks.push(status(!robotsMeta,'Page not marked noindex'));
  const title=html.match(/<title[^>]*>([^<]+)<\/title>/i)?.[1]?.trim();
  checks.push(status(Boolean(title),'Nonempty page title','warning'));
  const canonical=html.match(/<link\b[^>]*rel=["']canonical["'][^>]*href=["']([^"']+)/i)?.[1];
  checks.push(status(canonical===normalized,'Self canonical URL','warning'));
  return checks;
}
export function summarizeSeo(checks) {
  const count = s => checks.filter(x=>x.status===s).length;
  return {pass:count('pass'),fail:count('fail'),unverified:count('unverified'),ready:checks.length>0 && count('fail')===0 && count('unverified')===0};
}
