/**
 * The rows the app passes between modules, typed from the models that declare
 * them, so a renamed column fails to compile instead of reading `undefined`.
 */

import type Cluster from '../Models/Cluster'
import type ClusterUsageSegment from '../Models/ClusterUsageSegment'
import type PoolNamespace from '../Models/PoolNamespace'
import type Project from '../Models/Project'
import type TeamBilling from '../Models/TeamBilling'

export type ClusterRow = NonNullable<ReturnType<typeof Cluster.first>>
export type NamespaceRow = NonNullable<ReturnType<typeof PoolNamespace.first>>
export type SegmentRow = NonNullable<ReturnType<typeof ClusterUsageSegment.first>>
export type ProjectRow = NonNullable<ReturnType<typeof Project.first>>
export type BillingRow = NonNullable<ReturnType<typeof TeamBilling.first>>

/** What the pool, key and audit code reads of a project: a row, or one just created. */
export interface ProjectRef { id: unknown, uuid?: unknown, slug?: unknown, team_id?: unknown, teamId?: unknown }
