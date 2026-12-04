'use strict'
const test=require('node:test'),assert=require('node:assert/strict')
const {parseFeed,build}=require('../scripts/fetch-funding-leads')
test('funding discovery keeps recent funding headlines from the approved source only',()=>{
 const now=new Date('2026-12-04T12:00:00Z')
 const xml=`<rss><channel>
 <item><title>AI startup Example raises $40M Series B</title><link>https://techcrunch.com/2026/12/03/example-raises/</link><pubDate>Thu, 03 Dec 2026 10:00:00 +0000</pubDate><description><![CDATA[Example raised funding to expand its engineering team.]]></description></item>
 <item><title>Startup hiring roundup</title><link>https://techcrunch.com/2026/12/03/jobs/</link><pubDate>Thu, 03 Dec 2026 10:00:00 +0000</pubDate><description>No financing signal.</description></item>
 <item><title>Another startup raises seed round</title><link>https://example.org/funding</link><pubDate>Thu, 03 Dec 2026 10:00:00 +0000</pubDate><description>Outside source domain.</description></item>
 <item><title>Old company raised funding</title><link>https://techcrunch.com/2026/01/01/old/</link><pubDate>Thu, 01 Jan 2026 10:00:00 +0000</pubDate><description>Old funding.</description></item>
 </channel></rss>`
 const rows=parseFeed(xml,'TechCrunch',now)
 assert.equal(rows.length,1);assert.match(rows[0].title,/raises \$40M/);assert.equal(rows[0].reviewStatus,'needs-company-and-careers-verification')
})
test('directory adds verified official career pages without implying India eligibility',()=>{
 const source=require('node:fs').readFileSync(require('node:path').join(__dirname,'..','jobs','companies.js'),'utf8')
 for(const company of ["NVIDIA","Apple","Tesla","CrowdStrike"]) assert.ok(source.includes("n: '"+company+"'"),company+' is in the directory')
 assert.match(source,/n: 'NVIDIA',[^\n]*nvidia\.wd5\.myworkdayjobs\.com/)
 assert.match(source,/n: 'Apple',[^\n]*jobs\.apple\.com\/en-in/)
 assert.match(source,/n: 'Tesla',[^\n]*where: 'unknown'/)
 assert.match(source,/n: 'CrowdStrike',[^\n]*where: 'unknown'/)
})
test('funding workflow runs the full suite before opening a data-review PR',()=>{
 const companyPage=require('node:fs').readFileSync(require('node:path').join(__dirname,'..','jobs','companies.html'),'utf8')
 assert.match(companyPage,/Workday · Candidate/)
 const workflow=require('node:fs').readFileSync(require('node:path').join(__dirname,'..','.github','workflows','funding-discovery.yml'),'utf8')
 assert.match(workflow,/node --test --test-concurrency=6 test\/\*\.test\.js/)
 assert.match(workflow,/git push --force origin "\$branch"/)
 assert.match(workflow,/gh pr create/)
 assert.doesNotMatch(workflow,/git push origin main/)
})
test('funding leads are deduplicated and newest-first',()=>{
 const a={url:'https://techcrunch.com/a',publishedAt:'2026-12-01T00:00:00.000Z'},b={url:'https://techcrunch.com/b',publishedAt:'2026-12-03T00:00:00.000Z'}
 const result=build([a,b,a]);assert.equal(result.leads.length,2);assert.equal(result.leads[0].url,b.url)
})