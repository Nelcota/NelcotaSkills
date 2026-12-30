import { useState } from 'react'

import { checkFile } from '../photo.service'

type FileProblem = 'broken' | 'size' | 'type'

/** The picture chosen on the computer, once it opened. It is not sent anywhere before "Salvar". */
export const usePhotoFile = () => {
  const [picture, setPicture] = useState<ImageBitmap | null>(null)
  const [problem, setProblem] = useState<FileProblem | null>(null)

  const open = async (file: File | undefined) => {
    if (file === undefined) return

    const found = checkFile(file)

    setProblem(found)

    if (found !== null) return

    const opened = await createImageBitmap(file).catch(() => null)

    if (opened === null) {
      setProblem('broken')

      return
    }

    setPicture(opened)
  }

  const close = () => {
    picture?.close()
    setPicture(null)
  }

  return { picture, problem, open, close }
}
