#!/usr/bin/env node
'use strict'
// Funding headlines are discovery signals only. Never guess company names, career URLs, ATS tenants or India eligibility.
const fs=require('node:fs'),path=require('node:path'),ROOT=path.join(__dirname,'..')
const FEEDS=[{name:'TechCrunch',url:'https://techcrunch.com/feed/'}]
const FUNDING=/\b(raises?|raised|funding|fundraise|fundraising|series [a-f]|seed round|pre-seed|investment round|secured \$|closes? .*round)\b/i
const MAX_AGE_DAYS=60,MAX_LEADS=100
function decodeXml(v){return String(v||'').replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g,'$1').replace(/&amp;/g,'&').replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&quot;/g,'"').replace(/&apos;|&#39;/g,"'").replace(/&#(\d+);/g,(_,n)=>String.fromCodePoint(Number(n))).replace(/<[^>]*>/g,' ').replace(/\s+/g,' ').trim()}
function tag(block,name){const m=block.match(new RegExp('<'+name+'(?:\\s[^>]*)?>([\\s\\S]*?)</'+name+'>','i'));return m?decodeXml(m[1]):''}
function parseFeed(xml,source,now=new Date()){
 const cutoff=now.getTime()-MAX_AGE_DAYS*86400000
 return [...String(xml).matchAll(/<item(?:\s[^>]*)?>([\s\S]*?)<\/item>/gi)].map(({1:block})=>{
  const title=tag(block,'title'),url=tag(block,'link'),date=tag(block,'pubDate'),published=date?new Date(date):null,summary=tag(block,'description').slice(0,420)
  if(!title||!FUNDING.test(title+' '+summary)||!/^https:\/\/techcrunch\.com\//i.test(url)||!published||!Number.isFinite(published.getTime())||published.getTime()<cutoff||published.getTime()>now.getTime()+86400000)return null
  return {source,title,url,publishedAt:published.toISOString(),summary,reviewStatus:'needs-company-and-careers-verification'}
 }).filter(Boolean)
}
function build(leads){const map=new Map();for(const x of leads)if(!map.has(x.url))map.set(x.url,x);return {updated:new Date().toISOString(),sourceCount:FEEDS.length,leads:[...map.values()].sort((a,b)=>b.publishedAt.localeCompare(a.publishedAt)).slice(0,MAX_LEADS)}}
async function main(){const all=[];for(const feed of FEEDS){const r=await fetch(feed.url,{headers:{'User-Agent':'InterviewPrepHub-funding-discovery/1.0'},signal:AbortSignal.timeout(20000)});if(!r.ok)throw Error(feed.name+' returned HTTP '+r.status);all.push(...parseFeed(await r.text(),feed.name))}
 const out=build(all),file=path.join(ROOT,'jobs','funding-leads.json'),prev=fs.existsSync(file)?JSON.parse(fs.readFileSync(file,'utf8')):null
 if(prev&&JSON.stringify(prev.leads)===JSON.stringify(out.leads)){console.log('No new funding discovery signals.');return}
 fs.writeFileSync(file,JSON.stringify(out,null,2)+'\n');console.log('Saved '+out.leads.length+' funding signals for manual review.')}
module.exports={FEEDS,parseFeed,build,decodeXml}
if(require.main===module)main().catch(e=>{console.error(e);process.exit(1)})
