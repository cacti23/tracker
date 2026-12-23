// 🎯 Jobs: every job source the Jobs tab lists (Adi, 2026-11-29). Plain data, loaded before jobs.js.
// Discovery sources for India-based candidates. Worldwide/APAC tags are leads only: verify India
// in each role's eligible-country list before treating a remote opening as applicable.
// Add a source: one line below. t = tier (rules in JOB_TIERS), f = where, k = type,
// v = how the site says it checks its jobs (its own claim, shown in green), paid = what costs money.
// Facts were checked on 2026-11-29; counts in `w` are rounded and drift, so keep them rough.
const JOB_TIERS = {
  1: { name: '💎 Tier 1: straight from the source', rule: 'Jobs come from the company\'s own hiring page or its investor\'s portfolio board. Start here every day.' },
  2: { name: '🥇 Tier 2: checked by people', rule: 'Staff screen posts, recruiters are vetted, or the employer pays to post. Few fakes, but jobs can be a few days old.' },
  3: { name: '🥈 Tier 3: big open boards', rule: 'The most jobs, and the most reposts and ghost jobs. Filter to the last 24 h and run the 6 checks on every post.' }
}
const JOB_WHERE = { ww: '🌍 Worldwide lead · verify India', in: '🇮🇳 Remote India source', on: '🏢 India on-site source' }
const JOB_KINDS = { vc: '💰 Funded startups', board: '📋 Job boards', alert: '⚡ Alerts', news: '📰 Funding news' }

