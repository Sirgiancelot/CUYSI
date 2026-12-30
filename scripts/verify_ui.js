/* eslint-disable @typescript-eslint/no-require-imports */
// Verificación E2E del lote R46 (UI móvil) + flujo del botón «Por voz».
// Usa micrófono simulado de Chromium (--use-fake-device-for-media-stream).
// Ejecutar: node scripts/verify_ui.js
const { chromium } = require('playwright')
const fs = require('fs')

const BASE = 'http://localhost:3000'
const SHOTS = '/home/z/my-project/scripts/shots'
fs.mkdirSync(SHOTS, { recursive: true })

const results = []
function check(name, ok, extra = '') {
  results.push(`${ok ? 'PASS' : 'FAIL'} — ${name}${extra ? ` (${extra})` : ''}`)
}

async function main() {
  const browser = await chromium.launch({
    args: [
      '--use-fake-device-for-media-stream',
      '--use-fake-ui-for-media-stream',
      '--autoplay-policy=no-user-gesture-required',
    ],
  })

  // ================= MÓVIL 390x844 =================
  const mctx = await browser.newContext({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
    deviceScaleFactor: 1,
    locale: 'es-PE',
  })
  const p = await mctx.newPage()
  p.on('pageerror', (e) => console.log('[pageerror]', String(e).slice(0, 300)))
  await p.goto(BASE, { waitUntil: 'domcontentloaded', timeout: 60000 })
  await p.waitForTimeout(3500)
  await p.screenshot({ path: `${SHOTS}/m1-home-top.png` })

  // ---- R46i: header — monto a la derecha del título
  const header = p.locator('header').first()
  const title = header.locator('p').first()
  const money = header.locator('span.tabular').first()
  const tb = await title.boundingBox()
  const mb = await money.boundingBox()
  check('R46i header: monto a la derecha del título', !!tb && !!mb && mb.x > tb.x, `title.x=${tb?.x} money.x=${mb?.x}`)
  check('R46i header: dentro de pantalla', !!mb && mb.x + mb.width <= 390, `money.right=${mb ? (mb.x + mb.width).toFixed(0) : 'n/a'}`)

  // ---- R46c: chips sin salirse de la pantalla
  await p.getByRole('heading', { name: 'Mis cuentas' }).waitFor({ timeout: 15000 })
  const chips = p.locator('[aria-label="Filtros rápidos"] button')
  const nChips = await chips.count()
  let chipsOk = nChips > 0
  for (let i = 0; i < nChips; i++) {
    const b = await chips.nth(i).boundingBox()
    if (!b || b.x < 0 || b.x + b.width > 390.5) chipsOk = false
  }
  check('R46c chips: todos visibles sin desbordar', chipsOk, `n=${nChips}`)
  await p.screenshot({ path: `${SHOTS}/m2-chips-cuentas.png` })

  // ---- R46b: mis cuentas — 3 por línea
  const accGrid = p.getByRole('heading', { name: 'Mis cuentas' }).locator('xpath=../following-sibling::div[contains(@class,"grid")][1]')
  const firstCards = accGrid.locator('button')
  const totalCards = await firstCards.count()
  const b0 = await firstCards.nth(0).boundingBox()
  const b1 = await firstCards.nth(1).boundingBox()
  const b2 = await firstCards.nth(2).boundingBox()
  const b3 = totalCards > 3 ? await firstCards.nth(3).boundingBox() : null
  const threePerRow = !!b0 && !!b1 && !!b2 && Math.abs(b0.y - b1.y) < 3 && Math.abs(b0.y - b2.y) < 3 && !!b3 && b3.y > b0.y
  check('R46b Mis cuentas: 3 en la primera línea, más en la siguiente', threePerRow, `cards=${totalCards}`)

  // ---- R46e: Registros diarios — 5 plegados (primera tarjeta visible, pestaña Cuentas)
  const rdTitle = p.getByText('Registros diarios').first()
  await rdTitle.scrollIntoViewIfNeeded()
  await p.waitForTimeout(400)
  const rdCard = rdTitle.locator('xpath=ancestor::div[@data-slot="card"][1]')
  const txCards = rdCard.locator('[aria-label^="Movimiento:"]')
  const collapsedCount = await txCards.count()
  check('R46e plegado: 5 registros visibles', collapsedCount === 5, `n=${collapsedCount}`)
  await p.screenshot({ path: `${SHOTS}/m3-registros-5.png` })

  // desplegar → 10
  const expandBtn = rdCard.locator('button[aria-label="Desplegar los últimos 10 registros"]').first()
  if (await expandBtn.count()) {
    await expandBtn.click()
    await p.waitForTimeout(600)
    const expandedCount = await txCards.count()
    check('R46e desplegado: 10 registros visibles', expandedCount === 10, `n=${expandedCount}`)
    await p.screenshot({ path: `${SHOTS}/m4-registros-10.png` })
    // al desplegar el botón cambia de etiqueta: localizar el de plegar
    await rdCard.locator('button[aria-label="Plegar: ver los últimos 5 registros"]').first().click()
  } else {
    check('R46e desplegado: botón presente', false)
  }

  // ---- R46a: Estructura de gastos — círculo a la izquierda, datos a la derecha
  const estrucTitle = p.getByText('Estructura de gastos · últimos 30 días').first()
  await estrucTitle.scrollIntoViewIfNeeded()
  await p.waitForTimeout(500)
  const card = estrucTitle.locator('xpath=ancestor::div[@data-slot="card"][1]')
  const donut = card.locator('.recharts-surface').first()
  const db = await donut.boundingBox()
  const cb = await card.boundingBox()
  const leftOk = !!db && !!cb && (db.x - cb.x) < cb.width * 0.45 && db.width < cb.width * 0.45
  check('R46a estructura: círculo compacto a la izquierda', leftOk, `donut.x=${db?.x?.toFixed(0)} card.x=${cb?.x?.toFixed(0)} donut.w=${db?.width?.toFixed(0)}`)
  await p.screenshot({ path: `${SHOTS}/m5-estructura.png` })

  // ---- R46j: flujo «Por voz» (botón de la caja de acciones)
  const porVozBtn = p.locator('button', { hasText: 'Por voz' }).first()
  await porVozBtn.scrollIntoViewIfNeeded()
  await porVozBtn.click()
  await p.waitForTimeout(1200)
  const dialogOpen = await p.getByRole('dialog').count()
  const recording = await p.getByText(/Grabando…/).count()
  check('R46j Por voz: diálogo abre y empieza a grabar', dialogOpen > 0 && recording > 0, `dialog=${dialogOpen} rec=${recording}`)
  await p.screenshot({ path: `${SHOTS}/m6-voz-grabando.png` })

  // esperar ~4 s de "habla" (audio simulado) y terminar
  await p.waitForTimeout(4000)
  const stopBtn = p.getByRole('button', { name: 'Terminar grabación y transcribir' }).first()
  if (await stopBtn.count()) {
    await stopBtn.click()
  } else {
    await p.locator('button[aria-label="Terminar grabación y transcribir"]').first().click()
  }
  await p.waitForTimeout(1500)
  const transcribing = await p.getByText(/Transcribiendo el audio/).count()
  check('R46j Por voz: transcribiendo tras terminar', transcribing > 0 || (await p.getByText(/Escuchado|no se entendió|no respondió|Se escuchó/i).count()) > 0)
  await p.screenshot({ path: `${SHOTS}/m7-voz-transcribiendo.png` })

  // esperar resultado (fake audio → probablemente aviso; no debe colgarse)
  try {
    await p.waitForSelector('text=/Escuchado:|no se entendió|no respondió|Se escuchó muy poco|Intentar de nuevo/i', { timeout: 100000 })
    const voiceState = (await p.getByText(/Escuchado:|no se entendió|no respondió|Se escuchó muy poco/i).count()) > 0
    check('R46j Por voz: el flujo termina con respuesta clara (sin colgarse)', voiceState)
  } catch {
    check('R46j Por voz: el flujo termina con respuesta clara (sin colgarse)', false)
  }
  await p.screenshot({ path: `${SHOTS}/m8-voz-resultado.png` })
  // cerrar diálogo (Radix usa el nombre accesible «Close»)
  const closeBtn = p.getByRole('button', { name: 'Close' })
  if (await closeBtn.count()) await closeBtn.first().click().catch(() => {})
  else await p.keyboard.press('Escape').catch(() => {})
  await p.waitForTimeout(700)
  if (await p.getByRole('dialog').count()) await p.keyboard.press('Escape').catch(() => {})
  await p.waitForTimeout(500)

  // ---- Resumen: R46d flujo de caja numerado + R46f deuda-ingresos + R46g botón esquina
  await p.getByRole('tab', { name: /Resumen/ }).click()
  await p.waitForTimeout(1200)
  await p.screenshot({ path: `${SHOTS}/m9-resumen.png` })

  // R46g: botón «añadir al inicio» en la esquina superior derecha de cada tarjeta
  const firstPanelCard = p.locator('[data-slot="card"]').filter({ hasText: 'Relación deuda-ingresos' }).first()
  const cornerBtn = firstPanelCard.locator('[data-slot="card-action"] button').first()
  const btnB = await cornerBtn.boundingBox()
  const cardB = await firstPanelCard.boundingBox()
  const cornerOk = !!btnB && !!cardB && (btnB.y - cardB.y) < 30 && (cardB.x + cardB.width - (btnB.x + btnB.width)) < 30
  check('R46g botón de inicio en esquina superior derecha', cornerOk, `btn.y-card.y=${btnB && cardB ? (btnB.y - cardB.y).toFixed(0) : 'n/a'}px`)

  // R46f: deuda-ingresos — dona a la izquierda
  const diDonut = firstPanelCard.locator('.recharts-surface').first()
  const ddb = await diDonut.boundingBox()
  const dcb = await firstPanelCard.boundingBox()
  const diOk = !!ddb && !!dcb && (ddb.x - dcb.x) < dcb.width * 0.45
  check('R46f deuda-ingresos: círculo a la izquierda, datos a la derecha', diOk, `donut.x-card.x=${ddb && dcb ? (ddb.x - dcb.x).toFixed(0) : 'n/a'}px`)

  // R46d: tarjeta «Flujo de caja» desde el selector (si ya está agregada, se conserva)
  await p.getByRole('button', { name: /Selector de tarjetas/ }).click()
  await p.waitForTimeout(800)
  await p.getByRole('tab', { name: 'Flujo de caja' }).click()
  await p.waitForTimeout(400)
  const addBtn = p.getByRole('button', { name: /^Agregar tarjeta al panel/ }).first()
  if (await addBtn.count()) await addBtn.click().catch(() => {})
  await p.keyboard.press('Escape')
  await p.waitForTimeout(600)
  // asegurar que el selector esté cerrado
  if (await p.getByRole('dialog').count()) {
    const c = p.getByRole('button', { name: 'Close' })
    if (await c.count()) await c.first().click().catch(() => {})
    await p.waitForTimeout(600)
  }
  const fcCard = p.locator('[data-slot="card"]:visible').filter({ hasText: 'Flujo de efectivo total' }).first()
  await fcCard.scrollIntoViewIfNeeded()
  await p.waitForTimeout(500)
  const num1 = await fcCard.locator('ol li').nth(0).locator('span').first().textContent()
  const liCount = await fcCard.locator('ol li').count()
  check('R46d flujo de caja: lista numerada 1/2/3 sin viñetas', liCount === 3 && num1?.trim() === '1' && liCount === 3, `li=${liCount} n1=${num1?.trim()}`)
  await p.screenshot({ path: `${SHOTS}/m10-flujo-numerado.png` })

  await mctx.close()

  console.log('\n===== RESULTADOS (móvil) =====')
  for (const r of results) console.log(r)

  // ================= ESCRITORIO (sanity) =================
  try {
    const dctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'es-PE' })
    const dp = await dctx.newPage()
    dp.on('pageerror', (e) => console.log('[desktop pageerror]', String(e).slice(0, 300)))
    await dp.goto(BASE, { waitUntil: 'domcontentloaded', timeout: 60000 })
    await dp.waitForTimeout(3000)
    await dp.screenshot({ path: `${SHOTS}/d1-home.png` })
    const desktopOk = await dp.getByRole('heading', { name: 'Mis cuentas' }).count()
    check('Escritorio: la página de inicio carga', desktopOk > 0)
    await dctx.close()
  } catch (e) {
    check('Escritorio: la página de inicio carga', false, String(e).slice(0, 120))
  }
  await browser.close()

  console.log('\n===== RESULTADOS (final) =====')
  for (const r of results) console.log(r)
  const fails = results.filter((r) => r.startsWith('FAIL')).length
  console.log(`\n${results.length - fails}/${results.length} PASS`)
  process.exit(fails > 0 ? 1 : 0)
}

main().catch((e) => { console.error('SCRIPT ERROR', e); process.exit(2) })
