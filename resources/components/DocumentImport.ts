/** Sends a file's documents to a collection in batches and keeps count of what became of them. */

import type { DocumentFile, FileProblem } from '../functions/documentFile'
import type { SettingsResponse } from './SettingsApi'
import { documentBatches } from '../functions/documentFile'
import { refusalReason } from './ProjectPage'
import { responseMessage } from './SettingsApi'

export interface ImportProgress {
  sent: number
  stored: number
  /** Documents that were sent and not stored, each by its line in the file. */
  problems: FileProblem[]
  /** Why the import ended early. Empty when every document was sent. */
  stopped: string
  /** The plan's document limit was reached, so the rest would be refused as well. */
  full?: boolean
}

export interface ImportOptions {
  onProgress?: (progress: ImportProgress) => void
  cancelled?: () => boolean
  /** An import that ended early, to carry on from the first document it did not send. */
  from?: ImportProgress
  /** A batch failed and is sent again in this many seconds; 0 once it is being sent. */
  onWait?: (seconds: number) => void
  sleep?: (ms: number) => Promise<void>
}

/** Seconds before each new try of a batch, unless the server names its own. */
const RETRY_AFTER = [2, 5, 15]
const LONGEST_WAIT = 60

/**
 * No answer, too many requests or a server in trouble: the same batch may pass
 * later. Sending it twice does no harm, as a document replaces the one with its id.
 */
const mayPassLater = (response: SettingsResponse): boolean => response.status === 0 || response.status === 429 || response.status >= 500

export async function importDocuments(
  file: DocumentFile,
  post: (documents: Array<Record<string, unknown>>) => Promise<SettingsResponse>,
  options: ImportOptions = {},
): Promise<ImportProgress> {
  const sleep = options.sleep ?? (ms => new Promise<void>(resolve => setTimeout(resolve, ms)))
  let progress: ImportProgress = { sent: 0, stored: 0, problems: [], ...options.from, stopped: '' }
  for (const batch of documentBatches(file.documents.slice(progress.sent))) {
    const documents = batch.map(entry => entry.document)
    let response: SettingsResponse
    for (let tries = 0; ; tries++) {
      if (options.cancelled?.())
        return { ...progress, stopped: 'You stopped the import.' }
      response = await post(documents)
      const pause = response.data?.data || !mayPassLater(response) ? undefined : RETRY_AFTER[tries]
      if (pause === undefined)
        break
      const seconds = Math.min(response.retryAfter ?? pause, LONGEST_WAIT)
      options.onWait?.(seconds)
      // In short steps, so stopping does not wait for the whole pause.
      for (let left = seconds * 1000; left > 0 && !options.cancelled?.(); left -= 250)
        await sleep(Math.min(left, 250))
      options.onWait?.(0)
    }
    const { data } = response
    const result = data?.data
    if (!result)
      return { ...progress, stopped: responseMessage(data, 'The documents could not be sent.') }
    const errors: Array<{ line: number, error: string }> = result.errors ?? []
    progress = {
      sent: progress.sent + batch.length,
      stored: progress.stored + result.put,
      problems: [...progress.problems, ...errors.flatMap(({ line, error }) => {
        const entry = batch[line - 1]
        return entry ? [{ line: entry.line, message: `Not indexed: ${refusalReason(error)}.` }] : []
      })],
      stopped: '',
    }
    options.onProgress?.(progress)
    // The rest would be refused as well.
    if (result.refused > 0)
      return { ...progress, full: true, stopped: `${result.refused.toLocaleString()} of the last ${batch.length.toLocaleString()} documents would go over your plan's document limit.` }
  }
  return progress
}
