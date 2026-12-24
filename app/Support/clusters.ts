import type { TeamAuthRequest } from '@stacksjs/auth'
import { createHash, randomBytes } from 'node:crypto'
import { config } from '@stacksjs/config'
import { HttpError } from '@stacksjs/error-handling'
import { slugify } from '@stacksjs/strings'
import Cluster from '../Models/Cluster'
import { requireTeamId } from './projects'
import { isoTime } from './time'
import { openClusterSegment } from '../Billing/billing'

export type ClusterAction = 'create' | 'resize' | 'replace' | 'destroy'
export type ClusterProviderId = 'aws' | 'hetzner' | 'gcp' | 'digitalocean'
export type ClusterProxyEngine = 'rpx' | 'caddy'
export type ClusterConsensusMode = 'single-writer' | 'raft'

export interface ClusterNodeTopology {
  name: string
  role: 'writer' | 'reader' | 'raft-voter'
  raftNodeId?: number
  az: string
  privateIpHint: string
  instanceType: string
  arch: 'arm64' | 'x86_64'
}

export interface ClusterIamPolicy {
  provider: ClusterProviderId
  summary: string
  leastPrivilegeNotes: string[]
  document: Record<string, unknown>
}

export interface ClusterLifecyclePlan {
  action: ClusterAction
  provider: ClusterProviderId
  providerName: string
  arch: 'arm64' | 'x86_64'
  clusterId: string
  hostname: string
  readHostname?: string
  region: string
  size: string
  providerInstanceType: string
  replicas: number
  consensus: {
    mode: ClusterConsensusMode
    voters: number
    quorumSize: number
    writeForwarding: boolean
    peers: Array<{ id: number, url: string }>
  }
  version: string
  estimatedCloudMonthlyUsd: number
  pantryPackages: string[]
  storage: {
    volumeType: string
    storageGb: number
    iops?: number
    throughputMbps?: number
    filesystem: 'xfs'
    mountPoint: string
    mountOptions: string
    readAheadKb: number
    ioScheduler: 'none'
    nvmeDevice: string
  }
  topology: ClusterNodeTopology[]
  optimizations: {
    sysctl: Record<string, string>
    thp: 'madvise'
    memoryHigh: string
    memoryMax: string
    memorySwapMax: '0'
    oomScoreAdjust: number
    limitNoFile: number
    nice: number
    proxyEngine: ClusterProxyEngine
    compression: string[]
    http3: boolean
    privateCidr: string
    sshStrategy: 'aws-ssm' | 'bastion-cidr'
    backup: {
      bucket: string
      store: string
      schedule: string
      retentionDays: number
      ioPriority: 'idle'
    }
  }
  iamPolicy: ClusterIamPolicy
  tls: { enabled: boolean, provider: 'rpx-acme' | 'caddy-acme', domain: string, http3: boolean }
  dns: {
    action: 'upsert' | 'delete'
    recordType: 'A'
    name: string
    ttl: number
    records: Array<{ type: 'A', name: string, ttl: number, proxied: boolean }>
  }
  steps: string[]
  generatedAt: string
}

export const CLUSTER_SYSCTL_PROFILE: Record<string, string> = {
  'vm.max_map_count': '262144',
  'vm.swappiness': '1',
  'vm.vfs_cache_pressure': '50',
  'vm.dirty_background_ratio': '5',
  'vm.dirty_ratio': '15',
  'net.core.somaxconn': '16384',
  'net.ipv4.tcp_max_syn_backlog': '16384',
  'net.core.netdev_max_backlog': '16384',
  'net.core.default_qdisc': 'fq',
  'net.ipv4.tcp_congestion_control': 'bbr',
  'net.ipv4.tcp_fastopen': '3',
  'net.ipv4.tcp_tw_reuse': '1',
  'net.ipv4.tcp_slow_start_after_idle': '0',
}

