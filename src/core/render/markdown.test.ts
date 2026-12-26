import { expect, test } from 'bun:test'

import { renderMarkdown } from './markdown'

test('renders headings, lists, code and tables', () => {
  const html = renderMarkdown('# Title\n\n- one\n\n`code`\n\n| a |\n| - |\n| 1 |')

  expect(html).toContain('<h1>Title</h1>')
  expect(html).toContain('<li>one</li>')
  expect(html).toContain('<code>code</code>')
  expect(html).toContain('<table>')
})

test('empty Markdown renders nothing', () => {
  expect(renderMarkdown('')).toBe('')
})

test('task lists become checkboxes and bare addresses become links', () => {
  const html = renderMarkdown('- [x] done\n- [ ] todo\n\nSee https://example.com')

  expect(html).toContain('type="checkbox"')
  expect(html).toContain('<a href="https://example.com" rel="noopener noreferrer">')
})

test('links to files of the skill folder become text, since the site does not serve them', () => {
  const html = renderMarkdown(
    'See [references/axes.md](references/axes.md), the [README](README.md#ci) and ![shot](img/a.png).',
  )

  expect(html).not.toContain('<a ')
  expect(html).not.toContain('<img')
  expect(html).toContain('See references/axes.md, the README and shot.')
})

test('links to other sites, site paths and anchors stay links', () => {
  const html = renderMarkdown(
    '[site](https://example.com) [mail](mailto:a@b.c) [home](/skills/x) [top](#instalar)',
  )

  expect(html).toContain('<a href="https://example.com" rel="noopener noreferrer">site</a>')
  expect(html).toContain('<a href="mailto:a@b.c">mail</a>')
  expect(html).toContain('<a href="/skills/x">home</a>')
  expect(html).toContain('<a href="#instalar">top</a>')
})

test('raw HTML in Markdown is escaped instead of rendered', () => {
  const html = renderMarkdown(
    '<script>alert(1)</script>\n\nPress <kbd>K</kbd> <img src=x onerror=alert(1)>',
  )

  expect(html).not.toContain('<script>')
  expect(html).not.toContain('<kbd>')
  expect(html).not.toContain('<img')
  expect(html).toContain('&lt;script&gt;')
  expect(html).toContain('&lt;kbd&gt;K&lt;/kbd&gt;')
})

test('blocks unsafe URL schemes and protocol-relative links', () => {
  const html = renderMarkdown(
    [
      '[js](javascript:alert(1))',
      '[data](data:text/html;base64,PHNjcmlwdD4=)',
      '[proto](//evil.example/phish)',
      '[slash](/\\evil.example/phish)',
      '![insecure](http://evil.example/pixel.png)',
      '![secure](https://example.com/ok.png)',
      '[site](/skills/nelcota-sidebar)',
    ].join('\n\n'),
  )

  expect(html).not.toContain('javascript:')
  expect(html).not.toContain('data:text/html')
  expect(html).not.toContain('//evil.example')
  expect(html).not.toContain('href="/\\evil.example')
  expect(html).not.toContain('http://evil.example')
  expect(html).toContain('src="https://example.com/ok.png"')
  expect(html).toContain('href="/skills/nelcota-sidebar"')
})

test('a leading rule is not read as frontmatter, since that was read before', () => {
  expect(renderMarkdown('---\n\ntext')).toContain('<hr')
})

test('code in a known language is colored with token classes, and stays escaped', () => {
  const html = renderMarkdown('```css\n.card { color: red; }\n```\n\n```sh\necho "<b>"\n```')

  expect(html).toContain('class="th-token th-selector"')
  expect(html).toContain('&lt;b&gt;')
  expect(html).not.toContain('<b>')
})

test('code in an unknown language stays plain, escaped text', () => {
  const html = renderMarkdown('```brainfuck\n<+>\n```')

  expect(html).toContain('&lt;+&gt;')
  expect(html).not.toContain('th-token')
})

test('a diff tints its added and removed lines and colors the code in the language of the file', () => {
  const html = renderMarkdown(
    [
      '```diff',
      'src/a.ts',
      '-const a = "<b>"',
      '+const a = 1',
      ' ...',
      '',
      'data.json',
      '+  "on": true',
      '```',
    ].join('\n'),
  )

  expect(html).toContain('<span class="th-token th-heading">src/a.ts</span>')
  expect(html).toContain('<span class="th-token th-comment"> ...</span>')
  expect(html).toContain(
    '<span class="th-line th-line--deleted"><span class="th-token th-deleted">-</span><span class="th-token th-keyword">const</span>',
  )
  expect(html).toContain('<span class="th-token th-string">&quot;&lt;b&gt;&quot;</span>')
  expect(html).toContain('<span class="th-token th-number">1</span>')
  expect(html).toContain('<span class="th-token th-literal">true</span>')
  expect(html).toContain('<span class="th-line th-line--inserted">')
})

test('a diff keeps its text as written, also for a file in an unknown language', () => {
  const diff = 'notes.xyz\n-const old\n+const next\n\n same'
  const html = renderMarkdown(`\`\`\`diff\n${diff}\n\`\`\``)
  const page = new DOMParser().parseFromString(html, 'text/html')

  expect(page.querySelector('pre')?.textContent.trim()).toBe(diff)
  expect(html).not.toContain('th-keyword')
})
