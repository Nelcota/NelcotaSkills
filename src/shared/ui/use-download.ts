import { useState } from 'react'

const DOWNLOADED_FOR_MS = 2200

type TextFile = {
  name: string
  /** Such as `text/html`. */
  type: string
  text: string
}

const save = ({ name, type, text }: TextFile) => {
  const url = URL.createObjectURL(new Blob([text], { type: `${type};charset=utf-8` }))
  const link = document.createElement('a')

  link.href = url
  link.download = name
  document.body.append(link)
  link.click()
  link.remove()
  // The browser reads the address after the click, so it goes away a moment later.
  setTimeout(() => URL.revokeObjectURL(url), DOWNLOADED_FOR_MS)
}

/** Saves a file made in the page, and says so for a moment. */
export const useDownload = () => {
  const [isDownloaded, setIsDownloaded] = useState(false)

  const download = (file: TextFile) => {
    save(file)
    setIsDownloaded(true)
    setTimeout(() => setIsDownloaded(false), DOWNLOADED_FOR_MS)
  }

  return { isDownloaded, download }
}