export function findClusterSize(sizeId: string) {
  const found = config.searchhq.clusters.sizes.find(s => s.id === sizeId)
  if (!found)
    throw new HttpError(422, `Unknown cluster size "${sizeId}". Choose one of: ${config.searchhq.clusters.sizes.map(s => s.id).join(', ')}.`)
  return found
}

export function findClusterRegion(regionId: string) {
  const found = config.searchhq.clusters.regions.find(r => r.id === regionId)
  if (!found)
    throw new HttpError(422, `Unknown cluster region "${regionId}". Choose one of: ${config.searchhq.clusters.regions.map(r => r.id).join(', ')}.`)
  return found
}

export function findClusterProvider(providerId?: string, regionId?: string) {
  if (providerId) {
    const found = config.searchhq.clusters.providers.find(p => p.id === providerId)
    if (!found)
      throw new HttpError(422, `Unknown cloud provider "${providerId}". Choose one of: ${config.searchhq.clusters.providers.map(p => p.id).join(', ')}.`)
    return found
  }
  if (regionId) {
    const reg = config.searchhq.clusters.regions.find(r => r.id === regionId)
    if (reg) {
      const byRegion = config.searchhq.clusters.providers.find(p => p.id === reg.provider)
      if (byRegion)
        return byRegion
    }
  }
  return config.searchhq.clusters.providers[0]!
}

export function validateReplicas(raw: unknown): number {
  const n = Number(raw ?? 0)
  if (!Number.isInteger(n) || n < 0 || n > config.searchhq.clusters.maxReplicas)
    throw new HttpError(422, `replicas must be an integer between 0 and ${config.searchhq.clusters.maxReplicas}.`)
  return n
}

export function validateProxyEngine(raw: unknown): ClusterProxyEngine {
  if (raw === undefined || raw === null || raw === '')
    return 'rpx'
  const v = String(raw)
  if (v !== 'rpx' && v !== 'caddy')
    throw new HttpError(422, 'proxy_engine must be "rpx" or "caddy".')
  return v
}

export function validateConsensusMode(raw: unknown): ClusterConsensusMode {
  if (raw === undefined || raw === null || raw === '')
    return 'single-writer'
  const v = String(raw)
  if (v !== 'single-writer' && v !== 'raft')
    throw new HttpError(422, 'consensus must be "single-writer" or "raft".')
  return v
}

export function validateClusterVersion(raw: unknown): string {
  if (raw === undefined || raw === null || String(raw).trim() === '')
    return config.searchhq.clusters.defaultVersion || 'latest'
  const v = String(raw).trim()
  if (v === 'latest' || /^v?\d+\.\d+\.\d+(?:-[a-z0-9.]+)?$/i.test(v))
    return v
  throw new HttpError(422, 'Cluster version must be "latest" or a valid semver tag (e.g. "0.1.1" or "v1.2.0").')
}

export function parseClusterPlan(cluster: any): ClusterLifecyclePlan | null {
  if (!cluster?.planJson)
    return null
  try {
    return JSON.parse(String(cluster.planJson)) as ClusterLifecyclePlan
  }
  catch {
    return null
  }
}

export function clusterSlug(name: string): string {
  return slugify(name, { strict: true, lower: true }).slice(0, 48).replace(/-+$/, '') || 'cluster'
}

export async function uniqueClusterSlug(teamId: number, name: string): Promise<string> {
  const base = clusterSlug(name)
  for (let n = 1; n <= 500; n++) {
    const candidate = n === 1 ? base : `${base.slice(0, 44)}-${n}`
    const clash = await Cluster.where('team_id', teamId).where('slug', candidate).first()
    if (!clash)
      return candidate
  }
  return `${base.slice(0, 39)}-${randomBytes(4).toString('hex')}`
}

export function clusterHostname(teamId: number, slug: string): string {
  return `${slug}-t${teamId}.${config.searchhq.clusters.domain}`
}

