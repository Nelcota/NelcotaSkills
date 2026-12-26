// Imported, not left in public/, so Vite gives each picture a hashed name under /assets/:
// the browser keeps it for good, and a new picture gets a new address.
import reader from './reader.webp'
import statue from './statue.webp'

/** The statue seen from behind, over the clouds of the garden. */
export const STATUE_IMAGE = statue

/** The seated scholar reading a scroll. */
export const READER_IMAGE = reader
