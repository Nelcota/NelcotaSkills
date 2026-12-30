/** Which document a masked number is: only a CNPJ has a slash. */
export const documentKind = (document: string) => (document.includes('/') ? 'CNPJ' : 'CPF')
