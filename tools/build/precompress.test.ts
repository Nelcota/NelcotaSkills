import { expect, test } from 'bun:test'
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { brotliDecompressSync, gunzipSync, zstdDecompressSync } from 'node:zlib'

import { isCompressible, precompressBuild } from './precompress'

const withBuild = async (run: (root: string) => Promise<void>) => {
  const root = await mkdtemp(join(tmpdir(), 'nelcota-precompress-'))

  try {
    await run(root)
  } finally {
    await rm(root, { recursive: true, force: true })
  }
}

const exists = async (file: string) => Bun.file(file).exists()

test('selects only text formats', () => {
  expect(isCompressible('index.html')).toBe(true)
  expect(isCompressible('assets/main-abc123.js')).toBe(true)
  expect(isCompressible('assets/main-abc123.CSS')).toBe(true)
  expect(isCompressible('__tsr/staticServerFnCache/data.json')).toBe(true)
  expect(isCompressible('grain.svg')).toBe(true)
  expect(isCompressible('hero/hero.webp')).toBe(false)
  expect(isCompressible('og.jpg')).toBe(false)
  expect(isCompressible('index.html.br')).toBe(false)
})

test('writes brotli, zstd and gzip copies that decode to the original file', async () => {
  await withBuild(async (root) => {
    const page = '<!DOCTYPE html><main>' + '<p>Antes e depois</p>'.repeat(200) + '</main>'

    await mkdir(join(root, 'skills', 'demo'), { recursive: true })
    await writeFile(join(root, 'skills', 'demo', 'index.html'), page)

    const summary = await precompressBuild(root)
    const file = join(root, 'skills', 'demo', 'index.html')

    expect(summary).toEqual({ fileCount: 1, sidecarCount: 3 })
    expect(brotliDecompressSync(await readFile(file + '.br')).toString()).toBe(page)
    expect(zstdDecompressSync(await readFile(file + '.zst')).toString()).toBe(page)
    expect(gunzipSync(await readFile(file + '.gz')).toString()).toBe(page)
  })
})

test('skips media and drops copies that would not be smaller', async () => {
  await withBuild(async (root) => {
    await writeFile(join(root, 'tiny.txt'), 'x')
    await writeFile(join(root, 'tiny.txt.gz'), 'stale')
    await writeFile(join(root, 'photo.webp'), 'webp '.repeat(200))

    const summary = await precompressBuild(root)

    expect(summary).toEqual({ fileCount: 1, sidecarCount: 0 })
    expect(await exists(join(root, 'tiny.txt.br'))).toBe(false)
    expect(await exists(join(root, 'tiny.txt.gz'))).toBe(false)
    expect(await exists(join(root, 'photo.webp.br'))).toBe(false)
  })
})
