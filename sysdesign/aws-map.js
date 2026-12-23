// 🗺️ AWS map: one shop on AWS, and 11 trips through it that cover most of system design
// (networking, caching, databases, queues, streams, search, scaling, failure, observability).
// Data first (zones, subnets, nodes, firewalls, routes, traces), then the engine that draws and plays it.
// To grow the map: add a node to NODES (x, y, w, h in map pixels, inside its subnet), then use its id
// in a trace step. test/aws-map.test.js checks that every id, rule row and waypoint resolves.
;(function (root) {
'use strict'

const MAP = { W: 1900, H: 930 }

// Background areas, drawn first. k picks the style.
const ZONES = [
  { id: 'inet', x: 10, y: 10, w: 190, h: 900, t: '🌍 Internet', k: 'inet' },
  { id: 'edge', x: 210, y: 10, w: 190, h: 900, t: '🌐 AWS edge · worldwide', k: 'edge' },
  { id: 'region', x: 410, y: 10, w: 1150, h: 900, t: '🏙️ AWS Region ap-south-1 · Mumbai', k: 'region' },
  { id: 'vpc', x: 498, y: 40, w: 762, h: 712, t: '☁️ VPC shopkart-prod · 10.0.0.0/16', k: 'vpc' },
  { id: 'az-a', x: 504, y: 66, w: 750, h: 302, t: 'AZ a · ap-south-1a', k: 'az' },
  { id: 'az-b', x: 504, y: 436, w: 750, h: 310, t: 'AZ b · ap-south-1b', k: 'az' },
  { id: 'svc', x: 1272, y: 40, w: 280, h: 712, t: '🧰 AWS services · outside the VPC', k: 'svc' },
  { id: 'obs', x: 420, y: 768, w: 1132, h: 140, t: '🔭 Observability · CloudWatch + X-Ray', k: 'obs' },
  { id: 'region2', x: 1572, y: 10, w: 316, h: 900, t: '🏙️ Singapore · ap-southeast-1 · standby', k: 'region2' },
]

// Subnets: each has one NACL (its border guard) and one route table (its signpost).
const SUBNETS = {
  'pub-a': { x: 520, y: 76, w: 170, h: 284, t: '🟢 Public a', cidr: '10.0.0.0/24', az: 'a', nacl: 'nacl-pub', rt: 'rt-pub', k: 'pub',
    what: 'The front door of AZ a. Holds the ALB\'s AZ-a node and NAT Gateway a. Public only because its route table sends 0.0.0.0/0 to the Internet Gateway.' },
  'app-a': { x: 700, y: 76, w: 330, h: 284, t: '🔒 App a', cidr: '10.0.10.0/24', az: 'a', nacl: 'nacl-app', rt: 'rt-app-a', k: 'app',
    what: 'The services of AZ a: Order, Payment, Catalog, Realtime and the workers. Nobody on the internet can open a connection in. They call out through NAT a.' },
  'data-a': { x: 1040, y: 76, w: 206, h: 284, t: '🔒 Data a', cidr: '10.0.20.0/24', az: 'a', nacl: 'nacl-data', rt: 'rt-data', k: 'data',
    what: 'Database, cache and search of AZ a. Its route table has no internet line at all: no way in, no way out.' },
  'pub-b': { x: 520, y: 446, w: 170, h: 284, t: '🟢 Public b', cidr: '10.0.1.0/24', az: 'b', nacl: 'nacl-pub', rt: 'rt-pub', k: 'pub',
    what: 'The same front door, copied into AZ b, so one AZ failing doesn\'t close the shop.' },
  'app-b': { x: 700, y: 446, w: 330, h: 284, t: '🔒 App b', cidr: '10.0.11.0/24', az: 'b', nacl: 'nacl-app', rt: 'rt-app-b', k: 'app',
    what: 'The same services, copied into AZ b. Its route table points to NAT b, never to NAT a.' },
  'data-b': { x: 1040, y: 446, w: 206, h: 284, t: '🔒 Data b', cidr: '10.0.21.0/24', az: 'b', nacl: 'nacl-data', rt: 'rt-data', k: 'data',
    what: 'The Aurora reader (the standby writer), the Redis replica and the second OpenSearch node live here.' },
}

// Boxes. k = colour family. sg = its Security Group. in = the subnet it sits in (for NACL/route badges).
// what = inspector text, aws = the service name, ana = the campus analogy used on the whole page.
const NODES = {
  user: { x: 25, y: 58, w: 160, h: 64, t: '📱 Riya\'s phone', s: 'ShopKart app · Mumbai', k: 'ext',
    what: 'Riya\'s phone runs the ShopKart app. It knows only a name: <code>api.shopkart.in</code>.' },
  bad: { x: 25, y: 470, w: 160, h: 64, t: '👾 Attacker', s: 'anyone online', k: 'bad',
    what: 'Anyone on the internet. Plays the 👾 trace.' },
  stripe: { x: 25, y: 760, w: 160, h: 64, t: '💳 Stripe', s: 'api.stripe.com', k: 'ext',
    what: 'A payment company on the public internet. You call it out through NAT; it calls you back with webhooks.' },
  r53: { x: 225, y: 58, w: 160, h: 64, t: '🧭 Route 53', s: 'public DNS', k: 'edge', aws: 'Route 53',
    what: 'AWS\'s DNS. The public hosted zone answers <code>api.shopkart.in</code> with CloudFront (an alias record). A private hosted zone gives names like <code>payment.internal</code> that only the VPC can see.',
    ana: 'The city phone book.' },
  cf: { x: 225, y: 348, w: 160, h: 110, t: '🌐 CloudFront', s: 'WAF + Shield · Mumbai edge', k: 'edge', waf: 'waf', aws: 'CloudFront · AWS WAF · Shield',
    what: 'AWS\'s edge network. Ends TLS close to the user, runs the WAF rules, and Shield soaks up floods. API calls go on to the ALB (POSTs are never cached).',
    ana: 'A kiosk in every neighbourhood, with a bag check at the door.' },
  igw: { x: 436, y: 373, w: 88, h: 60, t: '🚪 IGW', s: 'Internet Gateway', k: 'gw', aws: 'Internet Gateway',
    what: 'The VPC\'s only door to the internet. Swaps a box\'s public IP for its private one, 1:1. Has no rules of its own: the NACLs and Security Groups behind it do the checking.',
    ana: 'The campus main gate.' },
  alb: { x: 540, y: 367, w: 148, h: 72, t: '⚖️ ALB', s: 'a node in each public subnet', k: 'lb', sg: 'sg-alb', in: ['pub-a', 'pub-b'], aws: 'Application Load Balancer',
    what: 'Internet-facing Application Load Balancer, one node per AZ (10.0.0.10, 10.0.1.10). Ends TLS with an ACM certificate, routes by path (<code>/orders</code> → Order, <code>/webhooks/stripe</code> → Payment) and skips targets that fail <code>/health</code>.',
    ana: 'The receptionist who sends each visitor to the right office.' },
  'nat-a': { x: 528, y: 160, w: 154, h: 58, t: '🔁 NAT Gateway a', s: '10.0.0.20 · EIP 3.110.20.5', k: 'gw', in: ['pub-a'], aws: 'NAT Gateway',
    what: 'Lets private boxes in AZ a call out (Stripe) using its Elastic IP. Replies come back; new connections from outside are dropped. Has <b>no Security Group</b>: only the NACL guards it. Billed per hour and per GB.',
    ana: 'Reception running errands for badge-only staff.' },
  'nat-b': { x: 528, y: 530, w: 154, h: 58, t: '🔁 NAT Gateway b', s: '10.0.1.20 · EIP 3.110.20.6', k: 'gw', in: ['pub-b'], aws: 'NAT Gateway',
    what: 'AZ b\'s own NAT. If AZ a dies, AZ b still reaches Stripe through this one.',
    ana: 'The second building\'s own reception.' },
  'pay-a': { x: 710, y: 132, w: 146, h: 58, t: '💳 Payment', s: '10.0.10.40', k: 'app', sg: 'sg-pay', in: ['app-a'], aws: 'ECS Fargate task',
    what: 'Payment service. The only box that holds the Stripe key and talks to Stripe.' },
  'order-a': { x: 872, y: 132, w: 146, h: 58, t: '🛒 Order', s: '10.0.10.23', k: 'app', sg: 'sg-order', in: ['app-a'], aws: 'ECS Fargate task',
    what: 'Order service. Checks the idempotency key, saves the order, asks Payment to charge, publishes <code>OrderPlaced</code>.' },
  'work-a': { x: 710, y: 200, w: 146, h: 58, t: '⚙️ Worker', s: '10.0.10.55', k: 'app', sg: 'sg-work', in: ['app-a'], aws: 'ECS Fargate task',
    what: 'Background worker: pulls jobs from SQS (invoice, email). Nothing calls it, so its Security Group has no inbound rules at all.' },
  'vpce-a': { x: 872, y: 200, w: 146, h: 58, t: '🔌 Endpoints', s: '10.0.10.80', k: 'vpce', sg: 'sg-vpce', in: ['app-a'], aws: 'Interface VPC endpoints (PrivateLink)',
    what: 'Interface endpoints: a private IP in your subnet for SQS and Secrets Manager. With private DNS on, the normal names (<code>sqs.ap-south-1.amazonaws.com</code>) resolve to this IP, so code doesn\'t change. Billed per hour and per GB: cheaper than NAT, and never on the internet.',
    ana: 'An internal phone line to another company\'s office.' },
  'pay-b': { x: 710, y: 502, w: 146, h: 58, t: '💳 Payment', s: '10.0.11.40', k: 'app', sg: 'sg-pay', in: ['app-b'], aws: 'ECS Fargate task',
    what: 'The same Payment service, a second copy in AZ b.' },
  'order-b': { x: 872, y: 502, w: 146, h: 58, t: '🛒 Order', s: '10.0.11.23', k: 'app', sg: 'sg-order', in: ['app-b'], aws: 'ECS Fargate task',
    what: 'The same Order service, a second copy in AZ b.' },
  'work-b': { x: 710, y: 570, w: 146, h: 58, t: '⚙️ Worker', s: '10.0.11.55', k: 'app', sg: 'sg-work', in: ['app-b'], aws: 'ECS Fargate task',
    what: 'The same worker, a second copy in AZ b.' },
  'vpce-b': { x: 872, y: 570, w: 146, h: 58, t: '🔌 Endpoints', s: '10.0.11.80', k: 'vpce', sg: 'sg-vpce', in: ['app-b'], aws: 'Interface VPC endpoints (PrivateLink)',
    what: 'Each endpoint has a private IP in every AZ you pick, so AZ b keeps its own.' },
  'aur-w': { x: 1052, y: 132, w: 182, h: 58, t: '🐘 Aurora writer', s: '10.0.20.10 · :5432', k: 'data', sg: 'sg-db', in: ['data-a'], aws: 'Aurora PostgreSQL',
    what: 'Every write goes here. Aurora\'s storage keeps 6 copies across 3 AZs, so the data survives even when this server doesn\'t.' },
  'redis-a': { x: 1052, y: 200, w: 182, h: 58, t: '⚡ Redis primary', s: '10.0.20.30 · :6379', k: 'data', sg: 'sg-redis', in: ['data-a'], aws: 'ElastiCache for Redis',
    what: 'Idempotency keys and carts. Primary in AZ a, replica in AZ b, automatic failover (Multi-AZ).' },
  'aur-r': { x: 1052, y: 502, w: 182, h: 58, t: '🐘 Aurora reader', s: '10.0.21.10 · standby', k: 'data', sg: 'sg-db', in: ['data-b'], aws: 'Aurora PostgreSQL',
    what: 'Serves reads, and is the standby: if the writer dies, this one is promoted.' },
  'redis-b': { x: 1052, y: 570, w: 182, h: 58, t: '⚡ Redis replica', s: '10.0.21.30', k: 'data', sg: 'sg-redis', in: ['data-b'], aws: 'ElastiCache for Redis',
    what: 'A copy of the primary, a moment behind. Promoted if AZ a fails.' },
  gw: { x: 1150, y: 374, w: 104, h: 58, t: '🛤️ Gateway endpoints', s: 'S3 + DynamoDB: routes', k: 'vpce', aws: 'Gateway VPC endpoint',
    what: 'Not boxes at all: route-table lines, <code>pl-s3 → vpce-s3</code> and <code>pl-ddb → vpce-ddb</code>. Free. Gateway endpoints exist only for S3 and DynamoDB.',
    ana: 'A private corridor to the warehouse next door.' },
  secrets: { x: 1280, y: 76, w: 128, h: 56, t: '🔑 Secrets Manager', s: 'Stripe API key', k: 'svc', aws: 'Secrets Manager',
    what: 'Stores the Stripe key, encrypted with KMS. Only the Payment service\'s IAM role may read it.' },
  sqs: { x: 1280, y: 148, w: 128, h: 56, t: '📨 SQS', s: 'order-jobs queue', k: 'svc', aws: 'SQS',
    what: 'Holds <code>OrderPlaced</code> jobs until a worker finishes them. A message a worker crashes on comes back for another try.' },
  s3: { x: 1416, y: 446, w: 128, h: 56, t: '🪣 S3', s: 'invoices · images · lake', k: 'svc', aws: 'S3',
    what: 'Private buckets: invoice PDFs (downloaded with short-lived pre-signed URLs), product images (served through CloudFront) and the data lake (files from Firehose, queried with Athena).' },
  'cat-a': { x: 872, y: 268, w: 146, h: 58, t: '🛍️ Catalog', s: '10.0.10.61', k: 'app', sg: 'sg-cat', in: ['app-a'], aws: 'ECS Fargate task',
    what: 'Catalog service: product pages and search. Reads through Redis (cache-aside), the Aurora readers and OpenSearch. Checks each request\'s JWT itself.' },
  'rt-a': { x: 710, y: 268, w: 146, h: 58, t: '📡 Realtime', s: '10.0.10.70 · WebSockets', k: 'app', sg: 'sg-rt', in: ['app-a'], aws: 'ECS Fargate task',
    what: 'Holds open WebSocket connections to users\' apps. Subscribes to Redis channels and pushes order updates down the right socket.' },
  'cat-b': { x: 872, y: 638, w: 146, h: 58, t: '🛍️ Catalog', s: '10.0.11.61', k: 'app', sg: 'sg-cat', in: ['app-b'], aws: 'ECS Fargate task',
    what: 'The same Catalog service, a second copy in AZ b.' },
  'rt-b': { x: 710, y: 638, w: 146, h: 58, t: '📡 Realtime', s: '10.0.11.70 · WebSockets', k: 'app', sg: 'sg-rt', in: ['app-b'], aws: 'ECS Fargate task',
    what: 'The same Realtime service in AZ b. A user\'s socket lives on one task in one AZ; Redis pub/sub finds it wherever it is.' },
  'os-a': { x: 1052, y: 268, w: 182, h: 58, t: '🔍 OpenSearch', s: 'data node · AZ a', k: 'data', sg: 'sg-os', in: ['data-a'], aws: 'Amazon OpenSearch Service (VPC domain)',
    what: 'The product search index. Every shard has a primary and a replica in different AZs. Fed from a stream, so it trails the database by a second or two.',
    ana: 'The library\'s card catalogue: look up a word, get the shelves.' },
  'os-b': { x: 1052, y: 638, w: 182, h: 58, t: '🔍 OpenSearch', s: 'data node · AZ b', k: 'data', sg: 'sg-os', in: ['data-b'], aws: 'Amazon OpenSearch Service (VPC domain)',
    what: 'The second data node, holding the other copy of each shard.' },
  cognito: { x: 1416, y: 76, w: 128, h: 56, t: '👤 Cognito', s: 'user pool · sign-in', k: 'svc', aws: 'Amazon Cognito',
    what: 'Signs users in and issues signed JWTs. Services check a token with Cognito\'s public keys (JWKS), cached, so a check needs no network call.',
    ana: 'The badge office: it prints badges, and any door can check one.' },
  dlq: { x: 1416, y: 148, w: 128, h: 56, t: '🪦 Dead letters', s: 'order-jobs-dlq', k: 'svc', aws: 'SQS dead-letter queue',
    what: 'Where a message goes after failing <code>maxReceiveCount</code> times, so one bad message can\'t block the rest. Alarm on it, fix the bug, then redrive.' },
  sns: { x: 1280, y: 220, w: 128, h: 56, t: '📢 SNS', s: 'order-events topic', k: 'svc', aws: 'SNS',
    what: 'A pub/sub topic. One publish, many subscribers: one SQS queue per consumer, so each consumer fails and retries on its own.' },
  ddb: { x: 1280, y: 446, w: 128, h: 56, t: '🗂️ DynamoDB', s: 'stock · global table', k: 'svc', aws: 'DynamoDB',
    what: 'Key-value store for stock counts. Items are spread over partitions by their partition key, and one partition takes about 1,000 writes a second, so hot keys get split. A global table copies it to Singapore.',
    ana: 'Pigeonholes sorted by key.' },
  kinesis: { x: 1280, y: 590, w: 128, h: 56, t: '🌊 Kinesis', s: 'product-events stream', k: 'svc', aws: 'Kinesis Data Streams',
    what: 'An ordered, replayable log split into shards, like Kafka partitions. Records with the same partition key go to the same shard, in order. Kept 24 hours by default, up to 365 days. Amazon MSK is the managed Kafka option.' },
  firehose: { x: 1416, y: 590, w: 128, h: 56, t: '🚚 Firehose', s: 'stream → data lake', k: 'svc', aws: 'Amazon Data Firehose',
    what: 'Reads the stream, batches records into files (e.g. Parquet) and writes them to S3, where Athena can query them with SQL.' },
  'cw-metrics': { x: 450, y: 806, w: 220, h: 60, t: '📊 Metrics + alarms', s: 'CloudWatch', k: 'obs', aws: 'Amazon CloudWatch',
    what: 'Time series for every service: rate, errors, latency percentiles, CPU, queue depth. Alarms watch them and page on-call (through SNS) or drive Auto Scaling.' },
  'cw-logs': { x: 700, y: 806, w: 220, h: 60, t: '📜 Logs', s: 'CloudWatch Logs', k: 'obs', aws: 'CloudWatch Logs',
    what: 'Structured JSON logs from every task, searchable with Logs Insights. The trace id on each line links it to its trace.' },
  xray: { x: 950, y: 806, w: 220, h: 60, t: '🧵 Traces', s: 'AWS X-Ray', k: 'obs', aws: 'AWS X-Ray',
    what: 'Follows one request across services as segments, so you see which hop was slow. OpenTelemetry can send to it too.' },
  asg: { x: 1200, y: 806, w: 220, h: 60, t: '📈 Auto Scaling', s: 'ECS Service Auto Scaling', k: 'obs', aws: 'Application Auto Scaling (ECS)',
    what: 'Adds or removes tasks to keep a metric near its target (target tracking), e.g. CPU at 60% or a queue backlog of 100 jobs per task.' },
  'r2-alb': { x: 1616, y: 60, w: 230, h: 64, t: '⚖️ ALB', s: 'Singapore · standby', k: 'lb', aws: 'Application Load Balancer',
    what: 'The Singapore ALB. Route 53\'s failover record points here when Mumbai\'s health check fails.' },
  'r2-app': { x: 1616, y: 150, w: 230, h: 60, t: '🛒 Services', s: 'small copy · always on', k: 'app', aws: 'ECS Fargate tasks',
    what: 'A scaled-down copy of every service, always running and ready to grow. That\'s what makes it a <b>warm</b> standby.' },
  'r2-aur': { x: 1616, y: 290, w: 230, h: 60, t: '🐘 Aurora secondary', s: 'Global Database · read-only', k: 'data', aws: 'Aurora Global Database',
    what: 'A read-only copy, usually less than a second behind Mumbai. Promoted to writer if Mumbai is lost.' },
  'r2-s3': { x: 1616, y: 446, w: 230, h: 56, t: '🪣 S3 replica', s: 'Cross-Region Replication', k: 'svc', aws: 'S3',
    what: 'A copy of the bucket, filled asynchronously by a replication rule.' },
  'r2-ddb': { x: 1616, y: 516, w: 230, h: 60, t: '🗂️ DynamoDB replica', s: 'global table · writable', k: 'svc', aws: 'DynamoDB global tables',
    what: 'The same table in Singapore, writable at all times. If both regions change one item, the last writer wins.' },
}

// Security Groups: allow-only, and stateful (a reply to a call you made comes back with no rule).
// in rows: [port, from, why]. Sources are other groups, so a new task gets access by joining a group.
const SG = {
  'sg-alb': { on: 'the ALB', in: [['443', 'CloudFront\'s address list (managed prefix list)', 'only CloudFront may reach the ALB']] },
  'sg-order': { on: 'the Order service', in: [['8080', 'sg-alb', 'requests from the ALB']] },
  'sg-pay': { on: 'the Payment service', in: [['8080', 'sg-order', 'charge calls'], ['8080', 'sg-alb', 'Stripe webhooks (/webhooks/stripe)'], ['8080', 'sg-work', 'charge jobs from the order queue']] },
  'sg-work': { on: 'the Worker', in: [] },
  'sg-cat': { on: 'the Catalog service', in: [['8080', 'sg-alb', 'product and search requests']] },
  'sg-rt': { on: 'the Realtime service', in: [['8080', 'sg-alb', 'app WebSockets (the ALB passes them through)']] },
  'sg-db': { on: 'Aurora', in: [['5432', 'sg-order', 'orders'], ['5432', 'sg-pay', 'payments'], ['5432', 'sg-work', 'invoice data, the outbox'], ['5432', 'sg-cat', 'product reads']] },
  'sg-redis': { on: 'Redis', in: [['6379', 'sg-order', 'idempotency keys, carts, rate limits'], ['6379', 'sg-cat', 'the product cache'], ['6379', 'sg-work', 'publish order updates'], ['6379', 'sg-rt', 'subscribe to order updates']] },
  'sg-os': { on: 'OpenSearch', in: [['443', 'sg-cat', 'search queries'], ['443', 'sg-work', 'index updates']] },
  'sg-vpce': { on: 'the Interface endpoints', in: [['443', 'sg-order, sg-pay, sg-work, sg-cat', 'AWS API calls']] },
}

// Network ACLs: one per subnet type. Stateless (replies need their own rule), ordered, first match wins.
// Rows: [rule #, ports, from (in) / to (out), ALLOW|DENY, why]. The last row is always the * deny.
const EPH = 'TCP 1024–65535'
const NACL = {
  'nacl-pub': { on: 'both public subnets',
    in: [[100, 'TCP 443', '0.0.0.0/0', 'ALLOW', 'HTTPS to the ALB; app → NAT calls'], [110, EPH, '0.0.0.0/0', 'ALLOW', 'replies: Stripe → NAT, services → ALB'], ['*', 'all', '0.0.0.0/0', 'DENY', 'everything else']],
    out: [[100, 'TCP 8080', '10.0.0.0/16', 'ALLOW', 'ALB → services'], [110, 'TCP 443', '0.0.0.0/0', 'ALLOW', 'NAT → Stripe'], [120, EPH, '0.0.0.0/0', 'ALLOW', 'replies to users and CloudFront'], ['*', 'all', '0.0.0.0/0', 'DENY', 'everything else']] },
  'nacl-app': { on: 'both app subnets',
    in: [[100, 'TCP 8080', '10.0.0.0/16', 'ALLOW', 'ALB → services, service → service'], [110, EPH, '0.0.0.0/0', 'ALLOW', 'replies: DB, Redis, Stripe via NAT, AWS APIs'], ['*', 'all', '0.0.0.0/0', 'DENY', 'everything else']],
    out: [[100, 'TCP 443', '0.0.0.0/0', 'ALLOW', 'Stripe via NAT, S3, AWS APIs'], [110, 'TCP 5432, 6379', '10.0.20.0/23', 'ALLOW', 'to the database and cache'], [120, EPH, '10.0.0.0/16', 'ALLOW', 'replies to the ALB'], [130, 'TCP 8080', '10.0.0.0/16', 'ALLOW', 'service → service in the other AZ'], ['*', 'all', '0.0.0.0/0', 'DENY', 'everything else']] },
  'nacl-data': { on: 'both data subnets',
    in: [[100, 'TCP 443, 5432, 6379', '10.0.10.0/23', 'ALLOW', 'only the two app subnets'], ['*', 'all', '0.0.0.0/0', 'DENY', 'everything else, e.g. the public subnets']],
    out: [[100, EPH, '10.0.10.0/23', 'ALLOW', 'replies to the app subnets'], ['*', 'all', '0.0.0.0/0', 'DENY', 'everything else']] },
}

// Route tables: the most specific matching line wins. Rows: [destination, target].
const RT = {
  'rt-pub': { on: 'both public subnets', rows: [['10.0.0.0/16', 'local (inside the VPC)'], ['0.0.0.0/0', '🚪 igw · Internet Gateway']] },
  'rt-app-a': { on: 'app subnet a', rows: [['10.0.0.0/16', 'local (inside the VPC)'], ['pl-s3 (S3\'s address list)', '🛤️ vpce-s3 · Gateway endpoint'], ['pl-ddb (DynamoDB\'s address list)', '🛤️ vpce-ddb · Gateway endpoint'], ['0.0.0.0/0', '🔁 nat-a · NAT Gateway in AZ a']] },
  'rt-app-b': { on: 'app subnet b', rows: [['10.0.0.0/16', 'local (inside the VPC)'], ['pl-s3 (S3\'s address list)', '🛤️ vpce-s3 · Gateway endpoint'], ['pl-ddb (DynamoDB\'s address list)', '🛤️ vpce-ddb · Gateway endpoint'], ['0.0.0.0/0', '🔁 nat-b · NAT Gateway in AZ b']] },
  'rt-data': { on: 'both data subnets', rows: [['10.0.0.0/16', 'local (inside the VPC)']], note: 'No 0.0.0.0/0 line: nothing here can reach the internet, and nothing on the internet has a road in.' },
}

// AWS WAF on CloudFront: rules in order, first match wins. Rows: [rule, matches, action].
const WAF = {
  waf: { on: 'CloudFront', rows: [['Rate limit', 'over 1,000 requests in 5 min from one IP', 'BLOCK'], ['AWS managed: SQL injection', '<code>\' OR 1=1 --</code> and friends', 'BLOCK'], ['AWS managed: known bad inputs', 'e.g. Log4j probes', 'BLOCK'], ['Default', 'everything else', 'ALLOW']] },
}

// Traces. A step: p = path (node ids, or [x, y] waypoints that keep lines off other boxes) or at = one node,
// m = the message on the packet, k = colour (dns, in, out, rep, async, bad), back = a reply (dashed),
// pk = the packet's addresses on this hop, x = blocked at the last box, c = checks [kind, id, dir/row, row, 'x'], dead = boxes that are down from now on,
// ren = new title + sub line for a box from now on, cap = the caption (headline first).
const V = { // waypoints: the lanes between boxes. x 864 = between the app columns, 1035 = app | data, 1266 = VPC | services, y 403 = between the AZs
  uDown: [205, 90], uIn: [205, 403], over1: [205, 502], over2: [420, 502], top1: [105, 36], top2: [1556, 36], top2b: [1556, 104],
  albUp: [864, 403], aUp: [864, 161], bUp: [864, 531], cUp: [864, 297], cUpB: [864, 667], wGap: [864, 229], wbGap: [864, 599], gapLow: [864, 760],
  aGap: [783, 195], aGapR: [1035, 195], aRow2: [783, 263], aRow2R: [1035, 263], bTop: [783, 403], bRow: [783, 633], bRowR: [1035, 633],
  dA: [1035, 161], wrA: [1035, 161], dGap: [1035, 195], vR: [1035, 229], cR: [1035, 297], vLow: [1035, 340], bTopR: [1035, 403], rdB: [1035, 531], vRb: [1035, 599], vLowB: [1035, 710], dLow: [1035, 760],
  svc: [1266, 195], toSecrets: [1266, 104], toSqs: [1266, 176], toSns: [1266, 248], svcLow: [1266, 340], toKin: [1266, 618], svcLowB: [1266, 710],
  awR: [1240, 161], awRd: [1240, 320], osA: [1240, 297], osB: [1240, 667], ddbLow: [1344, 546],
  cfR: [405, 403], cfTop: [405, 36], r2Top: [1731, 36], r2R: [1868, 180], r2Rd: [1868, 546],
  lane1: [205, 120], lane2: [205, 920], lane3: [1556, 920], lane4: [1556, 474], cfDown: [305, 920],
  mTop: [560, 760], lTop: [810, 760], xTop: [1060, 760], asgUp: [1310, 760], obsLow: [560, 884], obsLowR: [1310, 884],
}
const TO_SVC = [V.vR, V.dGap, V.svc] // from an AZ-a endpoint out to the services column
const FROM_SVC = [V.svc, V.dGap, V.vR]
const AZ_A = ['nat-a', 'pay-a', 'order-a', 'work-a', 'vpce-a', 'cat-a', 'rt-a', 'aur-w', 'redis-a', 'os-a']
// Every box in the Mumbai region: the 🌏 trip turns them all off
const MUMBAI = Object.keys(NODES).filter(id => !/^(user|bad|stripe|r53|cf|r2-)/.test(id))

const TRACES = [
  { id: 'order', t: '🛒 Place an order', intro: '🛒 <b>Riya taps "Pay ₹2,499".</b> The app sends <code>POST /orders</code> with an <code>Idempotency-Key</code>, so a retry can never charge her twice. Follow it through every AWS box: press ▶️ or Next.',
    steps: [
      { p: ['user', 'r53'], m: 'api.shopkart.in?', k: 'dns', cap: '🧭 <b>DNS first.</b> The phone asks Route 53 for <code>api.shopkart.in</code>.' },
      { p: ['r53', 'user'], back: 1, m: '→ CloudFront', k: 'dns', cap: '🧭 <b>Route 53 answers: "CloudFront"</b> (an alias record). CloudFront\'s own DNS then hands out the edge nearest to Riya: Mumbai. No VPC involved yet.' },
      { pk: 'Riya 203.0.113.7:52811 → CloudFront edge :443', p: ['user', V.uDown, V.uIn, 'cf'], m: 'POST /orders 🔒', k: 'in', c: [['waf', 'waf', 3]], cap: '🛡️ <b>The edge checks first.</b> TLS ends at the Mumbai edge, close to Riya, so the handshake is short. AWS WAF runs its rules in order; none match, so the default ALLOW wins ✅. Shield would soak up a flood.' },
      { pk: 'CloudFront\'s IP → ALB\'s public IP 203.0.113.80:443 · the IGW swaps it for 10.0.0.10', p: ['cf', 'igw', 'alb'], m: 'POST /orders', k: 'in', c: [['nacl', 'nacl-pub', 'in', 0], ['sg', 'sg-alb', 'in', 0]], cap: '🚪 <b>In through the only door.</b> CloudFront opens its own HTTPS connection to its origin, the ALB. The Internet Gateway swaps the ALB\'s public IP for its private one. Two checks: the public NACL (443 in ✅) and the ALB\'s Security Group (443 <b>from CloudFront only</b> ✅).' },
      { at: 'alb', m: '/orders* → Order', k: 'in', cap: '⚖️ <b>The ALB picks a healthy server.</b> Listener rule <code>/orders*</code> → the Order service\'s target group. It skips any task failing <code>/health</code>, and adds two headers: <code>X-Forwarded-For</code> (Riya\'s IP) and <code>X-Amzn-Trace-Id</code>, which every service logs, so one id finds this request in every log.' },
      { pk: '10.0.0.10 (the ALB, not Riya!) → 10.0.10.23:8080 · Riya\'s IP rides in X-Forwarded-For', p: ['alb', V.albUp, V.aUp, 'order-a'], m: '→ 10.0.10.23:8080', k: 'in', c: [['rt', 'rt-pub', 0], ['nacl', 'nacl-pub', 'out', 0], ['nacl', 'nacl-app', 'in', 0], ['sg', 'sg-order', 'in', 0]], cap: '🛒 <b>Into the private subnet.</b> The route is <code>local</code>: inside the VPC. Leaving the public subnet, NACL out ✅. Entering the app subnet, NACL in ✅. The Order service\'s Security Group allows 8080 <b>only from the ALB\'s group</b> ✅.' },
      { p: ['order-a', V.dA, V.vR, 'redis-a'], m: 'SET idem:key NX', k: 'in', c: [['nacl', 'nacl-app', 'out', 1], ['nacl', 'nacl-data', 'in', 0], ['sg', 'sg-redis', 'in', 0]], cap: '🔑 <b>"Have I seen this request before?"</b> Store the Idempotency-Key only if it\'s new (<code>SET … NX</code>). It\'s new ✅, so carry on. A retry with the same key would get the first answer back.' },
      { p: ['order-a', 'aur-w'], m: 'INSERT order PENDING', k: 'in', c: [['nacl', 'nacl-data', 'in', 0], ['sg', 'sg-db', 'in', 0]], cap: '🐘 <b>Save the order before charging.</b> One transaction: order <code>PENDING</code> + reserve the stock. Writes always go to the Aurora <b>writer</b>. The key is also a unique index here: a second guard if Redis forgets.' },
      { p: ['order-a', 'pay-a'], m: 'POST /charge', k: 'in', c: [['sg', 'sg-pay', 'in', 0]], cap: '💳 <b>Ask Payment to charge.</b> The name <code>payment.internal</code> comes from a Route 53 private zone. Same subnet, so <b>no NACL check</b>: a NACL guards only the subnet\'s border. The Security Group still checks: 8080 from the Order group ✅.' },
      { p: ['pay-a', 'vpce-a', ...TO_SVC, V.toSecrets, 'secrets'], m: 'GetSecretValue', k: 'in', c: [['rt', 'rt-app-a', 0], ['sg', 'sg-vpce', 'in', 0]], cap: '🔑 <b>Fetch the Stripe key, privately.</b> The Secrets Manager name resolves to the Interface endpoint\'s private IP, so the route is <code>local</code>: no NAT, no internet. The key stays cached in memory after this.' },
      { pk: '10.0.10.40:51514 → Stripe 198.51.100.20:443', p: ['pay-a', 'nat-a'], m: 'POST api.stripe.com', k: 'out', c: [['rt', 'rt-app-a', 3], ['nacl', 'nacl-app', 'out', 0], ['nacl', 'nacl-pub', 'in', 0]], cap: '🛣️ <b>Out to Stripe: the route table decides.</b> Stripe\'s IP isn\'t local and isn\'t S3, so only <code>0.0.0.0/0 → nat-a</code> matches: the NAT Gateway <b>in the same AZ</b>. Payment passes the order id as Stripe\'s Idempotency-Key, so a retry never charges twice.' },
      { pk: '3.110.20.5:40022 → 198.51.100.20:443 · NAT notes: 40022 = 10.0.10.40:51514', at: 'nat-a', m: '10.0.10.40 → 3.110.20.5', k: 'out', cap: '🔁 <b>NAT swaps the address.</b> Source <code>10.0.10.40:51514</code> becomes the Elastic IP <code>3.110.20.5</code> with a new port. A NAT Gateway has no Security Group: only the NACL guards it. Partners can allow-list this fixed IP.' },
      { p: ['nat-a', 'igw', 'stripe'], m: 'HTTPS → Stripe', k: 'out', c: [['rt', 'rt-pub', 1], ['nacl', 'nacl-pub', 'out', 1]], cap: '🚪 <b>Out through the same door.</b> The public route table sends <code>0.0.0.0/0 → igw</code>. Stripe sees <code>3.110.20.5</code>, never a private IP. ⏱️ Usually the slowest hop: a real trip over the internet to another company.' },
      { pk: '198.51.100.20:443 → 3.110.20.5:40022 → NAT looks it up → 10.0.10.40:51514', p: ['stripe', 'igw', 'nat-a', 'pay-a'], back: 1, m: '200 succeeded', k: 'rep', c: [['nacl', 'nacl-pub', 'in', 1], ['nacl', 'nacl-pub', 'out', 2], ['nacl', 'nacl-app', 'in', 1], ['sg', 'sg-pay', 'reply']], cap: '↩️ <b>The reply: where NACL and Security Group differ.</b> NACLs <b>forget</b> connections, so their 1024–65535 rules must let the reply in and out again ❗ Without it, Stripe charges the card and the answer dies on the way back. The Security Group <b>remembers</b> the call went out, so the reply walks in with no rule.' },
      { p: ['pay-a', V.aGap, V.aGapR, 'aur-w'], m: 'INSERT payment', k: 'in', c: [['sg', 'sg-db', 'in', 1]], cap: '🐘 <b>Record the payment</b> with Stripe\'s charge id, then answer the Order service: "paid".' },
      { p: ['order-a', 'aur-w'], m: 'UPDATE order PAID', k: 'in', c: [['sg', 'sg-db', 'in', 0]], cap: '📝 <b>Order → PAID.</b> In the same transaction, write an <b>outbox</b> row "OrderPlaced", so the event can\'t be lost if the next step fails.' },
      { p: ['order-a', 'vpce-a', ...TO_SVC, V.toSqs, 'sqs'], m: 'OrderPlaced', k: 'async', c: [['sg', 'sg-vpce', 'in', 0]], cap: '📨 <b>Hand off the slow work.</b> Publish <code>OrderPlaced</code> to SQS, through the endpoint again. Email, invoice and warehouse happen later, so Riya doesn\'t wait for them.' },
      { p: ['order-a', V.aUp, V.albUp, 'alb', 'igw', 'cf', V.uIn, V.uDown, 'user'], back: 1, m: '201 Created', k: 'rep', c: [['nacl', 'nacl-app', 'out', 2], ['nacl', 'nacl-pub', 'in', 1], ['nacl', 'nacl-pub', 'out', 2], ['sg', 'sg-order', 'reply']], cap: '✅ <b>201 Created, back the same way.</b> Order → ALB → Internet Gateway → CloudFront → phone. Every Security Group lets replies out by itself; every NACL needed its 1024–65535 rule.' },
      { end: 1, cap: '🧾 <b>One tap, four kinds of check.</b> 🛡️ WAF at the edge. 🛣️ Route tables pick each road. 🚧 NACLs guard each subnet\'s border and need reply rules. 🔐 Security Groups guard each box and remember replies. The database never had a road to the internet at all.' },
    ] },
  { id: 'browse', t: '📖 Browse a product', intro: '📖 <b>Riya opens the app and looks at a pair of shoes.</b> A shop serves far more reads than writes, so this trip is about making reads cheap: the CDN, the cache, read replicas.',
    steps: [
      { p: ['user', V.top1, V.top2, V.top2b, 'cognito'], m: 'sign in', k: 'in', cap: '👤 <b>Sign in once.</b> The app signs Riya in with Amazon Cognito (a user pool). Cognito checks her password and returns signed tokens: a short-lived <b>JWT</b> access token (1 hour by default) and a long-lived refresh token.' },
      { p: ['cognito', V.top2b, V.top2, V.top1, 'user'], back: 1, m: 'JWT ✍️', k: 'rep', cap: '🎫 <b>A JWT is a signed note:</b> "user 81, expires 10:42", signed with Cognito\'s private key. Any service can check it with Cognito\'s public keys (JWKS) without calling anyone. So services stay <b>stateless</b>: no session table, and any server can take any request.' },
      { p: ['user', V.uDown, V.uIn, 'cf'], m: 'GET shoe.jpg', k: 'in', cap: '🌐 <b>Images come from the edge.</b> Product photos and app files are static, so CloudFront caches them at the Mumbai edge. This one is a <b>cache hit</b>: answered in a few milliseconds, and your servers never see it.' },
      { p: ['cf', V.cfDown, V.lane3, V.lane4, 's3'], m: 'MISS → S3', k: 'in', cap: '🪣 <b>A miss goes to the origin.</b> A new photo isn\'t cached yet, so CloudFront fetches it from the private S3 bucket (Origin Access Control: only CloudFront may read it) and keeps it for its TTL (<code>Cache-Control: max-age</code>). To change a cached file, give it a new name (<code>shoe.v2.jpg</code>) rather than waiting for the TTL.' },
      { p: ['cf', 'igw', 'alb'], m: 'GET /products/42', k: 'in', c: [['nacl', 'nacl-pub', 'in', 0], ['sg', 'sg-alb', 'in', 0]], cap: '⚖️ <b>The API call goes on to the ALB.</b> Prices and stock change often, so this answer isn\'t cached at the edge. The ALB works at <b>Layer 7</b>: it reads the path and sends <code>/products/*</code> to the Catalog service.' },
      { p: ['alb', V.albUp, V.cUp, 'cat-a'], m: '→ Catalog', k: 'in', c: [['nacl', 'nacl-pub', 'out', 0], ['nacl', 'nacl-app', 'in', 0], ['sg', 'sg-cat', 'in', 0]], cap: '🎫 <b>Catalog checks the JWT itself:</b> signature, expiry, audience. Microseconds of CPU, no database trip. Every service checks the token; none trusts the network alone.' },
      { p: ['cat-a', V.cR, V.vR, 'redis-a'], m: 'GET product:42', k: 'in', c: [['nacl', 'nacl-app', 'out', 1], ['nacl', 'nacl-data', 'in', 0], ['sg', 'sg-redis', 'in', 1]], cap: '⚡ <b>Cache-aside, step 1: ask Redis.</b> <code>GET product:42</code> → nothing: a <b>miss</b>. The app owns the logic: look in the cache first, and go to the database only on a miss.' },
      { p: ['cat-a', V.cR, V.rdB, 'aur-r'], m: 'SELECT … (reader)', k: 'in', c: [['nacl', 'nacl-app', 'out', 1], ['nacl', 'nacl-data', 'in', 0], ['sg', 'sg-db', 'in', 3]], cap: '🐘 <b>The miss reads a replica, not the writer.</b> Catalog uses the Aurora <b>reader endpoint</b>, which spreads reads over the replicas. Add replicas (up to 15) to scale reads and leave the writer for writes. This one is in AZ b, so the hop crosses AZs.' },
      { p: ['cat-a', V.cR, V.vR, 'redis-a'], m: 'SET product:42 EX 300', k: 'in', c: [['sg', 'sg-redis', 'in', 1]], cap: '📝 <b>Cache-aside, step 2: fill the cache</b> with a TTL (5 minutes). The next 10,000 views of this shoe are Redis hits, under a millisecond each, and the database never hears about them.' },
      { p: ['cat-a', V.cUp, V.albUp, 'alb', 'igw', 'cf', V.uIn, V.uDown, 'user'], back: 1, m: '200 OK', k: 'rep', c: [['sg', 'sg-cat', 'reply']], cap: '✅ <b>The product page arrives.</b> From now on, most requests stop at the edge (images) or at Redis (product data).' },
      { at: 'aur-w', m: 'UPDATE price', k: 'in', cap: '✏️ <b>The seller changes the price.</b> The write goes to the Aurora writer, then Catalog <b>deletes</b> <code>product:42</code> from Redis and the next read refills it. Deleting is safer than writing the new value: two racing updates can leave the older price in the cache.' },
      { at: 'aur-r', m: '⏱️ replica lag', k: 'out', cap: '⏱️ <b>Replica lag.</b> Aurora readers usually trail the writer by well under 100 ms, but never zero. If the seller reloads at once and hits a reader, they can see the old price. Fix: <b>read-your-writes</b>. Send a user\'s reads to the writer for a few seconds after they write.' },
      { at: 'redis-a', m: '🔥 hot key', k: 'bad', cap: '🔥 <b>A shoe goes viral.</b> Its key expires and 5,000 requests miss at the same moment, all hitting the database: a <b>cache stampede</b>. Fixes: let one request rebuild the key while the rest wait (a lock with <code>SET NX</code>), add random jitter to TTLs, or serve the old value while one request refreshes it. For one very hot key, add Redis read replicas or a small in-process cache.' },
      { end: 1, cap: '🧠 <b>The read path, outside in:</b> the CDN for static files → cache-aside in Redis with TTLs → read replicas for misses → the writer only for writes. Each layer trades a little freshness for a lot of speed.' },
    ] },
  { id: 'search', t: '🔍 Search', intro: '🔍 <b>Riya types "red running shoes".</b> SQL <code>LIKE \'%red%\'</code> scans every row and can\'t rank results. Search gets its own engine, OpenSearch, kept in sync with the database through a stream.',
    steps: [
      { p: ['cat-a', 'vpce-a', V.vR, V.vLow, V.svcLow, V.toKin, 'kinesis'], m: 'ProductUpdated', k: 'async', c: [['sg', 'sg-vpce', 'in', 0]], cap: '🌊 <b>Every product change becomes an event.</b> When a seller saves, Catalog writes the row and an outbox row in one transaction, and a relay sends <code>ProductUpdated</code> to Kinesis Data Streams through the endpoint. The partition key is the product id.' },
      { at: 'kinesis', m: 'shard = hash(productId)', k: 'async', cap: '🧩 <b>Partitions give order.</b> Kinesis hashes the key to pick a shard, just like a Kafka partition. All events for product 42 land in one shard, in order, so the index can\'t apply ₹2,999 and then an older ₹2,499. Records stay 24 hours by default (up to 365 days), so a new consumer can <b>replay</b> from the start.' },
      { p: ['kinesis', V.toKin, V.svcLowB, V.vLowB, V.vRb, 'vpce-b', 'work-b'], back: 1, m: 'GetRecords', k: 'async', c: [['sg', 'sg-work', 'reply']], cap: '⚙️ <b>The indexer reads the shard.</b> One worker reads each shard at a time and saves its position, a <b>checkpoint</b>. If it crashes, the next worker starts from the checkpoint, so a few records can arrive twice.' },
      { p: ['work-b', V.bRow, V.bRowR, 'os-b'], m: 'index doc 42 · v7', k: 'in', c: [['nacl', 'nacl-app', 'out', 0], ['nacl', 'nacl-data', 'in', 0], ['sg', 'sg-os', 'in', 1]], cap: '🔍 <b>Upsert the search document</b> with the event\'s version number. OpenSearch rejects a version older than the one it holds, so a replayed or duplicate event changes nothing: an <b>idempotent</b> consumer.' },
      { p: ['os-b', V.osB, V.osA, 'os-a'], m: 'replica shard', k: 'async', cap: '📚 <b>Each shard has a replica in the other AZ</b>, so losing an AZ loses no index. Inside, the index is <b>inverted</b>: each word points to the products that contain it ("red" → 42, 77, 913), the way a book\'s index points to pages.' },
      { p: ['user', V.uDown, V.uIn, 'cf', 'igw', 'alb', V.albUp, V.cUpB, 'cat-b'], m: 'GET /search?q=red+running+shoes', k: 'in', c: [['sg', 'sg-cat', 'in', 0]], cap: '🔎 <b>Riya searches.</b> Same front door; the ALB sends <code>/search</code> to Catalog, this time in AZ b.' },
      { p: ['cat-b', 'os-b'], m: 'match + rank', k: 'in', c: [['nacl', 'nacl-app', 'out', 0], ['nacl', 'nacl-data', 'in', 0], ['sg', 'sg-os', 'in', 0]], cap: '🏆 <b>OpenSearch looks up each word</b> in the inverted index, combines the lists, applies filters (size, price) and ranks with BM25: rare words and short fields score higher. Milliseconds, even over millions of products.' },
      { p: ['kinesis', 'firehose', 's3'], m: 'batch → Parquet', k: 'async', cap: '🏞️ <b>The same stream feeds analytics.</b> Amazon Data Firehose reads it too, batches records into files and writes them to S3: a <b>data lake</b> you query with Athena. One stream, many independent consumers, each at its own pace.' },
      { end: 1, cap: '🧠 <b>Search is eventually consistent.</b> The database is the source of truth, and the index catches up a second or two later (OpenSearch makes new documents searchable after a refresh, every 1 s by default). Search may show an old price; checkout always re-reads the price from the database.' },
    ] },
  { id: 'sale', t: '⚡ Flash sale', intro: '⚡ <b>12:00, flash sale: 500 pairs at half price, and 50,000 people tap Buy in the same second.</b> Every weak spot shows at once. Watch each layer take its share.',
    steps: [
      { p: ['user', V.uDown, V.uIn, 'cf'], m: '50,000 taps/s', k: 'in', c: [['waf', 'waf', 3]], cap: '🌊 <b>The edge takes the first hit.</b> WAF\'s rate rule stops bots hammering from one IP; real shoppers pass. CloudFront and the ALB scale by themselves, but for a sale you know about, get capacity ready before 12:00, not at 12:00.' },
      { p: ['cf', 'igw', 'alb', V.albUp, V.aUp, 'order-a'], m: 'POST /orders', k: 'in', c: [['sg', 'sg-order', 'in', 0]], cap: '🛒 <b>Into the Order service</b>, which is <b>stateless</b>: nothing about a user lives in one task\'s memory, so any task can take any request, and more tasks means more capacity.' },
      { p: ['order-a', V.dA, V.vR, 'redis-a'], m: 'INCR rl:user81', k: 'in', c: [['sg', 'sg-redis', 'in', 0]], cap: '🚦 <b>A per-user rate limit in Redis.</b> A token bucket per user, updated atomically in one Lua script. Over the limit → <code>429 Too Many Requests</code> with <code>Retry-After</code>. The counter lives in Redis, not in a task, so the limit holds across all tasks.' },
      { p: ['order-a', V.dA, V.bTopR, 'gw', 'ddb'], m: 'stock − 1 IF stock > 0', k: 'in', c: [['rt', 'rt-app-a', 2]], cap: '🗂️ <b>No overselling: one atomic, conditional write.</b> DynamoDB <code>UpdateItem</code> subtracts 1 <b>only if</b> stock > 0. Thousands race, the item takes them one at a time, and buyer 501 gets <code>ConditionalCheckFailed</code> → "sold out". No read-then-write gap and no lock to hold. The call takes the free DynamoDB Gateway endpoint.' },
      { at: 'ddb', m: '🔥 hot partition', k: 'bad', cap: '🔥 <b>A hot partition.</b> DynamoDB spreads items over partitions by their key, and one partition takes about 1,000 writes a second at most. Every buyer hits the same item, <code>sku#42</code>. Fix: <b>write sharding</b>. Split it into 10 counters, <code>sku#42#0</code> to <code>#9</code>, with 50 pairs each, and send each buyer to a random one.' },
      { p: ['order-a', 'vpce-a', ...TO_SVC, V.toSqs, 'sqs'], m: 'enqueue order', k: 'async', c: [['sg', 'sg-vpce', 'in', 0]], cap: '📨 <b>Take the order now, do the slow work later.</b> With the pair reserved, the order goes onto an SQS queue. Aurora and Stripe can\'t take 50,000 orders a second; workers drain the queue at the pace they can. This is <b>load levelling</b>.' },
      { p: ['order-a', V.aUp, V.albUp, 'alb', 'igw', 'cf', V.uIn, V.uDown, 'user'], back: 1, m: '202 Accepted', k: 'rep', c: [['sg', 'sg-order', 'reply']], cap: '⏳ <b>202 Accepted, not 201.</b> Riya sees "order received, #8813" at once, and the app shows the result when it\'s ready (polling, or a push like in the 📢 trip).' },
      { p: ['cw-metrics', V.obsLow, V.obsLowR, 'asg'], m: 'backlog per task > 100', k: 'out', cap: '📈 <b>Auto Scaling reacts.</b> CloudWatch sees CPU and the queue backlog per worker pass their targets (target tracking), and ECS Service Auto Scaling adds tasks in both AZs. New tasks take a minute or two to start, which is why the queue absorbs the first wave.' },
      { p: ['asg', V.asgUp, V.gapLow, V.wbGap, 'work-b'], m: '+6 workers', k: 'out', cap: '🆕 <b>More workers join</b> and the backlog falls. They pull from the same queue, so nothing needs rewiring: the queue is the buffer between a spiky producer and steady consumers.' },
      { p: ['sqs', V.toSqs, ...FROM_SVC, 'vpce-a', 'work-a'], back: 1, m: 'order #8813', k: 'async', c: [['sg', 'sg-work', 'reply']], cap: '📬 <b>A worker takes order #8813.</b> SQS hides it from other workers for the <b>visibility timeout</b>. If this worker dies before deleting it, the message comes back for another try: <b>at-least-once</b> delivery.' },
      { p: ['work-a', 'pay-a'], m: 'charge', k: 'in', c: [['sg', 'sg-pay', 'in', 2]], cap: '💳 <b>The worker asks Payment to charge</b>, with the order id as the idempotency key, so a retry can never charge twice.' },
      { p: ['pay-a', 'nat-a'], m: 'timeout ⏱️', k: 'bad', cap: '⏱️ <b>Stripe is slow today.</b> Payment gives each call a short timeout and retries with <b>exponential backoff + jitter</b> (about 100 ms, 200 ms, 400 ms, each randomised), so retries don\'t all land at the same instant. After many failures in a row, a <b>circuit breaker</b> opens: calls fail fast for a while instead of piling up.' },
      { p: ['work-a', V.wGap, V.albUp, 'gw', 'ddb'], m: 'stock + 1 (undo)', k: 'in', c: [['rt', 'rt-app-a', 2]], cap: '↩️ <b>The card is declined: undo, step by step.</b> No transaction spans DynamoDB, Aurora and Stripe, so the order runs as a <b>saga</b>: every step has an undo. Mark the order FAILED, then give the pair back (stock + 1) so someone else can buy it.' },
      { end: 1, cap: '🧠 <b>Surviving a spike:</b> stop abuse at the edge, rate-limit per user, make the scarce thing an atomic conditional write, split hot keys, queue the slow work (202), scale on backlog, and retry with backoff and jitter behind a circuit breaker.' },
    ] },
  { id: 'events', t: '📢 Events + live updates', intro: '📢 <b>Order #8812 is paid. Now five things must happen:</b> an invoice, an email, the warehouse, analytics, and a live "Paid ✅" on Riya\'s screen. None of them may slow checkout down, and none may be lost.',
    steps: [
      { at: 'aur-w', m: 'outbox row', k: 'async', cap: '📦 <b>The outbox.</b> The order update and an <code>outbox</code> row "OrderPaid" were written in one database transaction, so both exist or neither does. This avoids a <b>dual write</b>: saving to the database, then publishing to a queue, and crashing in between.' },
      { p: ['work-a', V.aGap, V.aGapR, 'aur-w'], m: 'read new outbox rows', k: 'async', c: [['sg', 'sg-db', 'in', 2]], cap: '🔁 <b>A relay reads the outbox</b> (by polling, or by change data capture from the database log), publishes each row, then marks it sent. A crash between those two steps means a row can be published twice, so every consumer must handle duplicates.' },
      { p: ['work-a', 'vpce-a', ...TO_SVC, V.toSns, 'sns'], m: 'Publish OrderPaid', k: 'async', c: [['sg', 'sg-vpce', 'in', 0]], cap: '📢 <b>Publish once, to an SNS topic.</b> The publisher doesn\'t know who listens: that\'s <b>pub/sub</b>. Adding the warehouse later means a new subscription, not a change to the Order code.' },
      { p: ['sns', 'sqs'], m: 'fan-out', k: 'async', cap: '🌿 <b>Fan-out: SNS → one SQS queue per consumer</b> (invoice, email, warehouse; one queue is drawn here). Each queue keeps its own copy, so a slow email service never delays invoices.' },
      { p: ['sqs', V.toSqs, ...FROM_SVC, 'vpce-a', 'work-a'], back: 1, m: 'invoice job', k: 'async', c: [['sg', 'sg-work', 'reply']], cap: '📬 <b>The invoice worker takes the job.</b> Before the work, it checks the event id against a table of processed ids (a unique key). A second copy of the same event finds its id there and is skipped: an <b>idempotent consumer</b>.' },
      { p: ['sqs', 'dlq'], m: '5th failure → DLQ', k: 'bad', cap: '🪦 <b>A poison message.</b> One job always crashes the worker, say because of bad data. After 5 tries (the queue\'s <code>maxReceiveCount</code>), SQS moves it to a <b>dead-letter queue</b>, so it stops eating retries. An alarm on the DLQ tells a person to look.' },
      { p: ['work-a', V.aRow2, V.aRow2R, 'redis-a'], m: 'PUBLISH order:8812', k: 'async', c: [['sg', 'sg-redis', 'in', 2]], cap: '📡 <b>Now the live update.</b> Riya\'s app keeps a WebSocket open to one Realtime task, but which one? The worker doesn\'t need to know: it <b>publishes</b> to the Redis channel <code>order:8812</code>, and whichever task holds her socket receives it.' },
      { p: ['redis-a', V.aRow2R, V.aRow2, 'rt-a'], m: '→ subscriber', k: 'async', cap: '📨 <b>Redis pub/sub delivers it</b> to the Realtime task that subscribed for Riya. It\'s fire-and-forget: if no one is subscribed, the message is gone. So the app also re-reads the order whenever it reconnects.' },
      { p: ['rt-a', V.cUp, V.albUp, 'alb', 'igw', 'cf', V.uIn, V.uDown, 'user'], back: 1, m: 'Paid ✅ (WebSocket)', k: 'rep', c: [['sg', 'sg-rt', 'reply']], cap: '⚡ <b>Pushed down the open WebSocket</b> (CloudFront and the ALB both carry WebSockets). No polling every second. For one-way updates, <b>Server-Sent Events</b> work too, and long polling is the fallback.' },
      { end: 1, cap: '🧠 <b>Async work, done safely:</b> an outbox (no dual writes) → pub/sub fan-out → one queue per consumer → at-least-once delivery with idempotent consumers → a DLQ for poison messages → pub/sub again to reach the right WebSocket.' },
    ] },
  { id: 'hook', t: '🔔 Stripe calls back', intro: '🔔 <b>Stripe confirms the payment by calling you:</b> <code>POST /webhooks/stripe</code>. The Payment service has no public IP. So how does a call from the internet reach it?',
    steps: [
      { p: ['stripe', 'cf'], m: 'POST /webhooks/stripe', k: 'in', c: [['waf', 'waf', 3]], cap: '🌐 <b>Same front door as users.</b> Stripe resolves <code>api.shopkart.in</code> and lands on CloudFront. WAF checks it like any request ✅.' },
      { p: ['cf', 'igw', 'alb'], m: 'POST', k: 'in', c: [['nacl', 'nacl-pub', 'in', 0], ['sg', 'sg-alb', 'in', 0]], cap: '🚪 <b>Through the Internet Gateway to the ALB</b>: 443, from CloudFront only ✅.' },
      { at: 'alb', m: '/webhooks/stripe → Payment', k: 'in', cap: '⚖️ <b>A second listener rule:</b> <code>/webhooks/stripe</code> → the Payment target group. This one path is the <b>only</b> way the internet can reach the Payment service.' },
      { p: ['alb', 'pay-b'], m: '→ 10.0.11.40:8080', k: 'in', c: [['nacl', 'nacl-pub', 'out', 0], ['nacl', 'nacl-app', 'in', 0], ['sg', 'sg-pay', 'in', 1]], cap: '💳 <b>This time the ALB picks AZ b.</b> It spreads requests over healthy targets in both AZs. The Payment group lets in 8080 from the ALB group (its 2nd rule) ✅.' },
      { at: 'pay-b', m: '✍️ check Stripe-Signature', k: 'in', cap: '✍️ <b>Prove it\'s really Stripe.</b> Anyone can POST to this URL, and every network check above would pass. Only the app can tell: it checks the <code>Stripe-Signature</code> header with the webhook secret ✅.' },
      { p: ['pay-b', V.bTop, V.bTopR, V.wrA, 'aur-w'], m: 'UPDATE payment', k: 'in', c: [['nacl', 'nacl-app', 'out', 1], ['nacl', 'nacl-data', 'in', 0], ['sg', 'sg-db', 'in', 1]], cap: '🐘 <b>The write crosses AZs.</b> The writer lives in AZ a, so this hop crosses to another data centre: a little more latency, and AWS bills cross-AZ data. Stripe <b>retries for up to 3 days</b> until it gets a 2xx, so key the update by Stripe\'s event id: the same event twice changes nothing.' },
      { p: ['pay-b', 'alb', 'igw', 'cf', 'stripe'], back: 1, m: '200 OK', k: 'rep', c: [['sg', 'sg-pay', 'reply']], cap: '↩️ <b>200 OK back to Stripe</b>, so it stops retrying.' },
      { end: 1, cap: '🧠 <b>Network rules decide who can reach a box. Only the app can decide if a message is genuine.</b> Every public URL needs app checks too: signatures, idempotency.' },
    ] },
  { id: 's3', t: '🧾 Invoice via S3', intro: '🧾 <b>The <code>OrderPlaced</code> job waits in SQS.</b> A worker turns it into a PDF invoice. Watch S3 traffic skip the NAT Gateway, and the download skip your servers.',
    steps: [
      { p: ['work-a', 'vpce-a', ...TO_SVC, V.toSqs, 'sqs'], m: 'ReceiveMessage', k: 'async', c: [['sg', 'sg-vpce', 'in', 0]], cap: '📨 <b>The worker pulls the job.</b> Nothing calls the worker: it long-polls SQS through the endpoint. So its Security Group has <b>no inbound rules</b>.' },
      { p: ['sqs', V.toSqs, ...FROM_SVC, 'vpce-a', 'work-a'], back: 1, m: 'OrderPlaced #8812', k: 'rep', c: [['sg', 'sg-work', 'reply']], cap: '📬 <b>The job arrives.</b> SQS hides it from other workers until this one deletes it. A crash means a retry, not a lost invoice.' },
      { p: ['work-a', V.wGap, V.albUp, 'gw', 's3'], m: 'PutObject invoice.pdf', k: 'out', c: [['rt', 'rt-app-a', 1], ['nacl', 'nacl-app', 'out', 0]], cap: '🛤️ <b>The most specific route wins.</b> S3\'s address list matches <code>pl-s3 → vpce-s3</code>, which beats <code>0.0.0.0/0 → nat-a</code>. The PDF goes to S3 on AWS\'s own network: no NAT fee, no internet.' },
      { p: ['user', V.lane1, V.lane2, V.lane3, V.lane4, 's3'], m: 'GET pre-signed URL', k: 'in', cap: '📥 <b>Riya downloads it straight from S3.</b> The API gave her a <b>pre-signed URL</b> that works for a few minutes. The file never passes through your servers, and the bucket stays private.' },
      { end: 1, cap: '🧠 <b>S3 traffic skips NAT</b> (a Gateway endpoint, free) and <b>big files skip your servers</b> (pre-signed URLs). Both cut cost and load.' },
    ] },
  { id: 'attack', t: '👾 Attacks blocked', intro: '👾 <b>Six attacks, each stopped by a different layer.</b> That\'s defence in depth: no single rule is trusted alone.',
    steps: [
      { p: ['bad', 'cf'], x: 1, m: '5,000 req/min', k: 'bad', c: [['waf', 'waf', 0, 'x']], cap: '🌊 <b>A flood → WAF.</b> One IP sends thousands of requests. The rate-based rule blocks it at the edge with 403s; the ALB never sees them.' },
      { p: ['bad', 'cf'], x: 1, m: '\' OR 1=1 --', k: 'bad', c: [['waf', 'waf', 1, 'x']], cap: '💉 <b>SQL injection → WAF.</b> The managed SQL-injection rule matches and blocks. Your code still uses parameterised queries: WAF is a fence, not the fix.' },
      { p: ['bad', V.over1, V.over2, 'igw', 'alb'], x: 1, m: 'skip CloudFront', k: 'bad', c: [['nacl', 'nacl-pub', 'in', 0], ['sg', 'sg-alb', 'in', -1, 'x']], cap: '🚪 <b>Skip CloudFront → the ALB\'s Security Group.</b> The attacker calls the ALB\'s own DNS name to dodge WAF. The NACL allows 443 from anywhere ✅, but the ALB group allows only CloudFront: no rule matches, so the packet is silently dropped ❌.' },
      { pk: '198.51.100.66 → 10.0.20.10:5432 · a private address: no internet router carries it', p: ['bad', V.over1, V.over2, 'igw'], x: 1, m: '→ 10.0.20.10:5432', k: 'bad', c: [['rt', 'rt-data', -1, 'x']], cap: '🐘 <b>Straight at the database → no road.</b> <code>10.0.20.10</code> is a private IP: internet routers drop it, and the Internet Gateway only maps public IPs. The data subnet\'s route table has no internet line either way ❌.' },
      { p: ['pay-a', V.aGap, V.aGapR, 'redis-a'], x: 1, m: 'GET cart:*', k: 'bad', c: [['nacl', 'nacl-app', 'out', 1], ['nacl', 'nacl-data', 'in', 0], ['sg', 'sg-redis', 'in', -1, 'x']], cap: '🕵️ <b>A hacked service moves sideways → Security Group.</b> Say a bug lets someone run code in Payment. They try the cart cache. The data NACL allows the whole app subnet ✅, but Redis allows only the <b>Order</b> group ❌. Least privilege keeps the damage small.' },
      { p: ['bad', 'cf', 'igw', 'alb', 'pay-b'], x: 1, m: 'fake "paid" webhook', k: 'bad', c: [['waf', 'waf', 3], ['sg', 'sg-pay', 'in', 1]], cap: '✍️ <b>A forged webhook → the app.</b> A fake "payment succeeded" to the public webhook URL passes every network layer ✅, because it IS a valid public path. The signature check fails → <code>400</code> ❌. Some attacks only the app can stop.' },
      { end: 1, cap: '🧅 <b>Layers, outside in:</b> WAF (bad requests) → ALB Security Group (CloudFront only) → no route (private IPs) → NACL (a coarse subnet fence) → a Security Group per service (least privilege) → app checks (signatures, auth).' },
    ] },
  { id: 'az', t: '💥 AZ a goes down', intro: '💥 <b>Power fails in Availability Zone a.</b> Half the servers, the database writer, the Redis primary and NAT a are gone. Watch the design heal itself.',
    steps: [
      { at: 'aur-w', dead: AZ_A, dz: ['az-a'], m: '💥 AZ a down', k: 'bad', cap: '💥 <b>AZ a is down.</b> Its tasks, NAT a, the Aurora writer and the Redis primary all stop. Route 53, CloudFront, the ALB and S3 run across AZs, so they live on.' },
      { at: 'alb', m: 'health checks fail in a', k: 'in', cap: '⚖️ <b>The ALB stops sending to AZ a.</b> Health checks fail, those targets turn unhealthy, and new requests go only to AZ b. ECS starts replacement tasks there.' },
      { at: 'aur-r', ren: { 'aur-r': ['🐘 Aurora writer', '10.0.21.10 · promoted'] }, m: 'promoted to writer', k: 'rep', cap: '🐘 <b>Aurora fails over.</b> The reader in AZ b is promoted to writer, usually in about 30 seconds. The <b>cluster endpoint</b> (a DNS name) now points to it, so apps reconnect with no config change. Writes in that window fail; retries with the same Idempotency-Key make that safe.' },
      { at: 'redis-b', ren: { 'redis-b': ['⚡ Redis primary', '10.0.21.30 · promoted'] }, m: 'promoted', k: 'rep', cap: '⚡ <b>Redis promotes its replica</b> (Multi-AZ). Keys written in the last moment can be lost. That\'s why the idempotency key is also a unique index in Aurora.' },
      { p: ['user', V.uDown, V.uIn, 'cf', 'igw', 'alb', V.albUp, V.bUp, 'order-b'], m: 'POST /orders', k: 'in', c: [['sg', 'sg-order', 'in', 0]], cap: '🛒 <b>Riya orders again, all in AZ b.</b> Same front door, same ALB; it can only pick <code>order-b</code>.' },
      { p: ['order-b', 'aur-r'], m: 'INSERT order', k: 'in', c: [['sg', 'sg-db', 'in', 0]], cap: '🐘 <b>The order goes to the new writer</b>, in AZ b.' },
      { p: ['order-b', 'pay-b'], m: 'POST /charge', k: 'in', c: [['sg', 'sg-pay', 'in', 0]], cap: '💳 <b>Payment in AZ b takes the charge.</b>' },
      { p: ['pay-b', 'nat-b', 'igw', 'stripe'], m: 'POST api.stripe.com', k: 'out', c: [['rt', 'rt-app-b', 3], ['rt', 'rt-pub', 1]], cap: '🔁 <b>One NAT per AZ pays off.</b> AZ b\'s route table points to <code>nat-b</code>. If both AZs had shared NAT a, every payment would fail right now.' },
      { p: ['stripe', 'igw', 'nat-b', 'pay-b', 'order-b', V.bUp, V.albUp, 'alb', 'igw', 'cf', V.uIn, V.uDown, 'user'], back: 1, m: '201 Created', k: 'rep', cap: '✅ <b>Paid, and 201 back to Riya</b>, with half the region gone.' },
      { end: 1, cap: '🧠 <b>Survive an AZ by design:</b> every tier in 2+ AZs, one NAT per AZ, a standby database ready to promote, and spare room. AZ b now carries all the traffic, so run each AZ at about half load, or scale out fast.' },
    ] },
  { id: 'region', t: '🌏 Region down', intro: '🌏 <b>The whole Mumbai region goes dark.</b> Rare, but it happens, and two AZs can\'t help now. A <b>warm standby</b> in Singapore, already holding copies of the data, takes over.',
    steps: [
      { p: ['aur-w', V.awR, V.awRd, 'r2-aur'], m: 'storage replication', k: 'async', cap: '🐘 <b>Before the disaster, data is copied all the time.</b> Aurora Global Database copies the storage to Singapore, usually less than a second behind. The Singapore cluster is read-only until it\'s promoted.' },
      { p: ['ddb', V.ddbLow, 'r2-ddb'], m: 'global table', k: 'async', cap: '🗂️ <b>DynamoDB global tables</b> copy every write to the other region, usually within a second, and <b>both regions can write</b>. If both change the same item, the last writer wins.' },
      { p: ['s3', 'r2-s3'], m: 'replication', k: 'async', cap: '🪣 <b>S3 Cross-Region Replication</b> copies new objects (invoices, images) to a bucket in Singapore, asynchronously.' },
      { at: 'igw', dead: MUMBAI, dz: ['region', 'vpc', 'az-a', 'az-b', 'svc', 'obs'], m: '💥 Mumbai down', k: 'bad', cap: '💥 <b>Mumbai is down.</b> Every box in the region stops. Route 53 and CloudFront are global services, so they keep running.' },
      { p: ['cf', V.cfR, V.cfTop, V.r2Top, 'r2-alb'], m: 'origin → Singapore', k: 'dns', cap: '🧭 <b>DNS failover.</b> CloudFront\'s origin is a name, <code>origin.shopkart.in</code>, set up as a Route 53 <b>failover record</b>. Its health check on Mumbai fails, so Route 53 now answers with the Singapore ALB. A short TTL (60 s) makes the switch quick.' },
      { at: 'r2-aur', ren: { 'r2-aur': ['🐘 Aurora writer', 'Singapore · promoted'] }, m: 'promote', k: 'rep', cap: '🐘 <b>Promote Singapore to writer.</b> A global database failover makes it the new primary, usually within minutes. Writes from Mumbai\'s last moment that hadn\'t been copied yet are lost: that window is the <b>RPO</b> (here about a second). The time until the shop works again is the <b>RTO</b> (here minutes).' },
      { at: 'r2-app', ren: { 'r2-app': ['🛒 Services', 'scaling to full size'] }, m: 'scale out', k: 'rep', cap: '📈 <b>The warm standby grows.</b> Singapore ran a small copy of every service, and Auto Scaling grows it to full size. Cheaper than running two full regions, much faster than rebuilding from backups.' },
      { p: ['user', V.uDown, V.uIn, 'cf', V.cfR, V.cfTop, V.r2Top, 'r2-alb', 'r2-app'], m: 'POST /orders', k: 'in', cap: '🛒 <b>Riya orders again.</b> Same app, same name, now served from Singapore. Each call is a few tens of milliseconds slower for her, but the shop works.' },
      { p: ['r2-app', 'r2-aur'], m: 'INSERT order', k: 'in', cap: '🐘 <b>Orders go to the promoted Aurora cluster.</b>' },
      { p: ['r2-app', V.r2R, V.r2Rd, 'r2-ddb'], m: 'stock − 1', k: 'in', cap: '🗂️ <b>Stock goes to the DynamoDB replica</b>, which never stopped taking writes.' },
      { end: 1, cap: '🧠 <b>Disaster recovery, cheapest to fastest:</b> backup and restore (hours) → pilot light → warm standby (minutes) → active-active (seconds, hardest). <b>CAP in practice:</b> when the regions can\'t talk, Aurora keeps a single writer (consistency first), while global tables keep both sides writable (availability first, with last-writer-wins conflicts).' },
    ] },
  { id: 'obs', t: '🔭 Slow request', intro: '🔭 <b>Tuesday, 3 pm: users say checkout is slow.</b> Nothing is down. How do you find the cause in minutes? Metrics say <b>that</b> something is wrong, traces say <b>where</b>, logs say <b>why</b>.',
    steps: [
      { p: ['order-a', V.dA, V.dLow, V.mTop, 'cw-metrics'], m: 'rate · errors · duration', k: 'out', cap: '📊 <b>Every service sends metrics</b>: request rate, error rate and duration (the <b>RED</b> metrics), plus CPU and memory. CloudWatch stores them as time series. Averages hide pain, so watch <b>percentiles</b>: p99 is the time the slowest 1% of requests take.' },
      { at: 'cw-metrics', m: '🚨 p99 > 1 s', k: 'bad', cap: '🚨 <b>The alarm fires</b>: p99 of <code>POST /orders</code> above 1 s for 5 minutes in a row. It pages on-call through SNS. Alarm on what users feel (latency, errors), not on every CPU blip.' },
      { p: ['pay-a', V.aGap, V.aGapR, V.dLow, V.xTop, 'xray'], m: 'trace segments', k: 'out', cap: '🧵 <b>Find where, with a trace.</b> Every service sends X-Ray segments tagged with the same trace id (the <code>X-Amzn-Trace-Id</code> header the ALB added). One slow order shows ALB 2 ms → Order 15 ms → Payment → <b>Stripe 2,100 ms</b>. Found it.' },
      { p: ['pay-a', V.aGap, V.aGapR, V.dLow, V.lTop, 'cw-logs'], m: 'JSON logs + trace id', k: 'out', cap: '📜 <b>Then why, from the logs.</b> Logs are structured JSON with the trace id on every line, so CloudWatch Logs Insights pulls all lines for that one request: "Stripe timeout, retry 2 of 3". Stripe is slow, and our retries add to the wait.' },
      { at: 'xray', m: 'fix: timeout + breaker', k: 'rep', cap: '🛠️ <b>The fix:</b> a tighter timeout, fewer retries with jitter, and a circuit breaker, so one slow partner can\'t tie up every Payment task.' },
      { end: 1, cap: '🧠 <b>SLOs make "slow" measurable.</b> Say the goal is 99.9% of minutes healthy each month. The <b>error budget</b> is the other 0.1%, about 43 minutes a month. Use it slowly and you can ship freely; burn through it and you pause risky changes.' },
    ] },
]

// 🧭 Concept index under the map: each idea jumps to the step that teaches it ('trace:step', steps count from 1).
const CONCEPTS = [
  ['🌐 Entry + edge', [['DNS', 'order:1'], ['CDN cache hit', 'browse:3'], ['Cache miss + TTL', 'browse:4'], ['TLS at the edge', 'order:3'], ['WAF + DDoS', 'attack:1'], ['L7 load balancing', 'browse:5'], ['Health checks', 'az:2']]],
  ['🔐 Security', [['JWT + stateless auth', 'browse:2'], ['Security Group vs NACL', 'order:14'], ['Private subnets + NAT', 'order:12'], ['Least privilege', 'attack:5'], ['Webhook signatures', 'hook:5'], ['Secrets', 'order:10']]],
  ['📖 Reads', [['Cache-aside', 'browse:7'], ['Read replicas', 'browse:8'], ['Cache invalidation', 'browse:11'], ['Replica lag + read-your-writes', 'browse:12'], ['Stampede + hot keys', 'browse:13'], ['Pre-signed URLs', 's3:4']]],
  ['✍️ Writes', [['Idempotency keys', 'order:7'], ['ACID transaction', 'order:8'], ['Atomic conditional write', 'sale:4'], ['Partitions + hot partitions', 'sale:5'], ['Saga + compensation', 'sale:13'], ['Outbox (no dual writes)', 'events:1']]],
  ['📨 Async', [['Load levelling (202)', 'sale:6'], ['At-least-once + visibility timeout', 'sale:10'], ['Pub/sub fan-out', 'events:4'], ['Idempotent consumer', 'events:5'], ['Dead-letter queue', 'events:6'], ['Stream partitions + order', 'search:2'], ['Replay + checkpoints', 'search:3'], ['WebSocket push', 'events:7']]],
  ['🔍 Search + analytics', [['Inverted index', 'search:5'], ['Ranking (BM25)', 'search:7'], ['Data lake', 'search:8'], ['Eventual consistency', 'search:9']]],
  ['📈 Scale + resilience', [['Stateless services', 'sale:2'], ['Rate limiting', 'sale:3'], ['Auto scaling', 'sale:8'], ['Backoff, jitter, circuit breaker', 'sale:12'], ['Multi-AZ failover', 'az:3'], ['DNS failover', 'region:5'], ['RPO + RTO', 'region:6'], ['DR strategies + CAP', 'region:11']]],
  ['🔭 Observability', [['Metrics + p99', 'obs:1'], ['Alarms', 'obs:2'], ['Distributed tracing', 'obs:3'], ['Structured logs', 'obs:4'], ['SLOs + error budgets', 'obs:6']]],
]

// 📘 More on each step, shown under the map with the boxes the step touches. One entry per step (null = none).
const MORE = {
  order: [
    'DNS answers are cached at every level (the phone, the resolver), each for the record\'s TTL. That\'s why DNS changes spread slowly, and why records you may need to fail over get short TTLs. An <b>alias</b> record is Route 53\'s way to point a name at an AWS resource, even at the zone apex (<code>shopkart.in</code>), where a CNAME isn\'t allowed.',
    'CloudFront\'s DNS returns edge addresses close to the resolver asking, so each user is sent to a nearby edge. Route 53 can do the same for your own regions with <b>latency-based</b> or <b>geolocation</b> routing.',
    null, null,
    'How a load balancer picks a target: the ALB uses round robin by default, or "least outstanding requests". A target that fails its health check gets no new requests until it passes again. Tasks are <b>registered</b> and <b>deregistered</b> as they start and stop, with a short draining time so in-flight requests finish.',
    null, null, null, null, null, null,
    'Why NAT and not a public IP per task: private tasks can\'t be reached from the internet at all, and partners see one fixed address to allow-list. 👎 NAT is billed per GB, so heavy AWS traffic should use VPC endpoints instead (step 10).',
    null, null, null, null, null, null, null,
  ],
  hook: [null, null,
    'Path-based routing lets one public entry point serve many services. The internet only ever sees the ALB; each service stays private behind it.',
    null,
    'A webhook signature is an HMAC of the body plus a timestamp, made with a secret only you and Stripe know. Checking the timestamp too stops someone replaying an old genuine message.',
    null, null, null],
  s3: [null, null, null,
    'A pre-signed URL carries its own expiry and signature, made with the API\'s credentials, so S3 can check it without asking your servers. Uploads work the same way: the app gets a pre-signed PUT URL and sends large files straight to S3.',
    null],
  az: [
    'An Availability Zone is one or more data centres with their own power and network, kilometres apart from the others in its region (within about 100 km), yet close enough for fast links. Spreading every tier across 2 or more AZs is the standard way to survive one failing.',
    'Health checks are only as good as what they test. A check that only says "the process is up" keeps sending traffic to a task whose database connection is broken; a check that tests too much can mark every task unhealthy at once.',
    'Aurora keeps 6 copies of the data across 3 AZs and promotes a reader in about 30 seconds. Apps should connect through the cluster endpoint and retry briefly on connection errors, so a failover shows up as a short blip.',
    'Async replication always has a small window of loss on failover. That\'s why anything that must not be lost (the idempotency key) is also stored in the database, not only in the cache.',
    null, null, null, null, null, null],
  browse: [
    'Why tokens and not server sessions: a session needs a shared store that every request reads. A JWT carries its own claims, so checking it is pure CPU. 👎 The trade-off: a JWT can\'t easily be taken back before it expires, so access tokens are kept short and the refresh token is the one you revoke.',
    'Inside a JWT: a header (the algorithm), a payload (claims such as <code>sub</code>, <code>exp</code>, <code>aud</code>) and a signature. It is <b>signed, not encrypted</b>: anyone can read the payload, so never put secrets in it. Check the signature, expiry, issuer and audience on every request.',
    'What belongs at the edge: anything that is the same for everyone and changes rarely (images, JS, CSS, video segments). Two wins: users get answers from a nearby edge, and the origin sees only the misses. The number to watch is the <b>cache hit ratio</b>.',
    '🎛️ Three ways to change a cached file: wait for the TTL; <b>invalidate</b> the path (it takes a little while to reach every edge); or use <b>versioned names</b>, which is instant and safe, because the old file stays valid for anyone still using it.',
    '🆚 Layer 4 vs Layer 7: a Network Load Balancer works on TCP/UDP, is very fast and can keep the client\'s IP, but can\'t read paths. An ALB reads HTTP, so it routes by path or host, ends TLS and health-checks with an HTTP call. An <b>API Gateway</b> adds API keys, per-client quotas and request validation on top.',
    'Inside the VPC, being on the private network doesn\'t prove who you are, so each service checks the token (defence in depth). It also checks <b>authorisation</b>: is user 81 allowed to see this item? The token says who she is, not what she may touch.',
    '📚 Cache patterns: <b>cache-aside</b> (the app reads and fills, as here; the most common), <b>read-through</b> (the cache loads from the database itself), <b>write-through</b> (write cache and database together), <b>write-back</b> (write the cache, flush later: fast, but data can be lost). Cache-aside keeps working if Redis is down, just slower.',
    'Replicas are updated <b>asynchronously</b>: the writer doesn\'t wait for them, so writes stay fast and a reader can be slightly behind. Read replicas scale <b>reads only</b>. To scale writes you split the data across partitions (see the ⚡ trip\'s DynamoDB steps).',
    'Pick a TTL by how stale the data may be: product text, minutes; price and stock, seconds or no cache; anything about money, read from the source. Redis also needs an <b>eviction policy</b> for when memory fills (for a pure cache, usually <code>allkeys-lru</code>).',
    'Rough orders of magnitude worth knowing: Redis under a millisecond, an indexed database read a few milliseconds, a trip across the internet tens to hundreds of milliseconds. That gap is why every cache layer pays off.',
    'The usual recipe: a TTL as a safety net plus delete-on-write. When several services cache the same data, publish a change event so each one can drop its own copy.',
    'Other ways to get read-your-writes: always read a user\'s own data from the writer, or remember when they last wrote and use a replica only after it has caught up. 🧠 Name it: replicas give <b>eventual consistency</b>, the writer gives <b>strong consistency</b>.',
    'Hot keys also hurt <b>sharded</b> caches: consistent hashing sends one key to one node, and that node overloads. Copies of the key on several nodes, or a small local cache with a 1–5 s TTL in each task, spread the load.',
    null,
  ],
  search: [
    'Why not write to the database and OpenSearch straight from Catalog? That\'s a <b>dual write</b>: if the second write fails, the two disagree for good. With the outbox and a stream, the index becomes a <b>derived view</b> that can always be rebuilt by replaying events.',
    '🆚 Queue vs stream: a <b>queue</b> (SQS) gives each message to one consumer and deletes it once it\'s done. A <b>stream</b> (Kinesis, Kafka) keeps an ordered log that many consumers read at their own position, and can read again. Order is kept per shard, never across the whole stream.',
    'Shards set the parallelism: you can\'t have more active readers than shards, so more traffic means splitting shards. If a reader falls behind, its records wait. That delay is <b>consumer lag</b> (Kinesis reports it as iterator age), the metric to alarm on.',
    'Idempotency, with a different tool each time: Redis <code>SET NX</code> in the 🛒 trip, a table of processed ids in 📢, a version check here. Each answers "what if this arrives twice?", which every at-least-once system has to answer.',
    'The index itself is split into <b>primary shards</b> spread over the nodes. A search runs on every shard in parallel and the results are merged. Replicas add safety and read capacity, but each one is a full extra copy of the data.',
    'Search requests are reads, so the 📖 tools apply: popular queries can be cached for a few seconds, and autocomplete is usually a separate, smaller index built for prefixes.',
    'Search features interviewers ask about: typo tolerance (fuzzy matching), synonyms (sneakers = shoes), filters and facets (counts per brand), and paging with <code>search_after</code> instead of deep page numbers.',
    '🆚 Lake vs warehouse: a <b>data lake</b> is cheap files in S3, queried on demand (Athena). A <b>warehouse</b> (Redshift) loads data into a database built for large analytical queries. Either way, reports never run on the production database, so they can\'t slow checkout down.',
    null,
  ],
  sale: [
    'Back-of-envelope: 50,000 requests a second for a few seconds, and only 500 can succeed. The goal is to <b>reject or queue the rest cheaply and early</b>, so the expensive parts (the database, payments) see about 500 real orders.',
    'Stateless means sessions, carts and counters live in shared stores (Redis, DynamoDB), never in one task\'s memory. That\'s what lets the load balancer send any request anywhere, and lets Auto Scaling remove tasks safely.',
    '🪣 Rate-limit algorithms: <b>fixed window</b> (simple, but bursts at the window edges), <b>sliding window</b> (smoother), <b>token bucket</b> (short bursts up to the bucket size, then a steady rate), <b>leaky bucket</b> (a steady output rate). Limit per user or API key, and answer <code>429</code> so clients back off.',
    'This is <b>optimistic concurrency</b>: no lock, just "do it only if the condition still holds". In SQL it\'s <code>UPDATE stock SET n = n − 1 WHERE id = 42 AND n > 0</code>, then check how many rows changed. The other way, <code>SELECT … FOR UPDATE</code>, locks the row and queues every buyer behind it.',
    'Choosing a partition key: many distinct values and evenly spread traffic. A user id is usually good; a status flag or one hot product is bad. The same rule holds for Kafka partitions, Cassandra and any sharded database.',
    'Queues also protect against failure: if Aurora is slow or down, orders wait in SQS instead of failing. SQS keeps messages up to 14 days; alarm on the age of the oldest message.',
    '202 means "accepted, not done yet". Return an id and a way to check: <code>GET /orders/8813</code> (polling), a WebSocket or Server-Sent Events push, or a webhook for server-to-server clients.',
    'Scale on the metric that measures the work: CPU for compute-heavy services, requests per target for web tasks, <b>backlog per task</b> for queue workers. Scale out fast and in slowly, so a short dip doesn\'t remove tasks you need a minute later.',
    'Workers are <b>competing consumers</b>: many readers on one queue, each message to one of them. More workers mean more throughput, until the next bottleneck: here Aurora\'s writer or Stripe\'s rate limits.',
    'Set the visibility timeout longer than the slowest job (here a payment with its retries). Too short, and two workers can process the same order at once; too long, and a crashed job waits a long time before its retry. A worker can extend it for a long job.',
    'A network can\'t promise exactly-once <b>delivery</b>, but you can get an exactly-once <b>effect</b>: at-least-once delivery plus an idempotency key. Stripe stores the key and returns the first result to a repeat.',
    'Without jitter, clients that failed together retry together and knock the service over again: a <b>retry storm</b>. Cap the number of retries, and retry only errors that can succeed later (timeouts, 503), never a 400.',
    'Two ways to run a saga: <b>choreography</b> (each service reacts to an event and emits the next) or <b>orchestration</b> (one coordinator, such as AWS Step Functions, calls each step and runs the undos). Two-phase commit is the classic alternative, but it blocks if the coordinator fails, and Stripe doesn\'t take part in it.',
    null,
  ],
  events: [
    'An outbox table is just <code>(id, type, payload, created_at, sent_at)</code>. It turns "write to the database AND publish" into one local transaction, the only atomic write a single database can promise.',
    'Polling is simple but adds a little delay and load. <b>Change data capture</b> reads the database\'s own change log instead (tools such as Debezium or AWS DMS): faster, but more moving parts.',
    '🆚 Event vs command: <code>OrderPaid</code> is an <b>event</b>, a fact that already happened, and anyone may react to it. "SendEmail" would be a <b>command</b>, asking one service to do one thing. Name events in the past tense and keep them small: ids plus what changed.',
    'SNS pushes messages on and doesn\'t keep them. An SQS queue behind each subscription gives each consumer durable storage, its own retries and its own DLQ. A subscription filter lets the warehouse queue receive only the events it needs.',
    'Why duplicates happen at all: a worker finishes the job but crashes before deleting the message, or the relay publishes twice. A standard SQS queue can also, rarely, deliver a message twice. FIFO queues remove duplicates within 5 minutes and keep order, at lower throughput.',
    'Once the bug is fixed, SQS can <b>redrive</b> the DLQ\'s messages back to the source queue. Never drop them silently: each one is an invoice or an email that a customer is waiting for.',
    'The connection problem: a user\'s WebSocket lives on exactly one server, but the news can come from anywhere. Pub/sub (Redis here, or a managed option such as API Gateway WebSocket APIs) separates "who has the news" from "who holds the socket".',
    'Redis pub/sub keeps nothing. When missed updates matter, use Redis Streams or a per-user inbox in a database, and let the app ask for "everything since id X" when it reconnects.',
    'Choosing a push channel: <b>WebSocket</b> for two-way traffic like chat, <b>SSE</b> for one-way server → app updates over plain HTTP, <b>long polling</b> as the fallback. Every open socket holds memory, so connection servers are sized by users connected at once, not by requests per second.',
    null,
  ],
  region: [
    'Aurora Global Database copies at the storage layer, so the Mumbai writer isn\'t slowed down by Singapore. The secondary region can also serve local reads.',
    'Here only one region writes at a time (Mumbai, then Singapore after the failover), so conflicts can\'t happen. If both regions sold the same pair in the same moment, one decrement could be lost to last-writer-wins, which is why active-active designs give each item or user a home region.',
    'Replication is not a backup: a delete or a bad write is copied too. Keep S3 versioning and database backups (point-in-time recovery) so you can go back in time, not only sideways to another region.',
    'Whole-region outages are rare; partial ones (one service in one region) are more common. Decide ahead of time what triggers a failover, and practise it: a failover nobody has rehearsed is a guess.',
    'Health checks should test what users need (a <code>/health</code> that also checks the database), and Route 53 checks from several locations around the world, so one flaky checker can\'t trigger a failover.',
    'RPO answers "how much data can we lose?", RTO answers "how long can we be down?". Lower numbers cost more: synchronous writes to Singapore would give an RPO of zero, but every order would wait for a round trip between the regions.',
    '🆚 Pilot light vs warm standby: a pilot light keeps the data copied but almost no servers running, so it\'s cheaper but slower to start. A warm standby keeps a small working copy that can take some traffic straight away.',
    'Clients keep retrying through the switch, and idempotency keys (from the 🛒 trip) make it safe to resend an order that was in flight when Mumbai went down.',
    'Moving back to Mumbai later is a planned job. Aurora calls a planned move a <b>switchover</b>, and it loses no data.',
    'The global table needed no promotion step at all, which is why DynamoDB global tables are a popular choice for multi-region writes.',
    null,
  ],
  obs: [
    'Two checklists: <b>RED</b> for services (Rate, Errors, Duration) and <b>USE</b> for resources (Utilisation, Saturation, Errors: CPU, memory, disk, queue depth). Tag metrics by service, endpoint and AZ so you can slice them.',
    'Good alarms are few and actionable: each one says what is hurting users and links to a runbook. Too many alarms teach people to ignore them.',
    'Tracing needs <b>context propagation</b>: every service passes the trace id on in its outgoing calls and queue messages. Traces are usually <b>sampled</b> (a small share of requests) to keep the cost down.',
    'Logs answer questions you didn\'t plan for, but they cost the most. Log fields (<code>{"order":8813,"ms":2100}</code>), not sentences; set a retention period; and never log secrets or card numbers.',
    'Name the patterns: a <b>timeout</b> bounds the wait, a <b>retry budget</b> bounds the extra load, a <b>circuit breaker</b> stops calling a failing dependency, and <b>bulkheads</b> (a separate pool per dependency) stop one slow partner from using up every connection.',
    null,
  ],
}

const AWSMAP = { MAP, ZONES, SUBNETS, NODES, SG, NACL, RT, WAF, TRACES, CONCEPTS, MORE }
if (typeof module !== 'undefined' && module.exports) module.exports = AWSMAP
root.AWSMAP = AWSMAP
if (typeof document === 'undefined') return

// ───────────────────────── engine ─────────────────────────
const SVGNS = 'http://www.w3.org/2000/svg'
const reduce = () => matchMedia('(prefers-reduced-motion: reduce)').matches
const h = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e }
const center = n => [n.x + n.w / 2, n.y + n.h / 2]
const pt = p => Array.isArray(p) ? p : center(NODES[p])
const inSub = (n, s) => { const c = center(n); return c[0] > s.x && c[0] < s.x + s.w && c[1] > s.y && c[1] < s.y + s.h }

// Where the line from a box's centre towards (tx, ty) leaves the box, plus a small gap
function edge(n, tx, ty) {
  const [cx, cy] = center(n), dx = tx - cx, dy = ty - cy
  if (!dx && !dy) return [cx, cy]
  const sx = dx ? (n.w / 2 + 4) / Math.abs(dx) : Infinity, sy = dy ? (n.h / 2 + 4) / Math.abs(dy) : Infinity
  const s = Math.min(sx, sy, 1)
  return [cx + dx * s, cy + dy * s]
}
// A step's path as points: boxes are clipped at their border, waypoints are used as they are
function points(path) {
  return path.map((p, i) => {
    if (Array.isArray(p)) return p
    const n = NODES[p], nb = path[i + 1] ?? path[i - 1]
    if (path.length === 1 || nb == null) return center(n)
    // Clip towards the neighbour on the side we travel: next for the first point, previous for the last
    if (i === 0) { const t = pt(path[1]); return edge(n, t[0], t[1]) }
    if (i === path.length - 1) { const t = pt(path[i - 1]); return edge(n, t[0], t[1]) }
    return center(n) // a box in the middle of a path: the line passes through its centre
  })
}
const d = pts => 'M' + pts.map(p => p.map(v => Math.round(v)).join(' ')).join(' L')

function mount(root) {
  if (root.dataset.ready) return
  root.dataset.ready = '1'
  const $ = s => root.querySelector(s)
  const vp = $('.am-vp'), cv = h('div', 'am-cv')
  cv.style.width = MAP.W + 'px'; cv.style.height = MAP.H + 'px'
  vp.appendChild(cv)

  // Zones and subnets
  ZONES.forEach(z => {
    const e = h('div', 'am-z am-' + z.k, `<span class="am-zt">${z.t}</span>`)
    Object.assign(e.style, { left: z.x + 'px', top: z.y + 'px', width: z.w + 'px', height: z.h + 'px' })
    e.dataset.z = z.id
    cv.appendChild(e)
  })
  const subEls = {}
  Object.entries(SUBNETS).forEach(([id, s]) => {
    const e = h('div', 'am-sub am-' + s.k)
    Object.assign(e.style, { left: s.x + 'px', top: s.y + 'px', width: s.w + 'px', height: s.h + 'px' })
    e.innerHTML = `<button type="button" class="am-st" data-sub="${id}"><b>${s.t}</b> <small>${s.cidr}</small></button>` +
      `<div class="am-badges"><button type="button" class="am-bd" data-nacl="${s.nacl}">🚧 ${s.nacl}</button><button type="button" class="am-bd" data-rt="${s.rt}">🛣️ ${s.rt}</button></div>`
    e.dataset.sub = id
    cv.appendChild(e); subEls[id] = e
  })
  // A small key inside the map, in the Internet column's free space, so the badges explain themselves
  const key = h('div', 'am-legend', '<b>🔑 How to read it</b><div>🔐 Security Group · a box</div><div>🚧 NACL · a subnet\'s border</div><div>🛣️ Route table · a subnet</div><div><span class="am-bd am-ok">passed</span> <span class="am-bd am-no">blocked</span></div><div><i class="am-kl"></i> request <i class="am-kl back"></i> reply</div>')
  Object.assign(key.style, { left: '20px', top: '134px', width: '170px' })
  cv.appendChild(key)
  // Lines sit under the boxes (so they never cover text); the packet and its label sit on top
  const svg = document.createElementNS(SVGNS, 'svg')
  svg.setAttribute('class', 'am-svg'); svg.setAttribute('viewBox', `0 0 ${MAP.W} ${MAP.H}`)
  svg.setAttribute('width', MAP.W); svg.setAttribute('height', MAP.H)
  svg.innerHTML = '<defs>' + ['dns', 'in', 'out', 'rep', 'async', 'bad'].map(k =>
    `<marker id="am-ar-${k}" class="am-k-${k}" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10 z"/></marker>`).join('') + '</defs><g class="am-old"></g><g class="am-now"></g>'
  cv.appendChild(svg)
  const nodeEls = {}
  Object.entries(NODES).forEach(([id, n]) => {
    const e = h('button', 'am-n am-' + n.k)
    e.type = 'button'; e.dataset.node = id
    Object.assign(e.style, { left: n.x + 'px', top: n.y + 'px', width: n.w + 'px', height: n.h + 'px' })
    e.innerHTML = `<b class="am-nt">${n.t}</b><small class="am-ns">${n.s}</small>` + (n.sg ? `<span class="am-sg" data-sg="${n.sg}">🔐 ${n.sg}</span>` : '') + (n.waf ? '<span class="am-sg" data-waf="waf">🛡️ WAF</span>' : '')
    cv.appendChild(e); nodeEls[id] = e
  })
  const top = document.createElementNS(SVGNS, 'svg')
  top.setAttribute('class', 'am-svg am-top'); top.setAttribute('viewBox', `0 0 ${MAP.W} ${MAP.H}`)
  top.setAttribute('width', MAP.W); top.setAttribute('height', MAP.H)
  top.innerHTML = '<circle class="am-dot" r="9" cx="-50" cy="-50"/><text class="am-x" x="-50" y="-50">✕</text>'
  cv.appendChild(top)
  const dot = top.querySelector('.am-dot'), xMark = top.querySelector('.am-x')
  const msg = h('div', 'am-msg'); msg.hidden = true; cv.appendChild(msg)

  // ── camera: pan, zoom, fit, follow ──
  const cam = { s: 1, x: 0, y: 0 }
  const apply = () => { cv.style.transform = `translate(${cam.x}px, ${cam.y}px) scale(${cam.s})` }
  const fitS = () => Math.min(vp.clientWidth / MAP.W, vp.clientHeight / MAP.H)
  const clampS = s => Math.max(fitS() * 0.8, Math.min(2.5, s))
  function look(box, smooth = true, pad = 40) { // fit a box (map coords) in the view
    const s = clampS(Math.min(vp.clientWidth / (box.w + pad * 2), vp.clientHeight / (box.h + pad * 2)))
    cam.s = s
    cam.x = vp.clientWidth / 2 - (box.x + box.w / 2) * s
    cam.y = vp.clientHeight / 2 - (box.y + box.h / 2) * s
    vp.classList.toggle('am-smooth', smooth && !reduce()); apply()
  }
  const fit = (smooth = true) => look({ x: 0, y: 0, w: MAP.W, h: MAP.H }, smooth, 0)
  function zoomAt(f, px, py) { // zoom by f around a point in viewport pixels
    const s = clampS(cam.s * f), k = s / cam.s
    cam.x = px - (px - cam.x) * k; cam.y = py - (py - cam.y) * k; cam.s = s
    apply()
  }
  // CSS zoom on the page scales client pixels; convert them to layout pixels
  const zf = () => (vp.getBoundingClientRect().width / vp.offsetWidth) || 1
  const local = e => { const r = vp.getBoundingClientRect(), z = zf(); return [(e.clientX - r.left) / z, (e.clientY - r.top) / z] }
  vp.addEventListener('wheel', e => {
    if (!e.ctrlKey && !e.metaKey) return // a plain wheel scrolls the page; pinch or ⌘/Ctrl + wheel zooms
    e.preventDefault(); vp.classList.remove('am-smooth')
    const [px, py] = local(e); zoomAt(Math.exp(-e.deltaY * 0.0025), px, py)
  }, { passive: false })
  const ptrs = new Map(); let drag = null, moved = false
  vp.addEventListener('pointerdown', e => {
    ptrs.set(e.pointerId, local(e)); moved = false
    vp.classList.remove('am-smooth')
    if (ptrs.size === 1) drag = { p: local(e), x: cam.x, y: cam.y }
    if (ptrs.size === 2) { const [a, b] = [...ptrs.values()]; drag = { pinch: Math.hypot(a[0] - b[0], a[1] - b[1]), s: cam.s } }
  })
  vp.addEventListener('pointermove', e => {
    if (!ptrs.has(e.pointerId) || !drag) return
    ptrs.set(e.pointerId, local(e))
    if (ptrs.size === 2 && drag.pinch) {
      const [a, b] = [...ptrs.values()], dist = Math.hypot(a[0] - b[0], a[1] - b[1])
      zoomAt(drag.s * dist / drag.pinch / cam.s, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2); moved = true; return
    }
    const p = local(e), dx = p[0] - drag.p[0], dy = p[1] - drag.p[1]
    if (!moved && Math.hypot(dx, dy) < 5) return
    if (!moved) { moved = true; try { vp.setPointerCapture(e.pointerId) } catch (err) {} }
    cam.x = drag.x + dx; cam.y = drag.y + dy; vp.classList.add('am-drag'); apply()
  })
  const up = e => { ptrs.delete(e.pointerId); if (!ptrs.size) { drag = null; vp.classList.remove('am-drag') } else if (ptrs.size === 1) { const p = [...ptrs.values()][0]; drag = { p, x: cam.x, y: cam.y } } }
  vp.addEventListener('pointerup', up); vp.addEventListener('pointercancel', up)
  vp.addEventListener('click', e => { if (moved) { e.stopPropagation(); e.preventDefault(); moved = false } }, true)

  // ── inspector ──
  const insp = $('.am-insp')
  const tbl = (head, rows, mark) => '<table class="am-t"><thead><tr>' + head.map(x => `<th>${x}</th>`).join('') + '</tr></thead><tbody>' +
    rows.map((r, i) => `<tr class="${mark && mark[i] ? mark[i] : ''}">` + r.map(x => `<td>${x}</td>`).join('') + '</tr>').join('') + '</tbody></table>'
  function sgCard(id, row, bad) {
    const g = SG[id]
    const top = `<div class="am-ch"><b>🔐 Security Group <code>${id}</code></b> on ${g.on} · inbound · allow rules only</div>`
    if (row === 'reply') return `<div class="am-card am-ok">${top}<p>🧠 <b>Stateful:</b> this is the reply to a connection that was allowed on the way out, so it passes with no rule.</p></div>`
    if (!g.in.length) return `<div class="am-card ${bad ? 'am-no' : ''}">${top}<p>No inbound rules: nothing can open a connection to it.</p></div>`
    const mark = g.in.map((_, i) => i === row ? (bad ? 'am-no' : 'am-ok') : '')
    return `<div class="am-card ${bad ? 'am-no' : 'am-ok'}">${top}${tbl(['Port', 'From', 'Why'], g.in.map(r => [r[0], r[1], r[2]]), mark)}` +
      (row === -1 ? '<p class="am-v am-no">❌ No rule matches, so the packet is dropped. No error is sent back: the caller just times out.</p>' : `<p class="am-v ${bad ? 'am-no' : 'am-ok'}">${bad ? '❌' : '✅'} Rule ${row + 1} matches.</p>`) + '</div>'
  }
  function naclCard(id, dir, row, bad) {
    const a = NACL[id], rows = a[dir], hit = row === -1 ? rows.length - 1 : row
    const mark = rows.map((_, i) => i === hit ? (bad || row === -1 ? 'am-no' : 'am-ok') : i < hit ? 'am-skip' : '')
    return `<div class="am-card ${bad ? 'am-no' : 'am-ok'}"><div class="am-ch"><b>🚧 Network ACL <code>${id}</code></b> on ${a.on} · ${dir === 'in' ? 'inbound' : 'outbound'} · lowest number first, first match wins</div>` +
      tbl(['#', 'Ports', dir === 'in' ? 'From' : 'To', 'Action'], rows.map(r => [r[0], r[1], r[2], `<b class="${r[3] === 'ALLOW' ? 'am-ok' : 'am-no'}">${r[3]}</b> <small>${r[4]}</small>`]), mark) + '</div>'
  }
  function rtCard(id, row, bad) {
    const r = RT[id]
    return `<div class="am-card ${bad ? 'am-no' : 'am-ok'}"><div class="am-ch"><b>🛣️ Route table <code>${id}</code></b> on ${r.on} · the most specific matching line wins</div>` +
      tbl(['Destination', 'Goes to'], r.rows, r.rows.map((_, i) => i === row ? 'am-ok' : '')) +
      (row === -1 ? '<p class="am-v am-no">❌ No line matches an internet address: there is no road between this subnet and the internet, in either direction.</p>' : r.note ? `<p class="am-v">${r.note}</p>` : '') + '</div>'
  }
  function wafCard(id, row, bad) {
    const w = WAF[id]
    return `<div class="am-card ${bad ? 'am-no' : 'am-ok'}"><div class="am-ch"><b>🛡️ AWS WAF</b> on ${w.on} · rules in order, first match wins</div>` +
      tbl(['Rule', 'Matches', 'Action'], w.rows.map(r => [r[0], r[1], `<b class="${r[2] === 'ALLOW' ? 'am-ok' : 'am-no'}">${r[2]}</b>`]), w.rows.map((_, i) => i === row ? (bad ? 'am-no' : 'am-ok') : i < row ? 'am-skip' : '')) + '</div>'
  }
  function checkCard(c) {
    const bad = c.includes('x')
    if (c[0] === 'sg') return sgCard(c[1], c[2] === 'reply' ? 'reply' : c[3], bad)
    if (c[0] === 'nacl') return naclCard(c[1], c[2], c[3], bad)
    if (c[0] === 'rt') return rtCard(c[1], c[2], bad)
    if (c[0] === 'waf') return wafCard(c[1], c[2], bad)
    return ''
  }
  // One-line summary of a check, shown as a chip under the caption (the full table is in the inspector)
  function chip(c) {
    const bad = c.includes('x'), v = bad ? '❌' : '✅'
    if (c[0] === 'sg') return `🔐 ${c[1]} · ${c[2] === 'reply' ? 'reply remembered' : c[3] === -1 ? 'no rule matches' : 'rule ' + (c[3] + 1)} ${v}`
    if (c[0] === 'nacl') { const r = c[3] === -1 ? NACL[c[1]][c[2]].at(-1) : NACL[c[1]][c[2]][c[3]]; return `🚧 ${c[1]} · ${c[2]} · rule ${r[0]} ${r[3]} ${c[3] === -1 ? '❌' : v}` }
    if (c[0] === 'rt') return `🛣️ ${c[1]} · ${c[2] === -1 ? 'no internet line' : RT[c[1]].rows[c[2]][0] + ' → ' + RT[c[1]].rows[c[2]][1].split(' · ')[0]} ${v}`
    if (c[0] === 'waf') return `🛡️ WAF · ${WAF[c[1]].rows[c[2]][0]} ${v}`
    return ''
  }
  const HINT = '<p class="am-hint">👆 Tap any box, subnet, 🚧 NACL or 🛣️ route badge to see its rules.</p>'
  // Under the map, every step explains itself: the idea it teaches, more detail, the boxes it touches, the rules it checked
  const ideasOf = (t, k) => CONCEPTS.flatMap(([, cs]) => cs).filter(([, at]) => k == null ? at.split(':')[0] === t.id : at === t.id + ':' + k)
  const ideaLinks = cs => cs.length ? `<div class="am-ig am-trip"><b>🧭 Ideas in this trip</b><div>${cs.map(([l, at]) => `<a href="#" data-am="${at}">${l}</a>`).join('')}</div></div>` : ''
  const boxCard = id => { const n = NODES[id]; return `<div class="am-box"><b>${n.t}</b>${n.aws ? ` <span class="aws">☁️ ${n.aws}</span>` : ''}<p>${n.what}</p>${n.ana ? `<p class="ana">🏢 ${n.ana}</p>` : ''}</div>` }
  function showStep(step) {
    const ideas = ideasOf(tr, i).map(c => c[0]), more = (MORE[tr.id] || [])[i - 1], boxes = [...new Set(nodesOf(step))], cs = step.c || []
    insp.innerHTML = `<div class="am-ih">📘 Step ${i} of ${tr.steps.length}${ideas.length ? ' · ' + ideas.join(' · ') : ''}</div>` +
      (more ? `<p class="am-more">${more}</p>` : '') + (step.end ? ideaLinks(ideasOf(tr)) : '') +
      (boxes.length ? `<div class="am-ih">📦 On this step</div><div class="am-boxes">${boxes.map(boxCard).join('')}</div>` : '') +
      (cs.length ? `<div class="am-ih">🔍 Checked on this step (${cs.length})</div><div class="am-cards">${cs.map(checkCard).join('')}</div>` : '')
  }
  function showNode(id) {
    const n = NODES[id]
    let html = `<div class="am-ih">${n.t} <small>${n.s}</small>${n.aws ? ` <span class="aws">☁️ AWS: ${n.aws}</span>` : ''}</div><p>${n.what}</p>` + (n.ana ? `<p class="ana">🏢 ${n.ana}</p>` : '')
    const cards = []
    if (n.sg) cards.push(sgCard(n.sg, null))
    if (n.waf) cards.push(wafCard(n.waf, null))
    if (n.in) n.in.forEach(s => { cards.push(naclCard(SUBNETS[s].nacl, 'in', null)) })
    if (n.in && n.in.length === 1) cards.push(rtCard(SUBNETS[n.in[0]].rt, null))
    insp.innerHTML = html + (cards.length ? `<div class="am-cards">${[...new Set(cards)].join('')}</div>` : '')
  }
  function showSub(id) {
    const s = SUBNETS[id]
    insp.innerHTML = `<div class="am-ih">${s.t} <small>${s.cidr} · AZ ${s.az}</small></div><p>${s.what}</p><div class="am-cards">${naclCard(s.nacl, 'in', null)}${naclCard(s.nacl, 'out', null)}${rtCard(s.rt, null)}</div>`
  }
  cv.addEventListener('click', e => {
    const t = e.target.closest('[data-node], [data-sub], [data-nacl], [data-rt], [data-sg], [data-waf]')
    if (!t) return
    cv.querySelectorAll('.am-pick').forEach(x => x.classList.remove('am-pick'))
    if (t.dataset.nacl) insp.innerHTML = `<div class="am-cards">${naclCard(t.dataset.nacl, 'in', null)}${naclCard(t.dataset.nacl, 'out', null)}</div>`
    else if (t.dataset.rt) insp.innerHTML = `<div class="am-cards">${rtCard(t.dataset.rt, null)}</div>`
    else if (t.dataset.sub) showSub(t.dataset.sub)
    else if (t.dataset.node) showNode(t.dataset.node)
    ;(t.closest('.am-n, .am-sub') || t).classList.add('am-pick')
    insp.scrollIntoView({ block: 'nearest', behavior: reduce() ? 'auto' : 'smooth' })
  })

  // ── player ──
  const capEl = $('.am-cap'), cnt = $('.am-cnt'), dots = $('.am-dots'), playB = $('.am-play'), follow = $('.am-follow input')
  let tr = TRACES[0], i = 0, timer = null, anim = null
  const tabs = $('.am-tabs')
  TRACES.forEach(t => {
    const b = h('button', '', t.t); b.type = 'button'; b.dataset.tr = t.id
    b.onclick = () => { stop(); pick(t.id) }
    tabs.appendChild(b)
  })
  function pick(id) {
    tr = TRACES.find(t => t.id === id) || TRACES[0]; i = 0
    tabs.querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.tr === tr.id))
    dots.innerHTML = ''
    for (let k = 0; k <= tr.steps.length; k++) {
      const b = h('button', '', k ? String(k) : '▶'); b.type = 'button'; b.title = k ? `Step ${k}` : 'Start'
      b.onclick = () => { stop(); go(k) }
      dots.appendChild(b)
    }
    go(0)
  }
  // Every box any step of this trace touches
  const used = t => new Set(t.steps.flatMap(s => [...(s.p || []).filter(p => !Array.isArray(p)), ...(s.at ? [s.at] : [])]))
  const nodesOf = s => [...(s.p || []).filter(p => !Array.isArray(p)), ...(s.at ? [s.at] : [])]
  function go(k) {
    i = Math.max(0, Math.min(tr.steps.length, k))
    const step = i ? tr.steps[i - 1] : null
    cancelAnimationFrame(anim)
    // State built up by earlier steps: dead boxes, renamed boxes, visited boxes
    const dead = new Set(), deadZ = new Set(), ren = {}, seen = new Set()
    for (let j = 0; j < i; j++) {
      const s = tr.steps[j]
      ;(s.dead || []).forEach(x => dead.add(x)); (s.dz || []).forEach(x => deadZ.add(x)); Object.assign(ren, s.ren || {})
      if (j < i - 1) nodesOf(s).forEach(x => seen.add(x))
    }
    const inTrace = used(tr), now = step ? nodesOf(step) : []
    Object.entries(nodeEls).forEach(([id, e]) => {
      const n = NODES[id], r = ren[id]
      e.querySelector('.am-nt').textContent = r ? r[0] : n.t
      e.querySelector('.am-ns').textContent = r ? r[1] : n.s
      e.classList.toggle('dim', !inTrace.has(id) && !dead.has(id))
      e.classList.toggle('dead', dead.has(id))
      e.classList.toggle('seen', seen.has(id))
      e.classList.toggle('on', now.includes(id))
      e.classList.toggle('blocked', !!(step && step.x && now[now.length - 1] === id))
    })
    cv.querySelectorAll('.am-z').forEach(z => z.classList.toggle('dead', deadZ.has(z.dataset.z)))
    // Badges: light the NACL / route table / Security Group / WAF this step checked, green or red
    cv.querySelectorAll('.am-bd, .am-sg').forEach(b => b.classList.remove('am-ok', 'am-no'))
    cv.querySelectorAll('.am-pick').forEach(x => x.classList.remove('am-pick'))
    ;(step && step.c || []).forEach(c => {
      const cls = c.includes('x') ? 'am-no' : 'am-ok'
      // Subnets this step touched. A box in two subnets (the ALB) counts in the AZ of the box it talks to.
      const single = now.flatMap(id => (NODES[id].in || []).length === 1 ? NODES[id].in : [])
      const azs = new Set(single.map(x => SUBNETS[x].az))
      const touched = now.flatMap(id => { const ins = NODES[id].in || []; return ins.length < 2 ? ins : ins.filter(x => !azs.size || azs.has(SUBNETS[x].az)) })
      if (c[0] === 'sg') now.forEach(id => { if (NODES[id].sg === c[1]) nodeEls[id].querySelector('.am-sg').classList.add(cls) })
      if (c[0] === 'waf') nodeEls.cf.querySelector('[data-waf]').classList.add(cls)
      if (c[0] === 'nacl' || c[0] === 'rt') {
        const attr = c[0] === 'nacl' ? 'data-nacl' : 'data-rt'
        let subs = touched.filter(s => SUBNETS[s][c[0]] === c[1])
        if (!subs.length) subs = Object.keys(SUBNETS).filter(s => SUBNETS[s][c[0]] === c[1]) // e.g. the data route table seen from outside
        subs.forEach(s => subEls[s].querySelector(`[${attr}="${c[1]}"]`).classList.add(cls))
      }
    })
    // Lines: earlier steps faint, this step bold
    const old = svg.querySelector('.am-old'), cur = svg.querySelector('.am-now')
    old.innerHTML = ''; cur.innerHTML = ''
    tr.steps.slice(0, Math.max(0, i - 1)).forEach(s => { if (s.p) old.appendChild(line(s, false)) })
    msg.hidden = true; dot.setAttribute('cx', -50); xMark.setAttribute('x', -50)
    dot.setAttribute('class', 'am-dot'); dot.setAttribute('r', 9)
    if (step && step.p) { const l = line(step, true); cur.appendChild(l); run(step, l) }
    else if (step && step.at) { const c = center(NODES[step.at]); label(step, c[0], NODES[step.at].y - 6) }
    capEl.innerHTML = (step ? step.cap : tr.intro) + (step && step.pk ? `<div class="am-pk">📦 ${step.pk}</div>` : '') +
      (step && step.c ? `<div class="am-chips">${step.c.map(c => `<button type="button" class="am-chip ${c.includes('x') ? 'am-no' : 'am-ok'}">${chip(c)}</button>`).join('')}</div>` : '')
    capEl.querySelectorAll('.am-chip').forEach(b => { b.onclick = () => insp.scrollIntoView({ block: 'start', behavior: reduce() ? 'auto' : 'smooth' }) })
    cnt.textContent = `${i} / ${tr.steps.length}`
    dots.querySelectorAll('button').forEach((b, k) => { b.classList.toggle('on', k === i); b.classList.toggle('done', k < i) })
    $('.am-prev').disabled = i === 0; $('.am-next').disabled = i === tr.steps.length
    if (step) showStep(step); else insp.innerHTML = ideaLinks(ideasOf(tr)) + HINT
    // Camera: follow the packet, or show the whole map at the start and the end
    if (follow.checked && step && !step.end) {
      const ps = step.p ? points(step.p) : [], ns = nodesOf(step).map(id => NODES[id])
      const xs = [...ps.map(p => p[0]), ...ns.flatMap(n => [n.x, n.x + n.w])], ys = [...ps.map(p => p[1]), ...ns.flatMap(n => [n.y, n.y + n.h])]
      const x0 = Math.min(...xs), y0 = Math.min(...ys)
      look({ x: x0, y: y0, w: Math.max(...xs) - x0, h: Math.max(...ys) - y0 }, true, 70)
    } else if (follow.checked) fit()
  }
  function line(step, now) {
    const p = document.createElementNS(SVGNS, 'path')
    p.setAttribute('d', d(points(step.p)))
    p.setAttribute('class', `am-l am-k-${step.k}${step.back ? ' back' : ''}${now ? ' now' : ''}`)
    if (now) p.setAttribute('marker-end', `url(#am-ar-${step.k})`)
    return p
  }
  function label(step, x, y) {
    msg.textContent = step.m || ''; msg.hidden = !step.m
    msg.className = 'am-msg am-k-' + step.k
    msg.style.left = x + 'px'; msg.style.top = y + 'px'
  }
  // Move the packet along the path; a blocked step ends on a red ✕
  function run(step, path) {
    const len = path.getTotalLength(), dur = reduce() ? 0 : Math.min(2600, 500 + len * 1.6)
    dot.setAttribute('class', 'am-dot am-k-' + step.k)
    const t0 = performance.now()
    const tick = t => {
      const f = dur ? Math.min(1, (t - t0) / dur) : 1, e = f < .5 ? 2 * f * f : 1 - Math.pow(-2 * f + 2, 2) / 2
      const q = path.getPointAtLength(len * e)
      dot.setAttribute('cx', q.x); dot.setAttribute('cy', q.y)
      label(step, q.x, q.y - 14)
      if (f < 1) anim = requestAnimationFrame(tick)
      else {
        // Landed: park the label on the middle of the longest leg, so it doesn't cover the box it arrived at
        const ps = points(step.p); let best = 0, at = [q.x, q.y]
        for (let k = 1; k < ps.length; k++) { const l = Math.hypot(ps[k][0] - ps[k - 1][0], ps[k][1] - ps[k - 1][1]); if (l > best) { best = l; at = [(ps[k][0] + ps[k - 1][0]) / 2, (ps[k][1] + ps[k - 1][1]) / 2] } }
        // A short hop between neighbours has no free space for the label: hide it (the caption names the message)
        if (best < 90) msg.hidden = true
        else label(step, at[0], at[1] + 11)
        if (step.x) { xMark.setAttribute('x', q.x); xMark.setAttribute('y', q.y + 6); dot.setAttribute('r', 13); dot.setAttribute('class', 'am-dot am-k-bad') }
      }
    }
    anim = requestAnimationFrame(tick)
  }
  // ▶️ Play: next step after the packet lands plus reading time for the caption. Never starts by itself.
  function stop() { clearTimeout(timer); timer = null; playB.textContent = '▶️ Play'; playB.classList.remove('on') }
  function play() {
    if (i >= tr.steps.length) go(0)
    playB.textContent = '⏸️ Pause'; playB.classList.add('on')
    const tickPlay = () => {
      if (i >= tr.steps.length) return stop()
      go(i + 1)
      const words = (tr.steps[i - 1].cap.replace(/<[^>]+>/g, '').match(/\S+/g) || []).length
      timer = setTimeout(tickPlay, 1800 + words * 230)
    }
    tickPlay()
  }
  playB.onclick = () => timer ? stop() : play()
  $('.am-prev').onclick = () => { stop(); go(i - 1) }
  $('.am-next').onclick = () => { stop(); go(i + 1) }
  $('.am-restart').onclick = () => { stop(); go(0); fit() }
  $('.am-zin').onclick = () => { vp.classList.add('am-smooth'); zoomAt(1.3, vp.clientWidth / 2, vp.clientHeight / 2) }
  $('.am-zout').onclick = () => { vp.classList.add('am-smooth'); zoomAt(1 / 1.3, vp.clientWidth / 2, vp.clientHeight / 2) }
  $('.am-fit').onclick = () => fit()
  follow.onchange = () => { if (follow.checked) go(i); else fit() }
  root.addEventListener('keydown', e => {
    if (e.target.closest('input, textarea')) return
    if (e.key === 'ArrowRight') { stop(); go(i + 1); e.preventDefault() }
    if (e.key === 'ArrowLeft') { stop(); go(i - 1); e.preventDefault() }
  })
  // Follow the packet by default only where the whole map would be too small to read
  // Size the map to fit under the bar in one screen, so scrolling the bar to the top shows everything.
  // Measured once (and on resize), not per step: a longer caption would make the map jump.
  // The page zooms .wrap on wide screens, so measure in screen pixels and convert back.
  const bar = $('.am-bar')
  const zoomOf = el => { if (el.currentCSSZoom) return el.currentCSSZoom; let z = 1; for (let e = el; e; e = e.parentElement) z *= parseFloat(getComputedStyle(e).zoom) || 1; return z }
  function fitHeight() {
    const z = zoomOf(vp), gap = 22 * z // the map's top margin plus a little room below it
    const css = Math.round((innerHeight - bar.getBoundingClientRect().height - gap) / z)
    root.style.setProperty('--am-fit', Math.max(300, css) + 'px')
  }
  fitHeight()
  let lastH = vp.clientHeight
  addEventListener('resize', () => { fitHeight(); if (vp.clientWidth && Math.abs(vp.clientHeight - lastH) > 2) { lastH = vp.clientHeight; follow.checked ? go(i) : fit(false) } })
  follow.checked = fitS() < 0.6
  let lastW = vp.clientWidth
  new ResizeObserver(() => { if (vp.clientWidth && Math.abs(vp.clientWidth - lastW) > 2) { lastW = vp.clientWidth; follow.checked ? go(i) : fit(false) } }).observe(vp)
  pick(TRACES[0].id); fitHeight(); fit(false) // again now the steps row is filled in
  // 🧭 Concept index: one chip per idea, grouped; a chip is a data-am link, handled by the section listener below
  const idx = (root.closest('section') || root).querySelector('.am-idx')
  if (idx) idx.innerHTML = CONCEPTS.map(([g, cs]) => `<div class="am-ig"><b>${g}</b><div>` +
    cs.map(([t, at]) => `<a href="#" data-am="${at}">${t}</a>`).join('') + '</div></div>').join('')
  root.awsMap = { go: k => { stop(); go(k) }, pick: id => { stop(); pick(id) }, fit, look, cam }
  // Links in the notes below the map ("🛒 step 14") jump to that step
  ;(root.closest('section') || root).addEventListener('click', e => {
    const a = e.target.closest('[data-am]'); if (!a) return
    e.preventDefault(); stop()
    const [t, k] = a.dataset.am.split(':'); pick(t); go(+k)
    root.querySelector('.am-bar').scrollIntoView({ block: 'start', behavior: reduce() ? 'auto' : 'smooth' })
  })
}
AWSMAP.mount = mount
})(typeof window !== 'undefined' ? window : globalThis)
