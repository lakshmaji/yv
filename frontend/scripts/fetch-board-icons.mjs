// Fetches the board's bundled icons from thesvg (https://thesvg.org), pinned
// to one commit so a re-run reproduces the same bytes, and writes them with a
// NOTICE that records each icon's licence as thesvg's registry declares it.
//
//   bun scripts/fetch-board-icons.mjs        (from frontend/)
//
// The SVGs are written byte-for-byte: the AWS Architecture Icons are
// CC BY-ND 2.0, which forbids derivatives, so nothing here may optimise,
// recolour or otherwise rewrite them.
import { copyFile, mkdir, rm, writeFile } from 'node:fs/promises';

const COMMIT = '254a12699a4389a66312affc9c067f16cf9b9b90';
const RAW = `https://raw.githubusercontent.com/glincker/thesvg/${COMMIT}`;
const OUT = new URL('../src/board/catalog/icons/', import.meta.url);

// yv catalog id → where its icon comes from. This table is the only place
// that knows the source: the app and saved boards name icons by catalog id
// (the files are written as <catalog id>.svg), so moving to another icon
// library — or our own — means changing this table and this script, nothing else.
export const ICONS = {
  'aws.route53': { slug: 'aws-amazon-route-53', variant: 'default' },
  'aws.cloudfront': { slug: 'aws-amazon-cloudfront', variant: 'default' },
  'aws.waf': { slug: 'aws-aws-waf', variant: 'default' },
  'aws.api-gateway': { slug: 'aws-amazon-api-gateway', variant: 'default' },
  'aws.alb': { slug: 'aws-res-elastic-load-balancing-application-load-balancer', variant: 'default' },
  'aws.nlb': { slug: 'aws-res-elastic-load-balancing-network-load-balancer', variant: 'default' },
  'aws.vpc': { slug: 'aws-amazon-virtual-private-cloud', variant: 'default' },
  'aws.subnet': { slug: 'aws-group-private-subnet', variant: 'default' },
  'aws.eks': { slug: 'aws-amazon-elastic-kubernetes-service', variant: 'default' },
  'aws.eks-nodegroup': { slug: 'k8s-worker-node', variant: 'default' },
  'aws.eks-pod': { slug: 'k8s-pod', variant: 'default' },
  'aws.ecs-service': { slug: 'aws-amazon-elastic-container-service', variant: 'default' },
  'aws.lambda': { slug: 'aws-aws-lambda', variant: 'default' },
  'aws.ec2': { slug: 'aws-amazon-ec2', variant: 'default' },
  'aws.rds': { slug: 'aws-amazon-rds', variant: 'default' },
  'aws.dynamodb': { slug: 'aws-amazon-dynamodb', variant: 'default' },
  'aws.elasticache': { slug: 'aws-amazon-elasticache', variant: 'default' },
  'aws.s3': { slug: 'aws-amazon-simple-storage-service', variant: 'default' },
  'aws.sqs': { slug: 'aws-amazon-simple-queue-service', variant: 'default' },
  'aws.sns': { slug: 'aws-amazon-simple-notification-service', variant: 'default' },
  'aws.eventbridge': { slug: 'aws-amazon-eventbridge', variant: 'default' },
  'aws.kinesis': { slug: 'aws-amazon-kinesis', variant: 'default' },
  'aws.msk': { slug: 'aws-amazon-managed-streaming-for-apache-kafka', variant: 'default' },
  'aws.cognito': { slug: 'aws-amazon-cognito', variant: 'default' },
  'aws.step-functions': { slug: 'aws-aws-step-functions', variant: 'default' },
  'generic.traefik': { slug: 'traefik', variant: 'default' },
  'generic.nginx': { slug: 'nginx', variant: 'default' },
  'generic.grpc-service': { slug: 'grpc', variant: 'default' },
  'generic.cron-job': { slug: 'k8s-cronjob', variant: 'default' },
  'generic.kafka': { slug: 'apache-kafka', variant: 'default' },
  'generic.rabbitmq': { slug: 'rabbitmq', variant: 'default' },
  'generic.nats': { slug: 'natsdotio', variant: 'default' },
  'generic.redis': { slug: 'redis', variant: 'default' },
  'generic.postgres': { slug: 'postgresql', variant: 'default' },
  'generic.oidc': { slug: 'openid', variant: 'default' },
  'k8s.pod': { slug: 'k8s-pod', variant: 'default' },
  'k8s.deployment': { slug: 'k8s-deployment', variant: 'default' },
  'k8s.replicaset': { slug: 'k8s-replicaset', variant: 'default' },
  'k8s.statefulset': { slug: 'k8s-statefulset', variant: 'default' },
  'k8s.daemonset': { slug: 'k8s-daemonset', variant: 'default' },
  'k8s.job': { slug: 'k8s-job', variant: 'default' },
  'k8s.cronjob': { slug: 'k8s-cronjob', variant: 'default' },
  'k8s.service': { slug: 'k8s-service', variant: 'default' },
  'k8s.ingress': { slug: 'k8s-ingress', variant: 'default' },
  'k8s.networkpolicy': { slug: 'k8s-networkpolicy', variant: 'default' },
  'k8s.endpoints': { slug: 'k8s-endpoints', variant: 'default' },
  'k8s.configmap': { slug: 'k8s-configmap', variant: 'default' },
  'k8s.secret': { slug: 'k8s-secret', variant: 'default' },
  'k8s.pv': { slug: 'k8s-persistentvolume', variant: 'default' },
  'k8s.pvc': { slug: 'k8s-persistentvolumeclaim', variant: 'default' },
  'k8s.storageclass': { slug: 'k8s-storageclass', variant: 'default' },
  'k8s.volume': { slug: 'k8s-volume', variant: 'default' },
  'k8s.namespace': { slug: 'k8s-namespace', variant: 'default' },
  'k8s.node': { slug: 'k8s-worker-node', variant: 'default' },
  'k8s.control-plane': { slug: 'k8s-control-plane-node', variant: 'default' },
  'k8s.api-server': { slug: 'k8s-api-server', variant: 'default' },
  'k8s.hpa': { slug: 'k8s-horizontalpodautoscaler', variant: 'default' },
  'k8s.serviceaccount': { slug: 'k8s-serviceaccount', variant: 'default' },
  'k8s.role': { slug: 'k8s-role', variant: 'default' },
  'k8s.rolebinding': { slug: 'k8s-rolebinding', variant: 'default' },
  'k8s.crd': { slug: 'k8s-customresourcedefinition', variant: 'default' },
  'tech.go': { slug: 'go', variant: 'default' },
  'tech.html': { slug: 'html5', variant: 'default' },
  'tech.css': { slug: 'css', variant: 'default' },
  'tech.javascript': { slug: 'javascript', variant: 'default' },
  'tech.typescript': { slug: 'typescript', variant: 'default' },
  'tech.python': { slug: 'python', variant: 'default' },
  'tech.java': { slug: 'java', variant: 'default' },
  'tech.kotlin': { slug: 'kotlin', variant: 'default' },
  'tech.swift': { slug: 'swift', variant: 'default' },
  'tech.csharp': { slug: 'csharp', variant: 'default' },
  'tech.c': { slug: 'c', variant: 'default' },
  'tech.cpp': { slug: 'cplusplus', variant: 'default' },
  'tech.rust': { slug: 'rust', variant: 'default' },
  'tech.ruby': { slug: 'ruby', variant: 'default' },
  'tech.php': { slug: 'php', variant: 'default' },
  'tech.dart': { slug: 'dart', variant: 'default' },
  'tech.scala': { slug: 'scala', variant: 'default' },
  'tech.elixir': { slug: 'elixir', variant: 'default' },
  'tech.nodejs': { slug: 'nodedotjs', variant: 'default' },
  'tech.deno': { slug: 'deno', variant: 'default' },
  'tech.bun': { slug: 'bun', variant: 'default' },
  'tech.dotnet': { slug: 'dotnet', variant: 'default' },
  'tech.react': { slug: 'react', variant: 'default' },
  'tech.vue': { slug: 'vue', variant: 'default' },
  'tech.angular': { slug: 'angular', variant: 'default' },
  'tech.svelte': { slug: 'svelte', variant: 'default' },
  'tech.solid': { slug: 'solid', variant: 'default' },
  'tech.nextjs': { slug: 'nextdotjs', variant: 'default' },
  'tech.django': { slug: 'django', variant: 'default' },
  'tech.flask': { slug: 'flask', variant: 'default' },
  'tech.fastapi': { slug: 'fastapi', variant: 'default' },
  'tech.spring': { slug: 'spring', variant: 'default' },
  'tech.laravel': { slug: 'laravel', variant: 'default' },
  'tech.express': { slug: 'express', variant: 'default' },
  'tech.nestjs': { slug: 'nestjs', variant: 'default' },
  'tech.flutter': { slug: 'flutter', variant: 'default' },
  'tech.graphql': { slug: 'graphql', variant: 'default' },
  'tech.mysql': { slug: 'mysql', variant: 'default' },
  'tech.mongodb': { slug: 'mongodb', variant: 'default' },
  'tech.sqlite': { slug: 'sqlite', variant: 'default' },
};

