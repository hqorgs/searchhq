import { HttpError } from '@stacksjs/error-handling'
import { log } from '@stacksjs/logging'
import { Job } from '@stacksjs/queue'
import Project from '../Models/Project'
import { copyDocuments } from '../Support/zigSearchPool'

export default new Job({
  name: 'CopyCollection',
  description: 'Fill the copy of a collection with its documents',
  queue: 'default',
  tries: 3,
  backoff: [10, 60],
  timeout: 230,

  async handle(payload: { fromProjectId: number, collection: string, toProjectId: number, target: string }) {
    const [from, to] = [await Project.find(payload.fromProjectId), await Project.find(payload.toProjectId)]
    if (!from || !to || from.archivedAt || to.archivedAt)
      return
    try {
      const { copied, refused } = await copyDocuments(from, payload.collection, to, payload.target)
      log.info(`[job] CopyCollection: ${copied} documents copied for project ${payload.toProjectId}, ${refused} over its limit`)
    }
    catch (error) {
      // Either was dropped meanwhile: there is nothing left to copy.
      if (!(error instanceof HttpError && error.status === 404))
        throw error
    }
  },
})
