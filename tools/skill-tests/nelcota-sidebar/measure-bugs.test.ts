import { afterAll, afterEach, beforeAll, expect, spyOn, test } from 'bun:test'

import { findBugs } from '#skills/nelcota-sidebar/scripts/measure-bugs.ts'

const mockEval = {
  evaluate: <A>(fn: (arg: A) => unknown, arg: A) => Promise.resolve(fn(arg)),
}

const rectOf = (el: Element) => {
  const [left, top, width, height] = (el.getAttribute('data-rect') ?? '0,0,100,32')
    .split(',')
    .map(Number)

  return new DOMRect(left, top, width, height)
}

const layout = spyOn(Element.prototype, 'getBoundingClientRect')

beforeAll(() => {
  layout.mockImplementation(function getBoundingClientRect(this: Element) {
    return rectOf(this)
  })
})

afterAll(() => {
  layout.mockRestore()
})

afterEach(() => {
  document.body.innerHTML = ''
})

test('reports stale aria-expanded and lost focus after closing', async () => {
  document.body.innerHTML =
    '<button id="toggle" aria-expanded="true">Toggle</button><nav class="sidebar" data-rect="0,0,48,600"></nav>'

  const bugs = await findBugs(mockEval, {
    toggle: '#toggle',
    columns: '.sidebar',
    state: 'closed',
  })

  expect(bugs).toEqual([
    'the toggle says aria-expanded="true", expected "false"',
    'the toggle lost focus after the click (was it re-rendered?)',
  ])
})

test('passes when toggle keeps focus and aria-expanded matches state', async () => {
  document.body.innerHTML =
    '<button id="toggle" aria-expanded="false">Toggle</button><nav class="sidebar" data-collapsed="true" data-rect="0,0,48,600"></nav>'
  const toggle = document.getElementById('toggle')

  toggle?.focus()

  const closedBugs = await findBugs(mockEval, {
    toggle: '#toggle',
    columns: '.sidebar',
    state: 'closed',
  })

  expect(closedBugs).toEqual([])

  toggle?.setAttribute('aria-expanded', 'true')
  const reopenedBugs = await findBugs(mockEval, {
    toggle: '#toggle',
    columns: '.sidebar',
    state: 'reopened',
  })

  expect(reopenedBugs).toEqual([])
})

test('catches focusable controls inside a closed panel unless marked inert', async () => {
  document.body.innerHTML = `
    <button id="toggle" aria-expanded="false">Toggle</button>
    <aside class="panel" data-rect="0,0,0,600"><a href="#x">Still tabbable</a></aside>`
  document.getElementById('toggle')?.focus()

  const bugs = await findBugs(mockEval, {
    toggle: '#toggle',
    columns: '.panel',
    state: 'closed',
  })

  expect(bugs).toEqual([
    '1 controls in a closed panel can still be reached with Tab (mark the panel inert)',
  ])

  document.querySelector('.panel')?.setAttribute('inert', '')
  const fixed = await findBugs(mockEval, {
    toggle: '#toggle',
    columns: '.panel',
    state: 'closed',
  })

  expect(fixed).toEqual([])
})

test('catches faded controls in a collapsed sidebar left in the Tab order, while ignoring visibility: hidden and active nav rows', async () => {
  document.body.innerHTML = `
    <button id="toggle" aria-expanded="false">Toggle</button>
    <nav class="sidebar" data-collapsed="true" data-rect="0,0,48,600">
      <a href="#brand" style="opacity: 0">Faded brand</a>
      <button style="opacity: 0; visibility: hidden">Properly hidden</button>
      <a href="#inbox" style="opacity: 1"><span class="label" style="opacity: 0">Inbox</span></a>
    </nav>`
  document.getElementById('toggle')?.focus()

  const bugs = await findBugs(mockEval, {
    toggle: '#toggle',
    columns: '.sidebar',
    state: 'closed',
  })

  expect(bugs).toEqual([
    '1 faded controls in a collapsed sidebar can still be reached with Tab (set visibility: hidden or inert)',
  ])
})

test('ignores disabled select and textarea controls while still catching enabled ones', async () => {
  document.body.innerHTML = `
    <button id="toggle" aria-expanded="false">Toggle</button>
    <aside class="panel" data-rect="0,0,0,600">
      <select disabled><option>A</option></select>
      <textarea disabled></textarea>
      <button disabled tabindex="0">Disabled</button>
    </aside>
    <nav class="sidebar" data-collapsed="true" data-rect="0,0,48,600">
      <select disabled style="opacity: 0"><option>B</option></select>
      <textarea disabled style="opacity: 0"></textarea>
    </nav>`
  document.getElementById('toggle')?.focus()

  const disabledOnly = await findBugs(mockEval, {
    toggle: '#toggle',
    columns: '.panel, .sidebar',
    state: 'closed',
  })

  expect(disabledOnly).toEqual([])

  document.body.innerHTML = `
    <button id="toggle" aria-expanded="false">Toggle</button>
    <aside class="panel" data-rect="0,0,0,600">
      <select><option>A</option></select>
      <textarea></textarea>
    </aside>`
  document.getElementById('toggle')?.focus()

  const enabled = await findBugs(mockEval, {
    toggle: '#toggle',
    columns: '.panel',
    state: 'closed',
  })

  expect(enabled).toEqual([
    '2 controls in a closed panel can still be reached with Tab (mark the panel inert)',
  ])
})

test('detects faded controls in collapsed sidebars wider than 64px via --sb-rail or root state, while leaving open sidebars alone', async () => {
  document.body.innerHTML = `
    <button id="toggle" aria-expanded="false">Toggle</button>
    <nav class="sidebar" style="--sb-rail: 72px" data-rect="0,0,72,600">
      <a href="#brand" style="opacity: 0">Faded brand</a>
    </nav>`
  document.getElementById('toggle')?.focus()

  const wideRail = await findBugs(mockEval, {
    toggle: '#toggle',
    columns: '.sidebar',
    state: 'closed',
  })

  expect(wideRail).toEqual([
    '1 faded controls in a collapsed sidebar can still be reached with Tab (set visibility: hidden or inert)',
  ])

  document.body.innerHTML = `
    <button id="toggle" aria-expanded="false">Toggle</button>
    <nav class="sidebar" style="--sb-rail: 72px" data-rect="0,0,240,600">
      <button style="opacity: 0">Hover action</button>
    </nav>`
  document.getElementById('toggle')?.focus()

  const openSidebar = await findBugs(mockEval, {
    toggle: '#toggle',
    columns: '.sidebar',
    state: 'closed',
  })

  expect(openSidebar).toEqual([])
})

test('reports when the toggle button has no aria-expanded attribute', async () => {
  document.body.innerHTML =
    '<button id="toggle">Toggle</button><nav class="sidebar" data-collapsed="true" data-rect="0,0,48,600"></nav>'
  document.getElementById('toggle')?.focus()

  const closed = await findBugs(mockEval, {
    toggle: '#toggle',
    columns: '.sidebar',
    state: 'closed',
  })

  expect(closed).toEqual(['the toggle has no aria-expanded attribute, expected "false"'])

  const reopened = await findBugs(mockEval, {
    toggle: '#toggle',
    columns: '.sidebar',
    state: 'reopened',
  })

  expect(reopened).toEqual(['the toggle has no aria-expanded attribute, expected "true"'])
})