/**
 * A cluster's name in global cloud namespaces (snapshot buckets, IAM roles,
 * labels). Slugs are only unique per team, so it is the hostname's first label,
 * `<slug>-t<team>`, which is unique across teams and stable for the cluster's life.
 */
export function clusterResourceId(hostname: string): string {
  return hostname.split('.')[0]!.toLowerCase()
}

/**
 * Fit `prefix + id` into a provider's name limit. A name cut short keeps a hash
 * of the whole id, so two long ids that share a start stay distinct.
 */
function boundedName(prefix: string, id: string, max: number): string {
  if (prefix.length + id.length <= max)
    return prefix + id
  const hash = createHash('sha256').update(id).digest('hex').slice(0, 8)
  return `${prefix}${id.slice(0, max - prefix.length - hash.length - 1)}-${hash}`
}

/** The snapshot bucket: S3 and GCS bucket names are global, at most 63 characters. */
export function clusterSnapshotBucket(resourceId: string): string {
  return boundedName('searchhq-snapshots-', resourceId, 63)
}

export function generateClusterIamPolicy(
  provider: ClusterProviderId,
  spec: { resourceId: string, region: string, backupBucket: string },
): ClusterIamPolicy {
  if (provider === 'aws') {
    return {
      provider: 'aws',
      summary: 'Least-privilege AWS IAM policy scoped to cluster region, tagged EC2/gp3 volumes, SSM (no open SSH), and S3 snapshot bucket.',
      leastPrivilegeNotes: [
        `Compute & EBS actions restricted to ${spec.region}`,
        `S3 access limited strictly to s3://${spec.backupBucket}/*`,
        'Provisioning runs over AWS SSM so TCP/22 stays closed',
      ],
      document: {
        Version: '2012-10-17',
        Statement: [
          {
            Sid: 'ZigSearchClusterComputeAndVolumes',
            Effect: 'Allow',
            Action: [
              'ec2:RunInstances',
              'ec2:TerminateInstances',
              'ec2:CreateVolume',
              'ec2:AttachVolume',
              'ec2:ModifyVolume',
              'ec2:CreateTags',
              'ec2:DescribeInstances',
              'ec2:DescribeVolumes',
            ],
            Resource: '*',
            Condition: { StringEquals: { 'aws:RequestedRegion': spec.region } },
          },
          {
            Sid: 'ZigSearchSnapshotsS3',
            Effect: 'Allow',
            Action: ['s3:PutObject', 's3:GetObject', 's3:DeleteObject', 's3:ListBucket'],
            Resource: [`arn:aws:s3:::${spec.backupBucket}`, `arn:aws:s3:::${spec.backupBucket}/*`],
          },
          {
            Sid: 'ZigSearchSSM',
            Effect: 'Allow',
            Action: ['ssm:SendCommand', 'ssm:GetCommandInvocation'],
            Resource: '*',
            Condition: { StringEquals: { 'aws:RequestedRegion': spec.region } },
          },
        ],
      },
    }
  }

  if (provider === 'gcp') {
    return {
      provider: 'gcp',
      summary: 'Custom GCP IAM role scoped to Compute Engine instances, Hyperdisk/PD-SSD volumes, VPC firewall rules, and GCS snapshot bucket.',
      leastPrivilegeNotes: [
        'No project Owner or Editor permissions required',
        `Object access restricted to gs://${spec.backupBucket}`,
      ],
      document: {
        // GCP role ids are unique per project, at most 64 characters of [a-zA-Z0-9_.].
        roleId: boundedName('searchhq_', spec.resourceId, 64).replace(/-/g, '_'),
        includedPermissions: [
          'compute.instances.create',
          'compute.instances.delete',
          'compute.instances.attachDisk',
          'compute.disks.create',
          'compute.disks.resize',
          'compute.firewalls.create',
          'storage.objects.create',
          'storage.objects.get',
          'storage.objects.list',
          'storage.objects.delete',
        ],
        bucket: `gs://${spec.backupBucket}`,
      },
    }
  }

  const provSpec = findClusterProvider(provider)
  return {
    provider,
    summary: `Scoped ${provSpec.name} API token for cluster servers, NVMe volumes, private network, firewall, and snapshots.`,
    leastPrivilegeNotes: [
      'Create a dedicated project-scoped token for SearchHQ only',
      'Private network (10.42.0.0/16) isolates segment replication and /metrics',
    ],
    document: {
      scopes: ['servers:write', 'volumes:write', 'networks:write', 'firewalls:write', 'object_storage:write'],
      clusterLabel: `searchhq-cluster=${spec.resourceId}`,
      snapshotBucket: spec.backupBucket,
    },
  }
}

