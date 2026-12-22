import type { C4Level, Transform } from '../../types';

/** What a component is, which decides its look and its default behaviour. */
export type ComponentKind =
  | 'person' | 'external' | 'dns' | 'cdn' | 'waf' | 'gateway' | 'lb' | 'ingress'
  | 'network' | 'cluster' | 'service' | 'pod' | 'function' | 'vm' | 'worker' | 'job'
  | 'queue' | 'topic' | 'stream' | 'cache' | 'db' | 'store' | 'identity' | 'ws' | 'orchestrator' | 'device';

/** Every kind, for pickers. The compiler fails if one above is missing here. */
export const COMPONENT_KINDS = [
  'person', 'external', 'dns', 'cdn', 'waf', 'gateway', 'lb', 'ingress',
  'network', 'cluster', 'service', 'pod', 'function', 'vm', 'worker', 'job',
  'queue', 'topic', 'stream', 'cache', 'db', 'store', 'identity', 'ws', 'orchestrator', 'device',
] as const satisfies readonly ComponentKind[];
const allKindsListed: [Exclude<ComponentKind, (typeof COMPONENT_KINDS)[number]>] extends [never] ? true : false = true;
void allKindsListed;

export type ProviderId = 'aws' | 'k8s' | 'generic' | 'tech' | 'custom';

export interface CatalogEntry {
  /** provider.name — stored on the element as catalogId. */
  id: string;
  provider: ProviderId;
  label: string;
  /** Up to four characters drawn as the node's badge when it has no icon. */
  badge: string;
  /** The palette group inside its provider: "Databases", "Integration"… */
  category: string;
  kind: ComponentKind;
  /** The C4 level it is usually drawn at; clamped to its parent's when placed. */
  level: C4Level;
  description: string;
  /** Protocols it speaks; the first is the default for a new outgoing relation. */
  protocols: string[];
  /** Simulated time a packet spends here, before any delay op. */
  latencyMs: number;
  /** Usually holds other elements (a cluster, a VPC). */
  holds?: boolean;
  /** Behaviour for free: transforms a new element starts with, ids assigned on placement. */
  defaults: Omit<Transform, 'id'>[];
  /** A user's own icon (a data: URL); bundled icons are found by id instead. */
  iconUrl?: string;
}

export interface Provider {
  id: ProviderId;
  label: string;
  entries: CatalogEntry[];
}
