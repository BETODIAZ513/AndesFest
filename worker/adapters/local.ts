import { type Order, money, billNames, dateTime } from '../../shared/model'
import { DB, insist } from '../db'
import type { Gateway, Payment, Billing, Shipping, MapService, Mail } from '../ports'

export function localGateway(db: DB): Gateway {
  const check = (purchase: string) =>
    db.first<Payment>(
      "SELECT purchase,reference,provider,merchant,currency,amount,result,CASE WHEN result='approved' THEN updated END AS approvedAt FROM charges WHERE purchase=?",
      purchase
    )
  return {
    check,
    async start(o) {
      await db.run(
        `INSERT INTO charges(purchase,reference,provider,merchant,currency,amount,result)
    VALUES(?,?,?,?,?,?,'pending') ON CONFLICT(purchase) DO NOTHING`,
        o.id,
        'local-' + o.id,
        'local',
        o.merchant,
        o.currency,
        o.amount
      )
      const transaction = await check(o.id)
      insist(transaction, 'Cobro pendiente de verificación.', 503)
      return transaction
    },
    async simulate(purchase, outcome) {
      await db.run(
        `UPDATE charges SET result=?,updated=unixepoch() WHERE purchase=? AND result IN ('pending','review')`,
        outcome,
        purchase
      )
    },
    async void(purchase) {
      await db.run(
        `UPDATE charges SET result='void',updated=unixepoch() WHERE purchase=? AND result='pending'`,
        purchase
      )
      return check(purchase)
    },
    async refund(purchase, key) {
      await db.run(
        `UPDATE charges SET result='refunded',refund_ref=?,updated=unixepoch() WHERE purchase=? AND result='approved'`,
        key,
        purchase
      )
      const charge = await check(purchase)
      insist(charge?.result === 'refunded', 'El reembolso sigue en revisión.', 409)
      return charge
    },
  }
}

const printable = (order: Order) => [
  order.label,
  'Responsable · ' + order.issuer,
  'Referencia · ' + order.id,
  'Fecha · ' + dateTime(order.paid_at ?? order.created),
  'Conceptos · ' + money(order.amount - order.fee),
  'Envío · ' + money(order.fee),
  'Total · ' + money(order.amount),
]
export const localBilling: Billing = {
  async issue(o, kind, _key, original) {
    if (kind === 'nota') insist(original, 'Primero debe emitirse el comprobante.', 409)
    return { boleta: 'B001-', factura: 'F001-', nota: 'NC01-' }[kind] + o.id.replace('AF-', '')
  },
  async file(r, o) {
    const lines = [
      'ANDESFEST · DOCUMENTO LOCAL SIN VALIDEZ TRIBUTARIA',
      '',
      billNames[r.kind] + ' · ' + r.number,
      ...(r.original ? ['Documento de origen · ' + r.original] : []),
      ...printable(o),
    ]
    return new Response('\ufeff' + lines.join('\r\n'), {
      headers: {
        'Content-Type': 'text/plain; charset=utf-8',
        'Content-Disposition': `attachment; filename="${r.number}.txt"`,
        'Cache-Control': 'private, no-store',
      },
    })
  },
}

export const localShipping: Shipping = {
  async quote(address) {
    const district = address.district
      .toLocaleLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
    return [
      'ayacucho',
      'huamanga',
      'jesus nazareno',
      'san juan bautista',
      'carmen alto',
      'andres avelino caceres',
      'andres avelino caceres dorregaray',
    ].includes(district)
      ? 1500
      : null
  },
  async dispatch(o) {
    return 'GUIA-AYAC-' + o.id.slice(3)
  },
  async track(o) {
    return { state: o.delivery, updated: o.updated }
  },
}
export const localMaps: MapService = {
  location: (place, directions) => ({ place, directions, link: null }),
}
export function localMail(db: DB): Mail {
  return {
    async link(_email, _purpose, token) {
      return { token }
    },
    async send(user, key, subject, message) {
      await db.run(
        'INSERT INTO notices(id,user,subject,message) VALUES(?,?,?,?) ON CONFLICT(id) DO NOTHING',
        key,
        user,
        subject,
        message
      )
    },
  }
}
