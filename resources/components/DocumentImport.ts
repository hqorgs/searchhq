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
}

export async function importDocuments(
  file: DocumentFile,
  post: (documents: Array<Record<string, unknown>>) => Promise<SettingsResponse>,
  options: { onProgress?: (progress: ImportProgress) => void, cancelled?: () => boolean } = {},
): Promise<ImportProgress> {
  let progress: ImportProgress = { sent: 0, stored: 0, problems: [], stopped: '' }
  for (const batch of documentBatches(file.documents)) {
    if (options.cancelled?.())
      return { ...progress, stopped: 'You stopped the import.' }
    const { data } = await post(batch.map(entry => entry.document))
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
      return { ...progress, stopped: `${result.refused.toLocaleString()} of the last ${batch.length.toLocaleString()} documents would go over your plan's document limit.` }
  }
  return progress
}
