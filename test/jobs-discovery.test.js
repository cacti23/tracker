'use strict'
const test=require('node:test'),assert=require('node:assert/strict')
const {FEEDS,parseFeed,build,mergeResults}=require('../scripts/fetch-funding-leads')

function item(host,slug,title='Startup Example raises $40M Series B',date='Thu, 03 Dec 2026 10:00:00 +0000',summary='Example raised funding to expand its engineering team.'){
 return '<item><title>'+title+'</title><link>https://'+host+'/'+slug+'?utm_source=test</link><pubDate>'+date+'</pubDate><description><![CDATA['+summary+']]></description></item>'
}
test('funding discovery reads the five selected editorial sources',()=>{
 assert.deepEqual(FEEDS.map(x=>x.name),['TechCrunch','Crunchbase News','Inc42','YourStory','Entrackr'])
 assert.deepEqual(FEEDS.map(x=>new URL(x.url).hostname),['techcrunch.com','news.crunchbase.com','inc42.com','yourstory.com','entrackr.com'])
})
test('funding parser accepts recent headlines only from the configured publisher domain',()=>{
 const now=new Date('2026-12-04T12:00:00Z')
 const xml='<rss><channel>'+
 item('techcrunch.com','2026/12/03/example-raises/')+
 item('techcrunch.com','2026/12/03/jobs/','Startup hiring roundup','Thu, 03 Dec 2026 10:00:00 +0000','No financing signal.')+
 item('example.org','funding')+
 item('techcrunch.com','2026/01/01/old/','Old company raised funding','Thu, 01 Jan 2026 10:00:00 +0000')+
 item('techcrunch.com.evil.example','spoof')+
 '</channel></rss>'
 const rows=parseFeed(xml,'TechCrunch',now)
 assert.equal(rows.length,1)
 assert.match(rows[0].title,/raises \$40M/)
 assert.equal(rows[0].source,'TechCrunch')
 assert.equal(rows[0].reviewStatus,'needs-company-and-careers-verification')
 assert.equal(new URL(rows[0].url).search,'')
})
test('all five publisher feeds accept their own article domains',()=>{
 const now=new Date('2026-12-04T12:00:00Z')
 for(const feed of FEEDS){
  const xml='<rss><channel>'+item(feed.hosts[0],'2026/12/03/funding/')+'</channel></rss>'
  assert.equal(parseFeed(xml,feed,now).length,1,feed.name)
 }
})
test('failed publishers retain recent signals for one refresh only',()=>{
 const now=new Date('2026-12-04T12:00:00Z'),feed=FEEDS[0]
 const previous={leads:[
  {source:feed.name,url:'https://techcrunch.com/old/',publishedAt:'2026-12-03T10:00:00.000Z'},
  {source:feed.name,url:'https://techcrunch.com/already-stale/',publishedAt:'2026-12-03T10:00:00.000Z',sourceStale:true}
 ]}
 const results=[{feed,leads:[],status:{source:feed.name,ok:false,error:'timeout'}}]
 const merged=mergeResults(results,previous,now)
 assert.equal(merged.length,1)
 assert.equal(merged[0].sourceStale,true)
 assert.equal(merged[0].sourceError,'timeout')
})
test('recent funding history survives a publisher RSS window rolling forward',()=>{
 const now=new Date('2026-12-04T12:00:00Z'),feed=FEEDS[0]
 const previous={leads:[{source:feed.name,url:'https://techcrunch.com/older-round/',publishedAt:'2026-11-20T10:00:00.000Z'}]}
 const results=[{feed,leads:[],status:{source:feed.name,ok:true,matched:0}}]
 const merged=mergeResults(results,previous,now)
 assert.equal(merged.length,1)
 assert.equal(merged[0].sourceStale,false)
})
test('directory adds verified official career pages without implying India eligibility',()=>{
 const source=require('node:fs').readFileSync(require('node:path').join(__dirname,'..','jobs','companies.js'),'utf8')
 for(const company of ["NVIDIA","Apple","Tesla","CrowdStrike"]) assert.ok(source.includes("n: '"+company+"'"),company+' is in the directory')
 assert.match(source,/n: 'NVIDIA',[^\n]*nvidia\.wd5\.myworkdayjobs\.com/)
 assert.match(source,/n: 'Apple',[^\n]*jobs\.apple\.com\/en-in/)
 assert.match(source,/n: 'Tesla',[^\n]*where: 'unknown'/)
 assert.match(source,/n: 'CrowdStrike',[^\n]*where: 'unknown'/)
})
test('funding refresh is daily and commits straight to main; the full test workflow runs on PRs',()=>{
 const path=require('node:path'),fs=require('node:fs')
 const companyPage=fs.readFileSync(path.join(__dirname,'..','jobs','companies.html'),'utf8')
 assert.match(companyPage,/Workday · Candidate/)
 const workflowDir=path.join(__dirname,'..','.github','workflows')
 const workflow=fs.readFileSync(path.join(workflowDir,'funding-discovery.yml'),'utf8')
 const tests=fs.readFileSync(path.join(workflowDir,'tests.yml'),'utf8')
 assert.ok(workflow.includes("cron: '23 5 * * *'"))
 assert.ok(tests.includes('pull_request:'))
 // The suite is split into shards that run side by side; together they must still cover every test file.
 assert.ok(tests.includes('node --test --test-concurrency=6 --test-shard=${{ matrix.shard }}/${{ strategy.job-total }} test/*.test.js'))
 const shards=tests.match(/shard: \[([\d, ]+)\]/)[1].split(',').map(Number)
 assert.deepStrictEqual(shards,shards.map((_,i)=>i+1),'shards are numbered 1..N, so --test-shard=k/N covers every file')
 assert.ok(workflow.includes('git push origin HEAD:main'))
 assert.ok(!workflow.includes('gh pr create'), 'no daily review PR: it was never merged and left the page stale')
 assert.ok(!workflow.includes('--force'))
})
test('the committed funding snapshot keeps source health in step with the five-source schema', () => {
  const fs = require('node:fs')
  const path = require('node:path')
  const ROOT = path.join(__dirname, '..')
  const snapshot = JSON.parse(fs.readFileSync(path.join(ROOT, 'jobs', 'funding-leads.json'), 'utf8'))
  assert.equal(snapshot.sourceCount, FEEDS.length)
  assert.equal(snapshot.sources.length, FEEDS.length, 'source health must carry one row per configured publisher, not an empty list')
  for (const row of snapshot.sources) assert.ok(row.source && typeof row.ok === 'boolean', 'every source-health row needs a name and an ok flag')
})
test('funding leads are deduplicated and newest-first',()=>{
 const a={url:'https://techcrunch.com/a?utm_source=feed',publishedAt:'2026-12-01T00:00:00.000Z'},b={url:'https://techcrunch.com/b',publishedAt:'2026-12-03T00:00:00.000Z'}
 const result=build([a,b,a])
 assert.equal(result.leads.length,2)
 assert.equal(result.leads[0].url,b.url)
 assert.equal(result.leads[1].url,'https://techcrunch.com/a')
 assert.equal(result.sourceCount,5)
})
test('verify-boards never opens PRs: add runs commit to main, report runs only log (Adi 2026-12-06)', () => {
  const fs = require('node:fs'), path = require('node:path')
  const wf = fs.readFileSync(path.join(__dirname, '..', '.github', 'workflows', 'verify-boards.yml'), 'utf8')
  assert.ok(!/^\s+schedule:/m.test(wf), 'manual only')
  assert.ok(!wf.includes('gh pr create'))
  assert.ok(wf.includes('if: inputs.add'))
  assert.ok(wf.includes('git push origin HEAD:main'))
})
