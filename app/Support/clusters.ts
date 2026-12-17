import type { TeamAuthRequest } from '@stacksjs/auth'
import { config } from '@stacksjs/config'
import { HttpError } from '@stacksjs/error-handling'
import { slugify } from '@stacksjs/strings'
import Cluster from '../Models/Cluster'
import { requireTeamId } from './projects'

export type ClusterAction = 'create' | 'resize' | 'replace' | 'destroy'

export interface ClusterLifecyclePlan {
  action: ClusterAction
  clusterId: string
  hostname: string
  region: string
  size: string
  providerInstanceType: string
  replicas: number
  version: string
  tls: { enabled: boolean, provider: 'caddy-acme', domain: string }
  dns: { action: 'upsert' | 'delete', recordType: 'A', name: string, ttl: number }
  steps: string[]
  generatedAt: string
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

export function validateReplicas(raw: unknown): number {
  const n = Number(raw ?? 0)
  if (!Number.isInteger(n) || n < 0 || n > config.searchhq.clusters.maxReplicas)
    throw new HttpError(422, `replicas must be an integer between 0 and ${config.searchhq.clusters.maxReplicas}.`)
  return n
}

export function clusterSlug(name: string): string {
  return slugify(name, { strict: true, lower: true }).slice(0, 48).replace(/-+$/, '') || 'cluster'
}

export async function uniqueClusterSlug(teamId: number, name: string): Promise<string> {
  const base = clusterSlug(name)
  for (let n = 1; ; n++) {
    const candidate = n === 1 ? base : `${base.slice(0, 44)}-${n}`
    const clash = await Cluster.where('team_id', teamId).where('slug', candidate).first()
    if (!clash)
      return candidate
  }
}

export function clusterHostname(teamId: number, slug: string): string {
  return `${slug}-t${teamId}.${config.searchhq.clusters.domain}`
}

/**
 * Build a deterministic ts-cloud managed-service lifecycle plan matching
 * `@stacksjs/ts-cloud`'s `planZigSearchCluster()` contract: compute provisioning,
 * segment-shipping replicas, Caddy ACME TLS, and DNS cutover.
 */
export function buildClusterPlan(input: {
  action: ClusterAction
  slug: string
  hostname: string
  region: string
  size: string
  replicas: number
  version?: string
  previousSize?: string
}): ClusterLifecyclePlan {
  const sizeSpec = findClusterSize(input.size)
  findClusterRegion(input.region)
  const version = input.version || config.searchhq.clusters.defaultVersion
  const steps: string[] = []

  if (input.action === 'create') {
    steps.push(`Provision primary node (${sizeSpec.providerType}) in ${input.region} with NVMe volume (${sizeSpec.storageGb} GB)`)
    if (input.replicas > 0)
      steps.push(`Provision ${input.replicas} read replica node(s) in ${input.region} replicating immutable segments from primary`)
    steps.push(`Install zig-search@${version} via Pantry and write systemd unit zig-search.service`)
    steps.push(`Configure Caddy TLS reverse proxy for https://${input.hostname} -> 127.0.0.1:8108`)
    steps.push(`Upsert DNS A record for ${input.hostname} (TTL 60s) and verify GET /health`)
  }
  else if (input.action === 'resize') {
    steps.push(`Snapshot active collections on ${input.hostname} to S3 backup bucket`)
    steps.push(`Provision replacement node(s) at size ${sizeSpec.id} (${sizeSpec.providerType}) in ${input.region}`)
    steps.push(`Ship immutable segments and replay WAL tail to resized node(s)`)
    steps.push(`Switch DNS A record ${input.hostname} to resized primary and drain previous instance`)
  }
  else if (input.action === 'replace') {
    steps.push(`Snapshot active collections on ${input.hostname} before replacement`)
    steps.push(`Provision fresh replacement primary (${sizeSpec.providerType}) running zig-search@${version}`)
    steps.push(`Restore snapshot + verify /health and collection parity`)
    steps.push(`Cut over DNS ${input.hostname} with zero downtime and terminate old node`)
  }
  else {
    steps.push(`Take final snapshot of ${input.hostname} before teardown`)
    steps.push(`Delete DNS A record for ${input.hostname}`)
    steps.push(`Terminate primary and ${input.replicas} replica node(s) and release attached volumes`)
  }

  return {
    action: input.action,
    clusterId: input.slug,
    hostname: input.hostname,
    region: input.region,
    size: sizeSpec.id,
    providerInstanceType: sizeSpec.providerType,
    replicas: input.replicas,
    version,
    tls: { enabled: true, provider: 'caddy-acme', domain: input.hostname },
    dns: { action: input.action === 'destroy' ? 'delete' : 'upsert', recordType: 'A', name: input.hostname, ttl: 60 },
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
  let plan: ClusterLifecyclePlan | null = null
  if (cluster.planJson) {
    try {
      plan = JSON.parse(String(cluster.planJson))
    }
    catch {
      plan = null
    }
  }
  const hourlyPerNode = Number(cluster.hourlyCents ?? 0)
  const nodes = 1 + Number(cluster.replicas ?? 0)
  return {
    id: String(cluster.uuid),
    name: String(cluster.name),
    slug: String(cluster.slug),
    region: String(cluster.region),
    size: String(cluster.size),
    replicas: Number(cluster.replicas ?? 0),
    nodes,
    vcpus: Number(cluster.vcpus ?? 2),
    memoryMb: Number(cluster.memoryMb ?? 4096),
    storageGb: Number(cluster.storageGb ?? 80),
    hourlyCents: hourlyPerNode * nodes,
    hostname: String(cluster.hostname),
    endpoint: `https://${cluster.hostname}`,
    version: String(cluster.version ?? 'latest'),
    status: String(cluster.status ?? 'healthy'),
    projectId: cluster.projectId ? Number(cluster.projectId) : null,
    lastHealthCheckAt: cluster.lastHealthCheckAt ?? null,
    deletedAt: cluster.deletedAt ?? null,
    createdAt: cluster.created_at ?? null,
    plan,
  }
}

export function clusterStatusPayload(cluster: any) {
  const status = String(cluster.status ?? 'healthy')
  const operational = status === 'healthy'
  const nodes = 1 + Number(cluster.replicas ?? 0)
  return {
    id: String(cluster.uuid),
    name: String(cluster.name),
    slug: String(cluster.slug),
    hostname: String(cluster.hostname),
    region: String(cluster.region),
    size: String(cluster.size),
    version: String(cluster.version ?? 'latest'),
    status,
    operational,
    nodes: {
      primary: { role: 'writer', status: status === 'deleted' ? 'terminated' : operational ? 'healthy' : status },
      replicas: Array.from({ length: Number(cluster.replicas ?? 0) }, (_, idx) => ({
        id: `replica-${idx + 1}`,
        role: 'reader',
        status: status === 'deleted' ? 'terminated' : operational ? 'healthy' : status,
        replicationLagMs: operational ? 12 : null,
      })),
      total: nodes,
    },
    tls: { enabled: true, issuer: 'Caddy ACME', valid: status !== 'deleted' },
    checkedAt: cluster.lastHealthCheckAt ?? new Date().toISOString(),
  }
}