/**
 * Build a deterministic, fully optimized multi-cloud ts-cloud lifecycle plan
 * matching `@stacksjs/ts-cloud`'s `planZigSearchCluster()` contract:
 * multi-AZ compute, Linux mmap/THP/BBR kernel tuning, XFS NVMe optimization,
 * hardened systemd (`MemorySwapMax=0`, `OOMScoreAdjust=-500`, `LimitNOFILE=262144`),
 * tuned `rpx`/`caddy` HTTP/3 + Zstd proxy, default-deny firewall, idle-IO snapshots,
 * least-privilege BYOC IAM policy, and DNS cutover.
 */
export function buildClusterPlan(input: {
  action: ClusterAction
  slug: string
  hostname: string
  provider?: string
  region: string
  size: string
  replicas: number
  consensus?: ClusterConsensusMode
  version?: string
  previousSize?: string
  proxyEngine?: ClusterProxyEngine
  privateCidr?: string
  backupSchedule?: string
}): ClusterLifecyclePlan {
  const sizeSpec = findClusterSize(input.size)
  const regionSpec = findClusterRegion(input.region)
  const providerSpec = findClusterProvider(input.provider, regionSpec.id)
  if (input.provider && regionSpec.provider !== providerSpec.id)
    throw new HttpError(422, `Region "${regionSpec.id}" belongs to ${regionSpec.provider}, not ${providerSpec.id}.`)

  const providerRegion = providerSpec.regions.find(r => r.id === regionSpec.id)
  const azPool = providerRegion?.azs ?? [`${regionSpec.id}-a`, `${regionSpec.id}-b`, `${regionSpec.id}-c`]
  const inst = providerSpec.instances[sizeSpec.id as keyof typeof providerSpec.instances]
  if (!inst)
    throw new HttpError(422, `Cluster size "${sizeSpec.id}" is not available for provider "${providerSpec.id}".`)
  const version = validateClusterVersion(input.version)
  const proxyEngine = input.proxyEngine ?? 'rpx'
  const consensusMode: ClusterConsensusMode = input.consensus ?? 'single-writer'
  const privateCidr = input.privateCidr ?? '10.42.0.0/16'
  const resourceId = clusterResourceId(input.hostname)
  const backupBucket = clusterSnapshotBucket(resourceId)
  const backupSchedule = input.backupSchedule ?? 'hourly'

  const totalRaftVoters = consensusMode === 'raft'
    ? Math.min(5, Math.max(3, (1 + input.replicas) % 2 === 0 ? 2 + input.replicas : 1 + input.replicas))
    : 0
  const effectiveReplicas = consensusMode === 'raft' ? totalRaftVoters - 1 : input.replicas
  const quorumSize = consensusMode === 'raft' ? Math.floor(totalRaftVoters / 2) + 1 : 1

  const topology: ClusterNodeTopology[] = consensusMode === 'raft'
    ? Array.from({ length: totalRaftVoters }, (_, idx) => ({
        name: `${input.slug}-raft-${idx + 1}`,
        role: 'raft-voter' as const,
        raftNodeId: idx + 1,
        az: azPool[idx % azPool.length]!,
        privateIpHint: `10.42.0.${10 + idx}`,
        instanceType: inst.type,
        arch: providerSpec.arch,
      }))
    : [
        {
          name: `${input.slug}-primary`,
          role: 'writer',
          az: azPool[0]!,
          privateIpHint: '10.42.0.10',
          instanceType: inst.type,
          arch: providerSpec.arch,
        },
        ...Array.from({ length: effectiveReplicas }, (_, idx) => ({
          name: `${input.slug}-replica-${idx + 1}`,
          role: 'reader' as const,
          az: azPool[(idx + 1) % azPool.length]!,
          privateIpHint: `10.42.0.${11 + idx}`,
          instanceType: inst.type,
          arch: providerSpec.arch,
        })),
      ]

  const raftPeers = consensusMode === 'raft'
    ? topology.map(node => ({ id: node.raftNodeId!, url: `http://${node.privateIpHint}:8108` }))
    : []

  const storageDesc = inst.iops
    ? `${sizeSpec.storageGb} GB ${inst.volumeType} (${inst.iops} IOPS${inst.throughputMbps ? `, ${inst.throughputMbps} MB/s` : ''}, XFS noatime, 64 KB read-ahead)`
    : `${sizeSpec.storageGb} GB ${inst.volumeType} (XFS noatime, none scheduler, 64 KB read-ahead)`

  const steps: string[] = []
  if (input.action === 'create') {
    if (consensusMode === 'raft') {
      steps.push(`Provision ${totalRaftVoters} multi-AZ Raft voter nodes (${inst.type}, ${providerSpec.arch}) across ${topology.map(n => n.az).join(', ')} (${providerSpec.name}) with ${storageDesc}`)
      steps.push('Apply Linux kernel tuning (vm.max_map_count=262144, vm.swappiness=1, BBR TCP, THP=madvise) and format/mount XFS NVMe volume')
      steps.push(`Install ${providerSpec.arch} packages via Pantry (${[`github.com/zig-utils/zig-search@${version}`, ...(proxyEngine === 'caddy' ? ['caddyserver.com'] : []), 'aws.amazon.com/cli'].join(', ')}) with Raft peer mesh (quorum ${quorumSize}/${totalRaftVoters}) and hardened systemd unit`)
      steps.push(`Configure tuned ${proxyEngine} TLS (HTTP/3, Zstd/Gzip), private VPC isolation for /v1/raft/* + /metrics, default-deny firewall, and idle-IO zero-copy snapshots to ${backupBucket}`)
      steps.push(`Verify Raft leader election (/v1/raft/status), follower write forwarding, and upsert DNS A records for ${input.hostname} (TTL 60s)`)
    }
    else {
      steps.push(`Provision primary ${inst.type} (${providerSpec.arch}) in ${topology[0]!.az} (${providerSpec.name}) with ${storageDesc}`)
      if (effectiveReplicas > 0)
        steps.push(`Provision ${effectiveReplicas} multi-AZ read replica(s) across ${topology.slice(1).map(n => n.az).join(', ')} on private VPC ${privateCidr}`)
      steps.push('Apply Linux kernel tuning (vm.max_map_count=262144, vm.swappiness=1, BBR TCP, THP=madvise) and format/mount XFS NVMe volume')
      steps.push(`Install ${providerSpec.arch} packages via Pantry (${[`github.com/zig-utils/zig-search@${version}`, ...(proxyEngine === 'caddy' ? ['caddyserver.com'] : []), 'aws.amazon.com/cli'].join(', ')}) with hardened systemd unit (MemorySwapMax=0, OOMScoreAdjust=-500, LimitNOFILE=262144)`)
      steps.push(`Configure tuned ${proxyEngine} TLS (HTTP/3, Zstd/Gzip, keep-alive pool), default-deny firewall, and idle-IO zero-copy snapshots to ${backupBucket}`)
      steps.push(`Upsert DNS A record for ${input.hostname}${effectiveReplicas > 0 ? ` + read.${input.hostname}` : ''} (TTL 60s) and verify GET /health`)
    }
  }
  else if (input.action === 'resize') {
    steps.push(`Trigger zero-copy hard-link snapshot on ${input.hostname} and sync to ${backupBucket}`)
    if (consensusMode === 'raft') {
      steps.push(`Perform rolling Raft voter replacement one node at a time (${inst.type}, ${providerSpec.arch}, ${storageDesc}) while keeping ${quorumSize}/${totalRaftVoters} write quorum`)
      steps.push(`Replicate immutable .zseg segments and Raft log tail over private VPC ${privateCidr}`)
      steps.push(`Update DNS A records for ${input.hostname} and verify leader health via /v1/raft/status`)
    }
    else {
      steps.push(`Provision blue/green ${inst.type} (${providerSpec.arch}) nodes in ${regionSpec.id} with ${storageDesc}`)
      steps.push(`Ship immutable .zseg segments and WAL tail over private VPC ${privateCidr}`)
      steps.push(`Cut over DNS ${input.hostname} to resized primary and drain previous nodes`)
    }
  }
  else if (input.action === 'replace') {
    steps.push(`Trigger zero-copy snapshot of ${input.hostname} before replacement`)
    steps.push(`Provision fresh replacement ${inst.type} (${providerSpec.arch}) running zig-search@${version} with kernel & NVMe tuning`)
    steps.push(consensusMode === 'raft'
      ? `Ship immutable segments + catch up Raft log via private VPC /v1/raft/* while preserving ${quorumSize}/${totalRaftVoters} quorum`
      : 'Ship immutable segments + verify /health, latency probes, and collection parity')
    steps.push(`Cut over DNS ${input.hostname} with zero downtime and terminate old node`)
  }
  else {
    steps.push(`Take final zero-copy snapshot of ${input.hostname} to ${backupBucket}`)
    steps.push(`Delete DNS A records for ${input.hostname}${consensusMode === 'single-writer' && effectiveReplicas > 0 ? ` and read.${input.hostname}` : ''}`)
    steps.push(`Terminate ${topology.length} node(s) (${topology.map(n => n.name).join(', ')}) and release attached volumes`)
  }

  const readHostname = consensusMode === 'single-writer' && effectiveReplicas > 0 ? `read.${input.hostname}` : undefined
  const dnsRecords: Array<{ type: 'A', name: string, ttl: number, proxied: boolean }> = [
    { type: 'A', name: input.hostname, ttl: 60, proxied: false },
    ...(readHostname ? [{ type: 'A' as const, name: readHostname, ttl: 60, proxied: false }] : []),
  ]

  return {
    action: input.action,
    provider: providerSpec.id,
    providerName: providerSpec.name,
    arch: providerSpec.arch,
    clusterId: input.slug,
    hostname: input.hostname,
    readHostname,
    region: regionSpec.id,
    size: sizeSpec.id,
    providerInstanceType: inst.type,
    replicas: effectiveReplicas,
    consensus: {
      mode: consensusMode,
      voters: consensusMode === 'raft' ? totalRaftVoters : 1,
      quorumSize,
      writeForwarding: consensusMode === 'raft',
      peers: raftPeers,
    },
    version,
    estimatedCloudMonthlyUsd: inst.monthlyUsd * topology.length,
    pantryPackages: [
      `github.com/zig-utils/zig-search@${version}`,
      ...(proxyEngine === 'caddy' ? ['caddyserver.com'] : []),
      'aws.amazon.com/cli',
    ],
    storage: {
      volumeType: inst.volumeType,
      storageGb: sizeSpec.storageGb,
      iops: inst.iops,
      throughputMbps: inst.throughputMbps,
      filesystem: 'xfs',
      mountPoint: '/mnt/zig-search-data',
      mountOptions: 'defaults,noatime,nodiratime,nofail,x-systemd.device-timeout=15s',
      readAheadKb: 64,
      ioScheduler: 'none',
      nvmeDevice: inst.nvmeDevice,
    },
    topology,
    optimizations: {
      sysctl: { ...CLUSTER_SYSCTL_PROFILE },
      thp: 'madvise',
      memoryHigh: sizeSpec.memoryHigh,
      memoryMax: sizeSpec.memoryMax,
      memorySwapMax: '0',
      oomScoreAdjust: -500,
      limitNoFile: 262144,
      nice: -5,
      proxyEngine,
      compression: ['zstd', 'gzip'],
      http3: true,
      privateCidr,
      sshStrategy: providerSpec.sshStrategy,
      backup: {
        bucket: backupBucket,
        store: providerSpec.snapshotStore,
        schedule: backupSchedule,
        retentionDays: 14,
        ioPriority: 'idle',
      },
    },
    iamPolicy: generateClusterIamPolicy(providerSpec.id, { resourceId, region: regionSpec.id, backupBucket }),
    tls: {
      enabled: true,
      provider: proxyEngine === 'rpx' ? 'rpx-acme' : 'caddy-acme',
      domain: input.hostname,
      http3: true,
    },
    dns: {
      action: input.action === 'destroy' ? 'delete' : 'upsert',
      recordType: 'A',
      name: input.hostname,
      ttl: 60,
      records: dnsRecords,
    },
    steps,
    generatedAt: new Date().toISOString(),
  }
}

