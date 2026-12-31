import { CONTACT, define, LINKS, paragraph } from './legal.service'
import type { LegalDocument } from './legal.types'

const DAYS = define('legal.defineDays')

export const TERMS: LegalDocument = {
  path: '/termos',
  title: 'legal.termsTitle',
  lead: 'legal.termsLead',
  updatedOn: '2026-12-28',
  sections: [
    {
      id: 'o-que-voce-assina',
      title: 'legal.signingTitle',
      summary: 'legal.signingSummary',
      blocks: [paragraph('legal.signingWhat'), paragraph('legal.signingFree')],
    },
    {
      id: 'sua-conta',
      title: 'legal.accountTitle',
      summary: 'legal.accountSummary',
      blocks: [
        paragraph('legal.accountEmail', { subscription: LINKS.subscription }),
        paragraph('legal.accountPeople', { people: define('legal.definePeople') }),
      ],
    },
    {
      id: 'preco-e-renovacao',
      title: 'legal.priceTitle',
      summary: 'legal.priceSummary',
      blocks: [
        {
          kind: 'list',
          items: [
            { text: 'legal.priceRenewal' },
            { text: 'legal.priceNotice' },
            { text: 'legal.priceGrace' },
            { text: 'legal.priceCoupon' },
            { text: 'legal.priceChange', parts: { days: DAYS } },
          ],
        },
      ],
    },
    {
      id: 'cancelar',
      title: 'legal.cancelTitle',
      summary: 'legal.cancelSummary',
      blocks: [
        paragraph('legal.cancelUntil'),
        paragraph('legal.cancelRefund', { refund: LINKS.refund }),
      ],
    },
    {
      id: 'o-que-voce-pode-fazer',
      title: 'legal.useTitle',
      summary: 'legal.useSummary',
      blocks: [
        paragraph('legal.useYours'),
        paragraph('legal.useCopy', { license: define('legal.defineLicense') }),
      ],
    },
    {
      id: 'o-que-a-skill-nao-garante',
      title: 'legal.limitTitle',
      summary: 'legal.limitSummary',
      blocks: [paragraph('legal.limitReview'), paragraph('legal.limitRights')],
    },
    {
      id: 'mudancas',
      title: 'legal.changesTitle',
      summary: 'legal.changesSummary',
      blocks: [paragraph('legal.changesDate', { days: DAYS })],
    },
    {
      id: 'quem-somos',
      title: 'legal.companyTitle',
      summary: 'legal.companySummary',
      blocks: [
        paragraph('legal.companyData', {
          name: define('legal.defineCompany'),
          number: define('legal.defineNumber'),
          address: define('legal.defineAddress'),
        }),
        CONTACT,
        paragraph('legal.companyLaw'),
      ],
    },
  ],
}
