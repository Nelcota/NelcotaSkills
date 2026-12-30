const reais = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' })

/** Cents as "R$ 99,90", with a space that never breaks the line. */
export const formatMoney = (cents: number) => reais.format(cents / 100)