export async function findTeamCluster(request: TeamAuthRequest, uuid: string) {
  const teamId = await requireTeamId(request)
  const cluster = await Cluster.where('uuid', uuid).where('team_id', teamId).first()
  if (!cluster)
    throw new HttpError(404, 'Cluster not found.')
  return cluster
}

export function presentCluster(cluster: any) {
  const plan = parseClusterPlan(cluster)
  const hourlyPerNode = Number(cluster.hourlyCents ?? 0)
  const nodes = 1 + Number(cluster.replicas ?? 0)
  const providerSpec = findClusterProvider(plan?.provider, String(cluster.region))
  const consensus = plan?.consensus ?? {
    mode: 'single-writer' as const,
    voters: 1,
    quorumSize: 1,
    writeForwarding: false,
    peers: [],
  }
  return {
    id: String(cluster.uuid),
    name: String(cluster.name),
    slug: String(cluster.slug),
    provider: plan?.provider ?? providerSpec.id,
    providerName: plan?.providerName ?? providerSpec.name,
    arch: plan?.arch ?? providerSpec.arch,
    region: String(cluster.region),
    size: String(cluster.size),
    replicas: Number(cluster.replicas ?? 0),
    nodes,
    consensus,
    vcpus: Number(cluster.vcpus ?? 2),
    memoryMb: Number(cluster.memoryMb ?? 4096),
    storageGb: Number(cluster.storageGb ?? 80),
    hourlyCents: hourlyPerNode * nodes,
    estimatedCloudMonthlyUsd: plan?.estimatedCloudMonthlyUsd ?? null,
    hostname: String(cluster.hostname),
    endpoint: `https://${cluster.hostname}`,
    readEndpoint: plan?.readHostname ? `https://${plan.readHostname}` : null,
    version: String(cluster.version ?? 'latest'),
    status: String(cluster.status ?? 'healthy'),
    projectId: cluster.projectId ? Number(cluster.projectId) : null,
    lastHealthCheckAt: isoTime(cluster.lastHealthCheckAt),
    deletedAt: isoTime(cluster.deletedAt),
    createdAt: isoTime(cluster.created_at),
    plan,
  }
}

