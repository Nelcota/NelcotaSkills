import { createHash } from 'node:crypto'
import { createReadStream } from 'node:fs'
import { open, readFile } from 'node:fs/promises'

import type { MediaSize } from '#contract'

import type { ImageExtension } from '../domain/skill.types'
import { readMediaSize } from './media-size.ts'

/** Enough for the size in the header of every picture and recording the showcases use. */
const HEADER_BYTES = 64 * 1024

/** Hex characters of the content hash kept in a published file name. */
const HASH_LENGTH = 12

const readHead = async (path: string) => {
  const file = await open(path, 'r')

  try {
    const buffer = new Uint8Array(HEADER_BYTES)
    const { bytesRead } = await file.read(buffer, 0, HEADER_BYTES, 0)

    return buffer.subarray(0, bytesRead)
  } finally {
    await file.close()
  }
}

/**
 * The pixel size from the start of the file. A header that does not fit there, such as a JPEG with
 * a large EXIF block before its frame, falls back to reading the whole file.
 */
export const readMediaFileSize = async (
  path: string,
  extension: ImageExtension,
): Promise<MediaSize | null> => {
  const head = await readHead(path)
  const size = readMediaSize(head, extension)

  if (size !== null) return size

  if (head.length < HEADER_BYTES) return null

  return readMediaSize(new Uint8Array(await readFile(path)), extension)
}

/** A short hash of the file's bytes, streamed so a long recording is never held in memory. */
export const hashFile = async (path: string): Promise<string> => {
  const hash = createHash('sha256')

  for await (const chunk of createReadStream(path)) {
    if (chunk instanceof Uint8Array) hash.update(chunk)
  }

  return hash.digest('hex').slice(0, HASH_LENGTH)
}
