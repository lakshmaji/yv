// Kubernetes objects, one entry per resource kind, so a board can tell a pod
// from the secret it mounts or the service in front of it. Icons are the
// Kubernetes community set, the same artwork `kubectl` users know.
import type { CatalogEntry, Provider } from './types';

const e = (x: Omit<CatalogEntry, 'provider' | 'defaults'> & Partial<Pick<CatalogEntry, 'defaults'>>): CatalogEntry =>
  ({ provider: 'k8s', defaults: [], ...x });

export const kubernetes: Provider = {
  id: 'k8s',
  label: 'Kubernetes',
  entries: [
    // Workloads
    e({ id: 'k8s.pod', category: 'Workloads', label: 'Pod', badge: 'POD', kind: 'pod', level: 'component', protocols: ['http'], latencyMs: 6,
      description: 'One or more containers scheduled together, sharing a network and volumes.' }),
    e({ id: 'k8s.deployment', category: 'Workloads', label: 'Deployment', badge: 'DEP', kind: 'service', level: 'container', protocols: ['http'], latencyMs: 0, holds: true,
      description: 'Keeps a number of identical, stateless pods running and rolls out new versions.' }),
    e({ id: 'k8s.replicaset', category: 'Workloads', label: 'ReplicaSet', badge: 'RS', kind: 'service', level: 'container', protocols: ['http'], latencyMs: 0, holds: true,
      description: 'The set of identical pods a Deployment owns.' }),
    e({ id: 'k8s.statefulset', category: 'Workloads', label: 'StatefulSet', badge: 'STS', kind: 'service', level: 'container', protocols: ['tcp'], latencyMs: 0, holds: true,
      description: 'Pods with stable names and their own storage, for databases and brokers.' }),
    e({ id: 'k8s.daemonset', category: 'Workloads', label: 'DaemonSet', badge: 'DS', kind: 'service', level: 'container', protocols: ['http'], latencyMs: 0, holds: true,
      description: 'One pod on every node: log shippers, agents, CNI.' }),
    e({ id: 'k8s.job', category: 'Workloads', label: 'Job', badge: 'JOB', kind: 'job', level: 'container', protocols: ['http'], latencyMs: 30,
      description: 'Runs pods until a task completes.' }),
    e({ id: 'k8s.cronjob', category: 'Workloads', label: 'CronJob', badge: 'CRON', kind: 'job', level: 'container', protocols: ['http'], latencyMs: 30,
      description: 'Starts a Job on a schedule.',
      defaults: [{ name: 'scheduled', ops: [{ op: 'setMeta', args: { key: 'trigger', value: 'schedule' } }] }] }),
    e({ id: 'k8s.hpa', category: 'Workloads', label: 'HorizontalPodAutoscaler', badge: 'HPA', kind: 'orchestrator', level: 'container', protocols: ['http'], latencyMs: 0,
      description: 'Scales a workload\'s pod count with load.' }),
    // Networking
    e({ id: 'k8s.service', category: 'Networking', label: 'Service', badge: 'SVC', kind: 'lb', level: 'container', protocols: ['http'], latencyMs: 1,
      description: 'A stable name and virtual IP in front of a set of pods, spreading calls across them.' }),
    e({ id: 'k8s.ingress', category: 'Networking', label: 'Ingress', badge: 'ING', kind: 'ingress', level: 'container', protocols: ['http'], latencyMs: 2,
      description: 'Routes outside HTTP traffic to services by host and path.' }),
    e({ id: 'k8s.endpoints', category: 'Networking', label: 'Endpoints', badge: 'EP', kind: 'network', level: 'component', protocols: ['http'], latencyMs: 0,
      description: 'The pod addresses currently behind a Service.' }),
    e({ id: 'k8s.networkpolicy', category: 'Networking', label: 'NetworkPolicy', badge: 'NP', kind: 'waf', level: 'container', protocols: ['tcp'], latencyMs: 0,
      description: 'Which pods may talk to which; traffic it does not allow is dropped.' }),
    // Config & storage
    e({ id: 'k8s.configmap', category: 'Config & storage', label: 'ConfigMap', badge: 'CM', kind: 'store', level: 'component', protocols: ['file'], latencyMs: 0,
      description: 'Non-secret configuration, mounted as files or set as environment variables.' }),
    e({ id: 'k8s.secret', category: 'Config & storage', label: 'Secret', badge: 'SEC', kind: 'store', level: 'component', protocols: ['file'], latencyMs: 0,
      description: 'Credentials, tokens and keys, mounted into pods that are allowed to read them.' }),
    e({ id: 'k8s.pvc', category: 'Config & storage', label: 'PersistentVolumeClaim', badge: 'PVC', kind: 'store', level: 'component', protocols: ['file'], latencyMs: 2,
      description: 'A pod\'s request for durable storage.' }),
    e({ id: 'k8s.pv', category: 'Config & storage', label: 'PersistentVolume', badge: 'PV', kind: 'store', level: 'container', protocols: ['file'], latencyMs: 2,
      description: 'A piece of durable storage a claim is bound to.' }),
    e({ id: 'k8s.storageclass', category: 'Config & storage', label: 'StorageClass', badge: 'SC', kind: 'store', level: 'container', protocols: ['file'], latencyMs: 0,
      description: 'How volumes of a kind are provisioned (disk type, replication).' }),
    e({ id: 'k8s.volume', category: 'Config & storage', label: 'Volume', badge: 'VOL', kind: 'store', level: 'component', protocols: ['file'], latencyMs: 1,
      description: 'A directory mounted into a pod\'s containers.' }),
    // Cluster
    e({ id: 'k8s.namespace', category: 'Cluster', label: 'Namespace', badge: 'NS', kind: 'network', level: 'container', protocols: ['http'], latencyMs: 0, holds: true,
      description: 'A named slice of the cluster that holds its own workloads, services and secrets.' }),
    e({ id: 'k8s.node', category: 'Cluster', label: 'Worker node', badge: 'NODE', kind: 'vm', level: 'container', protocols: ['http'], latencyMs: 0, holds: true,
      description: 'A machine that runs pods.' }),
    e({ id: 'k8s.control-plane', category: 'Cluster', label: 'Control plane node', badge: 'CP', kind: 'cluster', level: 'container', protocols: ['https'], latencyMs: 0, holds: true,
      description: 'Runs the API server, scheduler, controllers and etcd.' }),
    e({ id: 'k8s.api-server', category: 'Cluster', label: 'API server', badge: 'API', kind: 'gateway', level: 'component', protocols: ['https'], latencyMs: 3,
      description: 'The front door to the cluster: every kubectl call and controller goes through it.',
      defaults: [{ name: 'authenticate and throttle', ops: [
        { op: 'authCheck', args: { header: 'authorization' } },
        { op: 'rateLimit', args: { rejectRate: 0.01 } },
      ] }] }),
    e({ id: 'k8s.crd', category: 'Cluster', label: 'CustomResourceDefinition', badge: 'CRD', kind: 'store', level: 'component', protocols: ['https'], latencyMs: 0,
      description: 'A resource type an operator adds to the cluster.' }),
    // Access
    e({ id: 'k8s.serviceaccount', category: 'Access', label: 'ServiceAccount', badge: 'SA', kind: 'identity', level: 'component', protocols: ['https'], latencyMs: 0,
      description: 'The identity a pod runs as when it calls the API server or a cloud.',
      defaults: [{ name: 'RBAC', ops: [{ op: 'authCheck', args: { header: 'authorization' } }] }] }),
    e({ id: 'k8s.role', category: 'Access', label: 'Role', badge: 'ROLE', kind: 'identity', level: 'component', protocols: ['https'], latencyMs: 0,
      description: 'What may be done to which resources in a namespace.',
      defaults: [{ name: 'RBAC', ops: [{ op: 'authCheck', args: { header: 'authorization' } }] }] }),
    e({ id: 'k8s.rolebinding', category: 'Access', label: 'RoleBinding', badge: 'RB', kind: 'identity', level: 'component', protocols: ['https'], latencyMs: 0,
      description: 'Grants a Role to a ServiceAccount, user or group.',
      defaults: [{ name: 'RBAC', ops: [{ op: 'authCheck', args: { header: 'authorization' } }] }] }),
  ],
};