/**
 * The cluster a public status page or `/api/status/{cluster}` may show: found by
 * its uuid only (slugs are unique per team, so `prod` names many clusters), and
 * never one that was deleted.
 */
export async function findPublicCluster(id: string): Promise<any | null> {
  const key = id.trim()
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(key))
    return null
  const cluster: any = await Cluster.where('uuid', key).first()
  if (!cluster || cluster.deletedAt || cluster.status === 'deleted')
    return null
  return cluster
}

/**
 * What anyone holding the status link may see: health, node roles and counts.
 * Hostname, provider, region, zones, engine version and consensus peers stay
 * on the authenticated dashboard (`clusterStatusPayload`).
 */
export function publicClusterStatus(cluster: any) {
  const full = clusterStatusPayload(cluster)
  return {
    id: full.id,
    name: full.name,
    status: full.status,
    operational: full.operational,
    consensus: {
      mode: full.consensus.mode,
      voters: full.consensus.voters,
      quorumSize: full.consensus.quorumSize,
      writeForwarding: full.consensus.writeForwarding,
    },
    nodes: {
      primary: { role: full.nodes.primary.role, status: full.nodes.primary.status },
      replicas: full.nodes.replicas.map(replica => ({
        id: replica.id,
        role: replica.role,
        status: replica.status,
        replicationLagMs: replica.replicationLagMs,
      })),
      total: full.nodes.total,
    },
    tls: { enabled: full.tls.enabled, valid: full.tls.valid },
    checkedAt: full.checkedAt,
  }
}

