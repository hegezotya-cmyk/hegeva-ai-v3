/**
 * Read-only code-defined campaign inventory. This is NOT proof of social
 * publication or of live deployment. No network, no browser, no PII.
 * Usage: node v0-app/scripts/growth-v2-existing-link-inventory.mjs
 *        HEGEVA_GROWTH_V2_ACTIVATE_CHECK=1 node ... (fails on V2 coverage gaps)
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
import { resolveApprovedCampaign } from '../lib/growth-v2/campaign-attribution-v2.mjs';
import { APPROVED_CAMPAIGNS } from '../lib/growth-v2/approved-campaigns.mjs';

const root = resolve(fileURLToPath(new URL('..', import.meta.url)));
const read = p => readFileSync(resolve(root,p), 'utf8');
export function declaredCampaignLinks(files) {
  const links=[];
  // Short route handlers: explicit redirect("...")
  for(const [route,src] of Object.entries(files.shortRoutes)){
    const m=src.match(/redirect\(\s*["']([^"']+\?utm_[^"']+)["']\s*\)/);
    if (!m) throw Error('Campaign short route cannot be inspected: '+route);
    links.push({kind:'short',route,destination:m[1]});
  }
  // Explicit map of managed redirect slugs.
  const map=files.goRoutes.match(/const routes:[^=]*=\s*\{([\s\S]*?)\}\s*\n/);
  if(!map)throw Error('Distribution redirect map not found');
  for(const m of map[1].matchAll(/"([^"]+)":\s*"([^"]+\?utm_[^"]+)"/g)){
    links.push({kind:'go',route:'/go/'+m[1],destination:m[2]});
  }
  // Challenge share URL is a template literal with known origin.
  const share=files.challenge.match(/const url = `\$\{window\.location\.origin\}([^\x60]+\?utm_[^\x60]+)`/);
  if(!share)throw Error('Challenge share URL not found');
  links.push({kind:'share',route:'/challenge#share',destination:share[1]});
  return links;
}
export function summarizeInventory(links) {
  const rows=links.map(({kind,route,destination})=>{
    const params=new URL('https://hegevaai.co.uk'+destination).search;
    return {kind,route,v2Compatible:!!resolveApprovedCampaign(params,APPROVED_CAMPAIGNS)};
  });
  // Three-field legacy links remain subject to an explicit staged release review
  // even though their exact historic attribution can now be retained.
  const legacyPartial = rows.filter(r => r.kind === 'short' && r.v2Compatible).length;
  return {total:rows.length,compatible:rows.filter(r=>r.v2Compatible).length,reviewRequired:rows.filter(r=>!r.v2Compatible).length,legacyPartial,rows};
}
export function readRepositoryInventory(){
  const shortRoutes={};
  for(const slug of ['fb','ig','li','sc','tt','yt','reddit'])shortRoutes['/'+slug]=read('app/'+slug+'/page.tsx');
  return declaredCampaignLinks({shortRoutes,goRoutes:read('app/go/[slug]/page.tsx'),challenge:read('components/growth/sixty-second-challenge.tsx')});
}
if(process.argv[1] && resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  const result=summarizeInventory(readRepositoryInventory());
  console.log(JSON.stringify({total:result.total,compatible:result.compatible,reviewRequired:result.reviewRequired,legacyPartial:result.legacyPartial,byKind:Object.fromEntries(['short','go','share'].map(k=>[k,{total:result.rows.filter(r=>r.kind===k).length,uncovered:result.rows.filter(r=>r.kind===k&&!r.v2Compatible).length}]))},null,2));
  if(process.env.HEGEVA_GROWTH_V2_ACTIVATE_CHECK==='1' && (result.reviewRequired>0 || result.legacyPartial>0)){
    console.error('BLOCKED: existing campaigns need compatibility or legacy-shortlink staging approval; do not activate V2 attribution.');
    process.exitCode=1;
  }
}