// Line-art icons drawn for yv, kept beside this script in board-icons/ and
// copied as they are. They are yv's own, under yv's licence.
export const DRAWN = {
  'generic.person': 'User',
  'generic.desktop': 'Desktop computer',
  'generic.browser': 'Web browser',
  'generic.android-phone': 'Android phone',
  'generic.tablet': 'Tablet',
  'generic.ipad': 'iPad',
  'generic.payment-terminal': 'Payment terminal',
};
const DRAWN_DIR = new URL('./board-icons/', import.meta.url);

// Creative Commons licences require the notice to carry a URI to the licence
// and, where practicable, to the licensed material (CC BY 4.0 §3(a)(1)), so
// every CC row links its legal code and its file at the pinned commit. A CC
// licence missing here stops the run rather than bundle an icon without it.
const CC_LEGALCODE = {
  'CC0-1.0': 'https://creativecommons.org/publicdomain/zero/1.0/legalcode',
  'CC-BY-4.0': 'https://creativecommons.org/licenses/by/4.0/legalcode',
  'CC-BY-SA-2.5': 'https://creativecommons.org/licenses/by-sa/2.5/legalcode',
  'CC-BY-SA-4.0': 'https://creativecommons.org/licenses/by-sa/4.0/legalcode',
  'CC-BY-ND-2.0': 'https://creativecommons.org/licenses/by-nd/2.0/legalcode',
};
const licenceCell = (slug, licence) => {
  if (!licence.startsWith('CC')) return licence;
  const uri = CC_LEGALCODE[licence];
  if (!uri) throw new Error(`${slug}: ${licence} has no legal code URI in CC_LEGALCODE`);
  return `[${licence}](${uri})`;
};

