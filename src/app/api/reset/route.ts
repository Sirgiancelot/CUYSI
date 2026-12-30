// DELETE /api/reset?mode=montos|completo
//  · mode=montos  -> SOLO se borran los datos de dinero y números: movimientos,
//    saldos de cuentas (vuelven a 0), presupuestos, metas, deudas, inversiones
//    y pagos programados. MANTIENE categorías, cuentas, plantillas, etiquetas,
//    reglas, listas y todas las preferencias (tema, escala, orden de tarjetas…).
//  · mode=completo (por defecto) -> restablecimiento TOTAL: se borra TODO,
//    incluidas cuentas, categorías, plantillas y TODAS las preferencias; la
//    app queda como recién instalada.
import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'

export async function DELETE(req: NextRequest) {
  const mode = req.nextUrl.searchParams.get('mode') === 'montos' ? 'montos' : 'completo'
  try {
    if (mode === 'montos') {
      // ---- Reset de MONTOS: solo números y dinero ----
      await db.transaction.deleteMany()
      await db.goalContribution.deleteMany()
      await db.debtPayment.deleteMany()
      await db.budget.deleteMany()
      await db.planned.deleteMany()
      await db.debt.deleteMany()
      await db.goal.deleteMany()
      await db.investment.deleteMany()
      // los saldos de las cuentas vuelven a cero (las cuentas NO se borran)
      await db.account.updateMany({ data: { initialBalance: 0 } })
      return NextResponse.json({ ok: true, mode })
    }
    // ---- Reset COMPLETO: todo, incluidas las preferencias ----
    await db.transaction.deleteMany()
    await db.goalContribution.deleteMany()
    await db.debtPayment.deleteMany()
    await db.sharedItem.deleteMany()
    await db.sharedList.deleteMany()
    await db.shoppingItem.deleteMany()
    await db.shoppingList.deleteMany()
    await db.warranty.deleteMany()
    await db.loyaltyCard.deleteMany()
    await db.debt.deleteMany()
    await db.goal.deleteMany()
    await db.investment.deleteMany()
    await db.budget.deleteMany()
    await db.planned.deleteMany()
    await db.template.deleteMany()
    await db.rule.deleteMany()
    await db.savedFilter.deleteMany()
    await db.tag.deleteMany()
    await db.account.deleteMany()
    await db.category.deleteMany()
    await db.rate.deleteMany()
    await db.member.deleteMany()
    await db.setting.deleteMany()
    return NextResponse.json({ ok: true, mode })
  } catch (err) {
    console.error('RESET_ERROR', err)
    return NextResponse.json({ error: 'No se pudo restablecer' }, { status: 500 })
  }
}
