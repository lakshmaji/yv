// Fetches the board's bundled icons from thesvg (https://thesvg.org), pinned
// to one commit so a re-run reproduces the same bytes, and writes them with a
// NOTICE that records each icon's licence as thesvg's registry declares it.
//
//   bun scripts/fetch-board-icons.mjs        (from frontend/)
//
// The SVGs are written byte-for-byte: the AWS Architecture Icons are
// CC BY-ND 2.0, which forbids derivatives, so nothing here may optimise,
// recolour or otherwise rewrite them.
import { mkdir, writeFile } from 'node:fs/promises';

const COMMIT = '254a12699a4389a66312affc9c067f16cf9b9b90';
const RAW = `https://raw.githubusercontent.com/glincker/thesvg/${COMMIT}`;
const OUT = new URL('../src/board/catalog/icons/', import.meta.url);

// thesvg slug → the variant to ship. Brand marks use the default variant.
export const ICONS = {
  'aws-amazon-route-53': 'default',
  'aws-amazon-cloudfront': 'default',
  'aws-aws-waf': 'default',
  'aws-amazon-api-gateway': 'default',
  'aws-res-elastic-load-balancing-application-load-balancer': 'default',
  'aws-res-elastic-load-balancing-network-load-balancer': 'default',
  'aws-amazon-virtual-private-cloud': 'default',
  'aws-group-private-subnet': 'default',
  'aws-amazon-elastic-kubernetes-service': 'default',
  'aws-amazon-elastic-container-service': 'default',
  'aws-aws-lambda': 'default',
  'aws-amazon-ec2': 'default',
  'aws-amazon-rds': 'default',
  'aws-amazon-dynamodb': 'default',
  'aws-amazon-elasticache': 'default',
  'aws-amazon-simple-storage-service': 'default',
  'aws-amazon-simple-queue-service': 'default',
  'aws-amazon-simple-notification-service': 'default',
  'aws-amazon-eventbridge': 'default',
  'aws-amazon-kinesis': 'default',
  'aws-amazon-managed-streaming-for-apache-kafka': 'default',
  'aws-amazon-cognito': 'default',
  'aws-aws-step-functions': 'default',
  'k8s-worker-node': 'default',
  'k8s-pod': 'default',
  'k8s-cronjob': 'default',
  traefik: 'default',
  nginx: 'default',
  grpc: 'default',
  'apache-kafka': 'default',
  rabbitmq: 'default',
  redis: 'default',
  postgresql: 'default',
  openid: 'default',
};

const get = async (path) => {
  const res = await fetch(`${RAW}/${path}`);
  if (!res.ok) throw new Error(`${path}: HTTP ${res.status}`);
  return res;
};

const registry = await (await get('src/data/icons.json')).json();
const bySlug = new Map(registry.map((i) => [i.slug, i]));

await mkdir(OUT, { recursive: true });
const rows = [];
for (const [slug, variant] of Object.entries(ICONS)) {
  const meta = bySlug.get(slug);
  if (!meta) throw new Error(`${slug} is not in thesvg's registry at ${COMMIT}`);
  if (!meta.license) throw new Error(`${slug} has no declared licence; refusing to bundle it`);
  const path = meta.variants?.[variant];
  if (!path) throw new Error(`${slug} has no ${variant} variant`);
  const svg = Buffer.from(await (await get(`public${path}`)).arrayBuffer());
  await writeFile(new URL(`${slug}.svg`, OUT), svg);
  rows.push(`| \`${slug}.svg\` | ${meta.title} | ${meta.license} | ${meta.url ?? ''} |`);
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
- Product logos are trademarks of their respective owners, used only to
  identify the component they name. Their use implies no endorsement.

| File | Icon | Licence | Product |
|---|---|---|---|
${rows.join('\n')}
`;
await writeFile(new URL('NOTICE.md', OUT), notice);
console.log(`wrote ${rows.length} icons and NOTICE.md`);
