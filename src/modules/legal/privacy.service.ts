import { define, LINKS, paragraph } from './legal.service'
import type { LegalDocument, LegalTable } from './legal.types'

const KEPT_DATA: LegalTable = {
  kind: 'table',
  heads: ['legal.keepData', 'legal.keepWhy', 'legal.keepTime'],
  lastLabel: 'legal.keepFor',
  rows: [
    [
      { text: 'legal.keepLogin' },
      { text: 'legal.keepLoginWhy' },
      { text: 'legal.keepLoginTime' },
    ],
    [
      { text: 'legal.keepName' },
      { text: 'legal.keepNameWhy' },
      { text: 'legal.keepNameTime', parts: { period: define('legal.defineFiscal') } },
    ],
    [{ text: 'legal.keepCard' }, { text: 'legal.keepCardWhy' }, { text: 'legal.keepCardTime' }],
    [
      { text: 'legal.keepComputer' },
      { text: 'legal.keepComputerWhy' },
      { text: 'legal.keepComputerTime' },
    ],
    [
      { text: 'legal.keepAccess' },
      { text: 'legal.keepAccessWhy' },
      { text: 'legal.keepAccessTime' },
    ],
  ],
}

export const PRIVACY: LegalDocument = {
  path: '/privacidade',
  title: 'legal.privacyTitle',
  lead: 'legal.privacyLead',
  updatedOn: '2026-12-28',
  sections: [
    {
      id: 'o-que-guardamos',
      title: 'legal.keepTitle',
      summary: 'legal.keepSummary',
      blocks: [KEPT_DATA, paragraph('legal.keepPassword')],
    },
    {
      id: 'o-que-nao-vemos',
      title: 'legal.unseenTitle',
      summary: 'legal.unseenSummary',
      blocks: [paragraph('legal.unseenWhy')],
    },
    {
      id: 'com-quem-dividimos',
      title: 'legal.shareTitle',
      summary: 'legal.shareSummary',
      blocks: [
        {
          kind: 'list',
          items: [
            { text: 'legal.sharePayment', parts: { which: define('legal.defineWhich') } },
            { text: 'legal.shareHosting', parts: { which: define('legal.defineWhichOnes') } },
            { text: 'legal.shareGoogle' },
            { text: 'legal.shareLaw' },
          ],
        },
      ],
    },
    {
      id: 'dados-fora-do-brasil',
      title: 'legal.abroadTitle',
      summary: 'legal.abroadSummary',
      blocks: [paragraph('legal.abroadServers', { country: define('legal.defineCountry') })],
    },
    {
      id: 'cookies',
      title: 'legal.cookiesTitle',
      summary: 'legal.cookiesSummary',
      blocks: [paragraph('legal.cookiesNone', { tools: define('legal.defineTools') })],
    },
    {
      id: 'seus-direitos',
      title: 'legal.rightsTitle',
      summary: 'legal.rightsSummary',
      blocks: [
        {
          kind: 'list',
          items: [
            { text: 'legal.rightsSee' },
            { text: 'legal.rightsFix' },
            { text: 'legal.rightsErase' },
            { text: 'legal.rightsMove' },
            { text: 'legal.rightsShared' },
            { text: 'legal.rightsUndo' },
          ],
        },
        paragraph('legal.rightsLaw'),
      ],
    },
    {
      id: 'com-quem-falar',
      title: 'legal.officerTitle',
      summary: 'legal.officerSummary',
      blocks: [
        paragraph('legal.officerWho', {
          name: define('legal.defineName'),
          email: define('legal.defineEmail'),
        }),
      ],
    },
    {
      id: 'mudancas',
      title: 'legal.pageChangesTitle',
      summary: 'legal.pageChangesSummary',
      blocks: [paragraph('legal.pageChangesDate', { terms: LINKS.terms })],
    },
  ],
}