const get = async (path) => {
  const res = await fetch(`${RAW}/${path}`);
  if (!res.ok) throw new Error(`${path}: HTTP ${res.status}`);
  return res;
};

const registry = await (await get('src/data/icons.json')).json();
const bySlug = new Map(registry.map((i) => [i.slug, i]));

// Start clean so an icon dropped from the table does not linger on disk.
await rm(OUT, { recursive: true, force: true });
await mkdir(OUT, { recursive: true });
const rows = [];
for (const [id, { slug, variant }] of Object.entries(ICONS)) {
  const meta = bySlug.get(slug);
  if (!meta) throw new Error(`${slug} is not in thesvg's registry at ${COMMIT}`);
  if (!meta.license) throw new Error(`${slug} has no declared licence; refusing to bundle it`);
  const path = meta.variants?.[variant];
  if (!path) throw new Error(`${slug} has no ${variant} variant`);
  const svg = Buffer.from(await (await get(`public${path}`)).arrayBuffer());
  await writeFile(new URL(`${id}.svg`, OUT), svg);
  const source = `https://github.com/glincker/thesvg/blob/${COMMIT}/public${path}`;
  rows.push(`| \`${id}.svg\` | ${meta.title} (thesvg \`${slug}\`) | ${licenceCell(slug, meta.license)} | ${source} | ${meta.url ?? ''} |`);
}
for (const [id, title] of Object.entries(DRAWN)) {
  await copyFile(new URL(`${id}.svg`, DRAWN_DIR), new URL(`${id}.svg`, OUT));
  rows.push(`| \`${id}.svg\` | ${title} (drawn for yv) | MIT | \`frontend/scripts/board-icons/${id}.svg\` | |`);
}

const notice = `# Bundled board icons

Fetched by \`frontend/scripts/fetch-board-icons.mjs\` from
[thesvg](https://thesvg.org) (repository \`glincker/thesvg\`, commit
\`${COMMIT}\`), byte-for-byte. Licences are the ones thesvg's registry
(\`src/data/icons.json\`) declares for each icon at that commit.

**Do not edit these files.** The AWS Architecture Icons are licensed
CC BY-ND 2.0 (no derivatives): they are shipped unmodified, and any change —
optimising, recolouring, cropping — is a derivative. Re-run the script instead.

- **AWS Architecture Icons** © Amazon Web Services, Inc. or its affiliates,
  CC BY-ND 2.0 (https://creativecommons.org/licenses/by-nd/2.0/). See
  https://aws.amazon.com/architecture/icons/.
- **Kubernetes icons** (\`k8s-*\`) from the Kubernetes community icon set, Apache-2.0.
- **Device and user icons** marked "drawn for yv" are yv's own line art, from
  \`frontend/scripts/board-icons/\`, MIT like the rest of yv.
- Product logos are trademarks of their respective owners, used only to
  identify the component they name. Their use implies no endorsement.

Each Creative Commons row links its licence's legal code, and every thesvg
row links the file it was fetched from.

| File | Icon | Licence | Source | Product |
|---|---|---|---|---|
${rows.join('\n')}
`;
await writeFile(new URL('NOTICE.md', OUT), notice);
console.log(`wrote ${rows.length} icons and NOTICE.md`);
