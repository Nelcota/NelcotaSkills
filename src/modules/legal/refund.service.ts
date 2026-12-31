import { CONTACT, define, LINKS, paragraph, strong } from './legal.service'
import type { LegalDocument, LegalTable } from './legal.types'

const CASES: LegalTable = {
  kind: 'table',
  heads: ['legal.casesWhat', 'legal.casesAnswer'],
  rows: [
    [{ text: 'legal.caseYesterday' }, { text: 'legal.answerAll' }],
    [{ text: 'legal.caseYearly' }, { text: 'legal.answerAll' }],
    [{ text: 'legal.caseUsed' }, { text: 'legal.answerAll' }],
    [{ text: 'legal.caseTwice' }, { text: 'legal.answerTwice' }],
    [{ text: 'legal.caseLate' }, { text: 'legal.answerLate' }],
    [
      { text: 'legal.caseForgot' },
      { text: 'legal.answerForgot', parts: { rule: define('legal.defineRule') } },
    ],
  ],
}

export const REFUND: LegalDocument = {
  path: '/reembolso',
  title: 'legal.refundTitle',
  lead: 'legal.refundLead',
  updatedOn: '2026-12-28',
  sections: [
    {
      id: 'os-primeiros-7-dias',
      title: 'legal.daysTitle',
      summary: 'legal.daysSummary',
      blocks: [
        { kind: 'days' },
        paragraph('legal.daysCount'),
        {
          kind: 'box',
          title: 'legal.daysBox',
          hint: 'legal.daysBoxHint',
          action: 'legal.daysBoxAction',
          to: '/assinatura',
        },
      ],
    },
    {
      id: 'quando-o-dinheiro-volta',
      title: 'legal.moneyTitle',
      summary: 'legal.moneySummary',
      blocks: [
        {
          kind: 'list',
          items: [
            { text: 'legal.moneyPix', parts: { method: strong('legal.pix') } },
            { text: 'legal.moneyCard', parts: { method: strong('legal.card') } },
          ],
        },
        paragraph('legal.moneyProof'),
      ],
    },
    {
      id: 'exemplos',
      title: 'legal.casesTitle',
      summary: 'legal.casesSummary',
      blocks: [CASES],
    },
    {
      id: 'se-algo-nao-funcionar',
      title: 'legal.brokenTitle',
      summary: 'legal.brokenSummary',
      blocks: [
        CONTACT,
        paragraph('legal.brokenFix'),
        paragraph('legal.brokenRules', { terms: LINKS.terms, privacy: LINKS.privacy }),
      ],
    },
  ],
}