const JOB_SOURCES = [
  // 💎 Tier 1: company pages and investor portfolio boards
  { t: 1, k: 'board', n: 'Google Careers', f: ['on'], w: "Google's own job site. Set the location to India.", u: 'https://www.google.com/about/careers/applications/jobs/results/?location=India' },
  { t: 1, k: 'vc', n: 'YC jobs in India', f: ['in', 'on'], w: 'Y Combinator startups hiring in India. Skip posts tagged "Remote (US)".', u: 'https://www.ycombinator.com/jobs/location/india' },
  { t: 1, k: 'vc', n: 'a16z portfolio', f: ['ww', 'in', 'on'], w: '18k+ jobs at Andreessen Horowitz startups, Bengaluru roles included.', v: 'Location and Remote filters.', u: 'https://jobs.a16z.com' },
  { t: 1, k: 'vc', n: 'Sequoia portfolio', f: ['ww', 'on'], w: 'Jobs at Sequoia-backed companies.', v: 'Location and Remote filters.', u: 'https://jobs.sequoiacap.com/jobs/' },
  { t: 1, k: 'vc', n: 'Peak XV portfolio', f: ['in', 'on'], w: 'India\'s biggest VC (ex Sequoia India). About 1,500 roles.', u: 'https://careers.peakxv.com' },
  { t: 1, k: 'vc', n: 'Accel portfolio', f: ['in', 'on'], w: '700+ Accel companies, many in India.', u: 'https://jobs.accel.com/companies' },
  { t: 1, k: 'vc', n: 'Lightspeed portfolio', f: ['ww', 'in', 'on'], w: '17k+ jobs across 500+ companies.', v: 'Location and Remote filters.', u: 'https://jobs.lsvp.com/jobs' },
  { t: 1, k: 'vc', n: 'Index Ventures', f: ['ww', 'on'], w: '15k+ startup jobs.', v: 'Has a "remote jobs only" switch.', u: 'https://www.indexventures.com/startup-jobs' },
  { t: 1, k: 'vc', n: 'Nexus portfolio', f: ['in', 'on'], w: 'India + US VC. About 590 roles.', u: 'https://jobs.nexusvp.com' },
  { t: 1, k: 'vc', n: 'Blume portfolio', f: ['in', 'on'], w: 'Early-stage India VC.', u: 'https://jobs.blume.vc' },
  { t: 1, k: 'vc', n: 'hire.run', f: ['ww', 'in', 'on'], w: '21k startups from 27 accelerators and VCs (YC, Techstars, a16z, Sequoia) with their open jobs. Has Bengaluru roles. Browse by hand: its terms ban scraping.', v: 'Reads Greenhouse, Lever, Ashby, SmartRecruiters and Workday directly. Updated daily.', u: 'https://hire.run/accelerators' },
  { t: 1, k: 'vc', n: 'Indian Startup Jobs', f: ['in', 'on'], w: 'One search over Peak XV, Accel, Lightspeed, Nexus, Blume and more.', v: 'Pulls from public VC portfolio boards.', u: 'https://indianstartups.work/' },
  { t: 1, k: 'board', n: 'HiringCafe', f: ['on', 'ww'], w: 'Free search engine, any location: set it to India.', v: 'Reads company career pages directly.', u: 'https://hiring.cafe/' },
  { t: 1, k: 'board', n: 'Remote Desi', f: ['ww', 'in'], w: 'Remote jobs open to India.', v: 'Keeps only posts naming India or worldwide. Re-checks every 72 h.', u: 'https://remotedesi.com/' },
  { t: 1, k: 'board', n: 'Working Async', f: ['ww', 'in'], w: 'Async-first remote jobs, India page.', v: 'Synced from company careers pages.', u: 'https://workingasync.io/jobs/location/india' },
  { t: 1, k: 'board', n: 'Remote Rocketship', f: ['ww'], w: 'Remote only, worldwide.', v: 'Reads 100k+ career pages and drops closed jobs.', u: 'https://www.remoterocketship.com/', paid: 'Paid' },
  { t: 1, k: 'alert', n: 'Yoinka', f: ['ww', 'in', 'on'], w: 'Watch chosen companies. Free: 1 company, daily digest.', v: 'Reads Greenhouse, Lever, Workday, Ashby directly. Pro: within minutes.', u: 'https://www.yoinka.com/', paid: 'Pro for real time' },
  { t: 1, k: 'alert', n: 'JobRadar', f: ['ww', 'in', 'on'], w: 'Add the companies you want. Free in beta.', v: 'Watches 8,000+ career pages. Claims alerts in under 1 min.', u: 'https://www.job-radar.io/' },
  { t: 1, k: 'alert', n: 'NewJobWatch', f: ['ww', 'in', 'on'], w: 'Add any company by its careers URL. 3 companies free.', v: 'Claims alerts in about 3 min.', u: 'https://newjobwatch.com/', paid: 'Pro $29/mo' },
  { t: 1, k: 'news', n: 'Inc42 Funding Galore', f: ['in', 'on'], w: 'Weekly list of Indian startups that just raised. Fresh money means new hiring.', u: 'https://inc42.com/tag/funding-galore/' },
  { t: 1, k: 'news', n: 'Entrackr weekly', f: ['in', 'on'], w: 'Weekly Indian funding and acquisitions report.', u: 'https://entrackr.com/weekly-funding-report-weekly-funding-report' },
  { t: 1, k: 'news', n: 'TechCrunch funding', f: ['ww'], w: 'Global funding news, to spot remote-first startups.', u: 'https://techcrunch.com/category/fundraising/' },
  // 🥇 Tier 2: curated, vetted or paid to post
  { t: 2, k: 'board', n: 'Instahyre', f: ['in', 'on'], w: 'Most recommended India board for 2+ yr engineers. Recruiters reach out.', v: 'Pre-vetted jobs.', u: 'https://www.instahyre.com/' },
  { t: 2, k: 'board', n: 'Cutshort', f: ['in', 'on'], w: 'Tech and product roles. Companies reach out.', u: 'https://cutshort.io/jobs/software-engineering-jobs' },
  { t: 2, k: 'board', n: 'Hirist', f: ['in', 'on'], w: 'Tech-only board from Naukri\'s parent company.', v: 'Curated tech jobs.', u: 'https://www.hirist.tech/' },
  { t: 2, k: 'vc', n: 'Wellfound', f: ['in', 'on', 'ww'], w: 'Startups, with pay and equity shown. 5k+ India results.', u: 'https://wellfound.com/location/india' },
  { t: 2, k: 'vc', n: 'TopStartups', f: ['in', 'on'], w: 'Startups funded by Sequoia, a16z, YC. About 790 India jobs, updated daily.', u: 'https://topstartups.io/jobs/?job_location=India' },
  { t: 2, k: 'board', n: 'HN Who\'s Hiring', f: ['ww', 'on'], w: 'Monthly Hacker News thread. Founders post directly.', u: 'https://news.ycombinator.com/submitted?id=whoishiring' },
  { t: 2, k: 'board', n: 'Remotive', f: ['ww'], w: 'Remote only, worldwide filter.', v: 'Checks each listing before it goes live.', u: 'https://remotive.com/', paid: 'Full list paid' },
  { t: 2, k: 'board', n: 'FlexJobs', f: ['ww'], w: 'Has work-from-anywhere roles.', v: 'Every post hand-screened by staff.', u: 'https://www.flexjobs.com/', paid: 'Paid' },
  { t: 2, k: 'board', n: 'We Work Remotely', f: ['ww'], w: 'Look for the "Anywhere in the World" tag.', v: 'Employers pay $299 to post.', u: 'https://weworkremotely.com/' },
  { t: 2, k: 'board', n: 'Himalayas', f: ['ww', 'in'], w: 'Remote only. Country eligibility filter.', u: 'https://himalayas.app/' },
  // 🥈 Tier 3: big open boards
  { t: 3, k: 'board', n: 'LinkedIn Jobs', f: ['ww', 'in', 'on'], w: 'Widest reach. Set Date posted to Past 24 hours.', u: 'https://www.linkedin.com/jobs/' },
  { t: 3, k: 'board', n: 'Naukri', f: ['in', 'on'], w: 'India\'s biggest board, strong for services and BFSI.', u: 'https://www.naukri.com/' },
  { t: 3, k: 'board', n: 'Indeed India', f: ['in', 'on'], w: 'Aggregator. Many duplicate and old posts.', u: 'https://in.indeed.com/Software-Engineer-jobs-in-Remote' },
  { t: 3, k: 'board', n: 'Foundit', f: ['in', 'on'], w: 'Ex Monster India. Mid-senior IT.', u: 'https://www.foundit.in/' },
  { t: 3, k: 'board', n: 'Remote OK', f: ['ww', 'in'], w: 'Worldwide region and an India page.', u: 'https://remoteok.com/remote-jobs-in-india' },
  { t: 3, k: 'board', n: 'Jobgether', f: ['ww', 'in'], w: '"Located in India" and "Open from anywhere" filters.', u: 'https://jobgether.com/remote-jobs/india/software-engineer' },
  { t: 3, k: 'board', n: 'Built In', f: ['in', 'on'], w: 'Remote/hybrid India roles at big tech.', u: 'https://builtin.com/jobs/remote/as/india' },
  { t: 3, k: 'board', n: 'RemoteGig', f: ['ww', 'in'], w: 'Worldwide roles tagged "Open to India".', u: 'https://remotegig.in/remote-jobs/worldwide' },
  { t: 3, k: 'board', n: 'Working Nomads', f: ['ww'], w: '"Remote Anywhere" set.', u: 'https://www.workingnomads.com/' },
  { t: 2, k: 'board', n: 'Equal Opportunity', f: ['ww'], w: 'Focus on EEO-compliant roles.', u: 'https://equalopportunity.monster/' },
  { t: 2, k: 'board', n: 'Code Jobs', f: ['ww', 'in', 'on'], w: 'Developer-focused job board.', u: 'https://codejobs.io/' },
  { t: 2, k: 'vc', n: 'PitchBook', f: ['ww'], w: 'Premium startup job data.', v: 'Paid service.', u: 'https://pitchbook.com/jobs/' },
  { t: 2, k: 'board', n: 'PowerToFly', f: ['ww', 'in'], w: 'Focus on underrepresented groups returning to work.', u: 'https://powertofly.com/jobs' },
  { t: 2, k: 'board', n: 'Women Who Code', f: ['ww', 'in'], w: 'Jobs and events for women in tech.', u: 'https://www.womenwhocode.com/jobs' },
  { t: 2, k: 'alert', n: 'FairHire', f: ['ww', 'in', 'on'], w: 'Blind auditions for tech roles.', v: 'New service in beta.', u: 'https://fairhire.co/' },
  { t: 2, k: 'news', n: 'Crunchbase News', f: ['ww'], w: 'Daily funding and hiring news.', u: 'https://www.crunchbase.com/news' },
  { t: 2, k: 'news', n: 'Business Insider Tech', f: ['ww'], w: 'Tech hiring and startup news.', u: 'https://www.businessinsider.com/tech' },
  { t: 2, k: 'vc', n: 'General Catalyst portfolio', f: ['ww', 'in', 'on'], w: 'GC-backed startup jobs.', v: 'Location and Remote filters.', u: 'https://jobs.generalcatalyst.com' },
  { t: 2, k: 'vc', n: 'Founders Fund portfolio', f: ['ww', 'in', 'on'], w: 'Founders Fund startup jobs.', u: 'https://foundersfund.com/jobs' },
  { t: 2, k: 'board', n: 'Outcareer', f: ['ww', 'in'], w: 'Jobs for LGBTQ+ tech talent.', u: 'https://outcareer.com/jobs' },
  { t: 2, k: 'board', n: 'Interview Query', f: ['in', 'on'], w: 'Practice problems and job listings.', u: 'https://www.interviewquery.com/' },
  { t: 3, k: 'board', n: 'AngelList (AngelList)', f: ['ww', 'in', 'on'], w: 'Startup jobs via Wellfound.', u: 'https://angel.co/jobs' },
  { t: 3, k: 'board', n: 'Wellfound (formerly AngelList)', f: ['in', 'on', 'ww'], w: 'Startups with pay and equity shown.', u: 'https://wellfound.com/' },
  { t: 3, k: 'board', n: 'Jobted', f: ['ww'], w: 'European job board with remote roles.', u: 'https://jobted.com/' },
  { t: 3, k: 'board', n: 'Stack Overflow Jobs (archived)', f: ['ww'], w: 'Historical reference for developer roles.', u: 'https://stackoverflow.com/jobs' },
  { t: 3, k: 'board', n: 'DevTalk', f: ['ww'], w: 'Community-powered job listings.', u: 'https://devtalk.io/jobs' },
  { t: 3, k: 'board', n: 'TechCareers', f: ['ww', 'in'], w: 'Tech job board with remote filters.', u: 'https://techcareers.com/' },
  { t: 3, k: 'board', n: 'Upwork', f: ['ww'], w: 'Contract and freelance roles.', v: 'Paid for connects.', u: 'https://www.upwork.com/' },
  { t: 3, k: 'board', n: 'Toptal', f: ['ww'], w: 'Elite freelance developer roles.', v: 'Screened talent pool.', u: 'https://www.toptal.com/' },
  { t: 3, k: 'board', n: 'IndiaBix', f: ['in', 'on'], w: 'Technical interview questions and some roles.', u: 'https://www.india-bix.com/' },
  { t: 3, k: 'board', n: 'Shine', f: ['in', 'on'], w: 'India job board across sectors.', u: 'https://shine.com/' }
]
