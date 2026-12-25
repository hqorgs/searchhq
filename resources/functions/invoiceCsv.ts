/** A closed billing period as a CSV file, for a spreadsheet or the books. */

export interface InvoiceLine { description: string, quantity: number, unit: string, unitCents: number, amountCents: number }
export interface Invoice { id: string, periodStart: string, periodEnd: string, planTier: string, totalCents: number, lineItems: InvoiceLine[] }

const cell = (value: string | number): string => /[",\r\n]/.test(String(value)) ? `"${String(value).replaceAll('"', '""')}"` : String(value)
/** Dollars without rounding: a price for one search can be a fraction of a cent. */
export const dollars = (cents: number): string => (cents / 100).toFixed(Number.isInteger(cents) ? 2 : 6)

export function invoiceCsv(invoice: Invoice): string {
  const [from, to] = [invoice.periodStart, invoice.periodEnd].map(edge => edge.slice(0, 10))
  const rows: Array<Array<string | number>> = [
    ['Invoice', 'From (UTC)', 'To (UTC)', 'Plan', 'Item', 'Quantity', 'Unit', 'Unit price (USD)', 'Amount (USD)'],
    ...invoice.lineItems.map(line => [invoice.id, from!, to!, invoice.planTier, line.description, line.quantity, line.unit, dollars(line.unitCents), dollars(line.amountCents)]),
    [invoice.id, from!, to!, invoice.planTier, 'Total', '', '', '', dollars(invoice.totalCents)],
  ]
  return rows.map(row => `${row.map(cell).join(',')}\r\n`).join('')
}

/** A link that saves the file, made in the page: the API answers the same numbers as JSON. */
export const invoiceCsvHref = (invoice: Invoice): string => `data:text/csv;charset=utf-8,${encodeURIComponent(invoiceCsv(invoice))}`
