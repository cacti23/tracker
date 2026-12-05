#!/usr/bin/env node
'use strict'
// Funding headlines are discovery signals only. Never guess company names, career URLs,
// ATS tenants or India eligibility. Every candidate must be verified before entering watchlist.json.
const fs=require('node:fs'),path=require('node:path'),ROOT=path.join(__dirname,'..')
const FEEDS=[
 {name:'TechCrunch',url:'https://techcrunch.com/feed/',hosts:['techcrunch.com']},
 {name:'Crunchbase News',url:'https://news.crunchbase.com/feed/',hosts:['news.crunchbase.com']},
 {name:'Inc42',url:'https://inc42.com/feed/',hosts:['inc42.com']},
 {name:'YourStory',url:'https://yourstory.com/feed/',hosts:['yourstory.com']},
 {name:'Entrackr',url:'https://entrackr.com/rss',hosts:['entrackr.com']}
]
const FUNDING=/\b(raises?|raised|funding|fundraise|fundraising|series [a-f]|seed round|pre-seed|investment round|secured \$|closes? .*round|backed by|investment of)\b/i
const MAX_AGE_DAYS=60,MAX_LEADS=150
function decodeXml(v){return String(v||'').replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g,'$1').replace(/&amp;/g,'&').replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&quot;/g,'"').replace(/&apos;|&#39;/g,"'").replace(/&#(\d+);/g,(_,n)=>String.fromCodePoint(Number(n))).replace(/<[^>]*>/g,' ').replace(/\s+/g,' ').trim()}
function tag(block,name){const m=block.match(new RegExp('<'+name+'(?:\\s[^>]*)?>([\\s\\S]*?)</'+name+'>','i'));return m?decodeXml(m[1]):''}
function sourceConfig(source){return typeof source==='string'?FEEDS.find(f=>f.name===source):source}
function canonicalUrl(raw){
 try{const u=new URL(raw);u.hash='';for(const k of [...u.searchParams.keys()])if(/^utm_/i.test(k)||/^(ref|source)$/i.test(k))u.searchParams.delete(k);u.pathname=u.pathname.replace(/\/+$/,'')||'/';return u.toString()}catch{return String(raw||'')}
}
function parseFeed(xml,source,now=new Date()){
 const feed=sourceConfig(source)
 if(!feed)throw new Error('Unknown funding source: '+source)
 const allowed=new Set((feed.hosts||[new URL(feed.url).hostname]).map(h=>h.replace(/^www\./,'').toLowerCase()))
 const cutoff=now.getTime()-MAX_AGE_DAYS*86400000
 return [...String(xml).matchAll(/<item(?:\s[^>]*)?>([\s\S]*?)<\/item>/gi)].map(({1:block})=>{
  const title=tag(block,'title'),url=tag(block,'link'),date=tag(block,'pubDate'),published=date?new Date(date):null,summary=tag(block,'description').slice(0,420)
  let host=''
  try{const parsed=new URL(url);host=parsed.hostname.replace(/^www\./,'').toLowerCase();if(parsed.protocol!=='https:')return null}catch{return null}
  if(!title||!FUNDING.test(title+' '+summary)||!allowed.has(host)||!published||!Number.isFinite(published.getTime())||published.getTime()<cutoff||published.getTime()>now.getTime()+86400000)return null
  return {source:feed.name,sourceUrl:feed.url,title,url:canonicalUrl(url),publishedAt:published.toISOString(),summary,reviewStatus:'needs-company-and-careers-verification'}
 }).filter(Boolean)
}
function build(leads,sources=[]){
 const map=new Map()
 for(const x of leads){const key=canonicalUrl(x.url);if(key&&!map.has(key))map.set(key,Object.assign({},x,{url:key}))}
 return {updated:new Date().toISOString(),sourceCount:FEEDS.length,sources,leads:[...map.values()].sort((a,b)=>b.publishedAt.localeCompare(a.publishedAt)).slice(0,MAX_LEADS)}
}
function isRecent(lead,now){const time=Date.parse(lead.publishedAt||'');return Number.isFinite(time)&&time>=now.getTime()-MAX_AGE_DAYS*86400000&&time<=now.getTime()+86400000}
function mergeResults(results,previous,now){
 const leads=results.flatMap(x=>x.leads)
 const present=new Set(leads.map(x=>canonicalUrl(x.url)))
 // Keep recent history even after a publisher's short RSS window rolls older articles out.
 // If a publisher fails, retain its last-known signals for one refresh only and mark them stale.
 for(const old of ((previous&&previous.leads)||[])){
  const result=results.find(x=>x.feed.name===old.source)
  const key=canonicalUrl(old.url)
  if(!result||!isRecent(old,now)||present.has(key))continue
  if(result.status.ok){
   leads.push(Object.assign({},old,{url:key,sourceStale:false,sourceError:undefined}))
   present.add(key)
  }else if(!old.sourceStale){
   leads.push(Object.assign({},old,{url:key,sourceStale:true,sourceError:result.status.error}))
   present.add(key)
  }
 }
 return leads
}
async function main(){
 const file=path.join(ROOT,'jobs','funding-leads.json')
 const previous=fs.existsSync(file)?JSON.parse(fs.readFileSync(file,'utf8')):null
 const now=new Date()
 const results=await Promise.all(FEEDS.map(async feed=>{
  try{
   const r=await fetch(feed.url,{headers:{'User-Agent':'InterviewPrepHub-funding-discovery/1.0'},signal:AbortSignal.timeout(20000)})
   if(!r.ok)throw new Error('HTTP '+r.status)
   const leads=parseFeed(await r.text(),feed,now)
   return {feed,leads,status:{source:feed.name,url:feed.url,ok:true,matched:leads.length}}
  }catch(e){return {feed,leads:[],status:{source:feed.name,url:feed.url,ok:false,error:e.name==='TimeoutError'?'timeout':String(e.message||'request failed')}}}
 }))
 const successful=results.filter(x=>x.status.ok)
 if(!successful.length)throw new Error('All funding sources failed; keeping the existing funding leads unchanged.')
 const leads=mergeResults(results,previous,now)
 const out=build(leads,results.map(x=>x.status))
 const same=previous&&JSON.stringify(previous.leads)===JSON.stringify(out.leads)&&JSON.stringify(previous.sources||[])===JSON.stringify(out.sources||[])&&previous.sourceCount===out.sourceCount
 if(same){console.log('No funding signal or source-health changes.');return}
 fs.writeFileSync(file,JSON.stringify(out,null,2)+'\n')
 console.log('Saved '+out.leads.length+' funding signals; '+successful.length+'/'+FEEDS.length+' sources responded.')
}
module.exports={FEEDS,FUNDING,MAX_AGE_DAYS,parseFeed,build,mergeResults,decodeXml,canonicalUrl}
if(require.main===module)main().catch(e=>{console.error(e);process.exit(1)})
