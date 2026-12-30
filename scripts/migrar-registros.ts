// Agrega la tarjeta «Registros» como primera tarjeta visual de la pestaña Cuentas.
// Es idempotente: si ya existe, no cambia nada.
import { PrismaClient } from '@prisma/client'

const prisma = new PrismaClient()

const KEY = 'cuentasCards'

async function main() {
  const cur = await prisma.setting.findUnique({ where: { key: KEY } })
  let arr: string[] = []
  try {
    const parsed = JSON.parse(cur?.value || '[]') as string[]
    if (Array.isArray(parsed)) arr = parsed
  } catch { /* valor corrupto: se reconstruye */ }
  arr = [...new Set(arr)].filter((id) => typeof id === 'string')
  if (!arr.includes('registros')) {
    const next = ['registros', ...arr]
    await prisma.setting.upsert({
      where: { key: KEY },
      update: { value: JSON.stringify(next) },
      create: { key: KEY, value: JSON.stringify(next) },
    })
    console.log('cuentasCards actualizado ->', next)
  } else {
    console.log('cuentasCards ya incluye «registros»:', arr)
  }
}

main()
  .catch((e) => { console.error(e); process.exit(1) })
  .finally(() => prisma.$disconnect())