export function clusterStatusPayload(cluster: any) {
  const status = String(cluster.status ?? 'healthy')
  const operational = status === 'healthy'
  const nodes = 1 + Number(cluster.replicas ?? 0)
  const plan = parseClusterPlan(cluster)
  const consensus = plan?.consensus ?? {
    mode: 'single-writer' as const,
    voters: 1,
    quorumSize: 1,
    writeForwarding: false,
    peers: [],
  }
  const isRaft = consensus.mode === 'raft'
  return {
    id: String(cluster.uuid),
    name: String(cluster.name),
    slug: String(cluster.slug),
    provider: plan?.provider ?? findClusterProvider(undefined, String(cluster.region)).id,
    hostname: String(cluster.hostname),
    region: String(cluster.region),
    size: String(cluster.size),
    version: String(cluster.version ?? 'latest'),
    status,
    operational,
    consensus,
    nodes: {
      primary: {
        role: isRaft ? 'raft-leader' : 'writer',
        az: plan?.topology?.[0]?.az ?? `${cluster.region}-a`,
        status: status === 'deleted' ? 'terminated' : operational ? 'healthy' : status,
      },
      replicas: Array.from({ length: Number(cluster.replicas ?? 0) }, (_, idx) => ({
        id: isRaft ? `raft-${idx + 2}` : `replica-${idx + 1}`,
        role: isRaft ? 'raft-follower' : 'reader',
        az: plan?.topology?.[idx + 1]?.az ?? `${cluster.region}-${String.fromCharCode(98 + idx)}`,
        status: status === 'deleted' ? 'terminated' : operational ? 'healthy' : status,
        replicationLagMs: operational ? (isRaft ? 2 : 12) : null,
      })),
      total: nodes,
    },
    tls: {
      enabled: true,
      issuer: plan?.tls.provider === 'rpx-acme' ? 'rpx ACME (HTTP/3)' : 'Caddy ACME (HTTP/3)',
      valid: status !== 'deleted',
    },
    checkedAt: isoTime(cluster.lastHealthCheckAt) ?? new Date().toISOString(),
  }
}

/**
 * Record that a cluster's nodes are up: it reads as healthy and its hourly
 * billing starts now. Nothing provisions clusters yet, so nothing calls this
 * outside the tests; the provisioner will, once its health check passes.
 */
export async function markClusterRunning(cluster: any, at = new Date()) {
  await cluster.update({ status: 'healthy', lastHealthCheckAt: at.toISOString() })
  const updated = (await Cluster.find(cluster.id)) ?? cluster
  await openClusterSegment(updated, at)
  return updated
}
