import { test, expect as expectBase } from './support/test'
import { seedWorld, ids } from './support/seed'
import { entrarComoCliente } from './support/flows'
import { conSemanaAnterior } from './support/historial'

// Qué es un récord (lib/marcasSeries): más carga que nunca PARA ESAS MISMAS REPETICIONES, solo con series marcadas y
// sin calentamiento, y solo si ya había historial. Y qué se guarda por serie (done true/false) y qué dice el cierre del guardado.

test.setTimeout(120_000)
const expect = expectBase.configure({ timeout: 30_000 })

type Fake = Parameters<typeof seedWorld>[0]
/** Las series guardadas de la posición `ri` en la semana de hoy (semana 2 → w1) */
const guardadas = (fake: Fake, ri = 0) => {
  for (const f of fake.rows('registros').filter(r => r.clientId === ids.client)) {
    const e = (f.logs as Record<string, { sets?: Record<string, { weight?: string; reps?: string; done?: boolean }> }>)?.[`ex_w1_d0_r${ri}`]
    if (e) return e.sets
  }
  return undefined
}

/** Cierra el descanso a pantalla completa que sale al marcar una serie, si está (tapa el resto de botones) */
async function cerrarDescanso(page: Parameters<Parameters<typeof test>[2]>[0]['page']) {
  const listo = page.getByRole('button', { name: 'Listo, siguiente serie' })
  if (await listo.isVisible().catch(() => false)) await listo.click()
}

async function abrirLista(page: Parameters<Parameters<typeof test>[2]>[0]['page']) {
  await entrarComoCliente(page)
  await page.getByRole('button', { name: 'Empezar entrenamiento' }).click()
  await page.getByRole('button', { name: 'Ver todos los ejercicios en lista' }).click()
}

test('la primera vez que se registra un ejercicio no es récord (ni en el cierre ni en el aviso)', async ({ page, fake }) => {
  seedWorld(fake, { clientHasAccount: true, clientConsented: true })
  const avisos: { title: string }[] = []
  await page.route('**/functions/v1/send-push', async route => {
    avisos.push(JSON.parse(route.request().postData() || '{}'))
    await route.fulfill({ status: 200, contentType: 'application/json', body: '{"ok":true}' })
  })
  await entrarComoCliente(page)
  await page.getByRole('button', { name: 'Empezar entrenamiento' }).click()
  for (let i = 0; i < 8; i++) {
    await page.getByRole('button', { name: 'HECHO' }).click()
    const saltar = page.getByRole('button', { name: /Listo, siguiente serie/ })
    if (await saltar.isVisible().catch(() => false)) await saltar.click()
  }
  await expect(page.getByText(/Nuevo PR/)).toHaveCount(0)
  await page.getByRole('button', { name: /Terminar entrenamiento/ }).click()
  await expect(page.getByText(/récord/i)).toHaveCount(0)
  await page.getByRole('button', { name: /Guardar y terminar/ }).click()
  await expect(page.getByText('¡Buen trabajo!')).toBeVisible()
  await expect(page.getByText(/Récord nuevo/)).toHaveCount(0)
  await expect.poll(() => avisos.find(a => (a as { trainerId?: string }).trainerId)?.title).toBe('Sesión completada 💪')
})

test('solo cuenta una serie marcada con las mismas repeticiones; lo tecleado sin marcar no', async ({ page, fake }) => {
  seedWorld(fake, { clientHasAccount: true, clientConsented: true })
  conSemanaAnterior(fake, { 0: [['100', '5'], ['100', '5'], ['100', '5']] })
  await abrirLista(page)

  // 105 × 3: más kilos, pero nunca hizo 3 repeticiones → no hay con qué compararlo, no es récord
  await page.getByLabel('Peso serie 1').first().fill('105')
  await page.getByLabel('Repeticiones serie 1').first().fill('3')
  await page.getByRole('button', { name: 'Marcar serie 1 como hecha' }).first().click()
  await expect(page.getByText(/Nuevo PR/)).toHaveCount(0)
  await page.getByRole('button', { name: 'Listo, siguiente serie' }).click()

  // 150 × 5 tecleado y SIN marcar: no cuenta
  await page.getByLabel('Peso serie 2').first().fill('150')
  await page.getByLabel('Repeticiones serie 2').first().fill('5')

  // 105 × 5 marcada: bate los 100 × 5 anteriores
  await page.getByLabel('Peso serie 3').first().fill('105')
  await page.getByLabel('Repeticiones serie 3').first().fill('5')
  await page.getByRole('button', { name: 'Marcar serie 3 como hecha' }).first().click()
  await expect(page.getByText(/Nuevo PR/)).toBeVisible()
  await expect(page.getByText(/antes 100kg/)).toBeVisible()
  await cerrarDescanso(page)

  await page.getByRole('button', { name: /Terminar entrenamiento/ }).click()
  await expect(page.getByText('🏆 1 récord batido')).toBeVisible()
  await expect(page.getByText('105kg × 5').first()).toBeVisible()
  await expect(page.getByText('150kg')).toHaveCount(0)
})

test('cada serie guarda si se hizo (true o false) y al recargar sigue marcada', async ({ page, fake }) => {
  seedWorld(fake, { clientHasAccount: true, clientConsented: true })
  conSemanaAnterior(fake, { 0: [['100', '5']] })
  await abrirLista(page)
  await page.getByRole('button', { name: 'Marcar serie 1 como hecha' }).first().click()
  await page.getByRole('button', { name: 'Listo, siguiente serie' }).click()
  await expect.poll(() => guardadas(fake)?.['0']?.done, { timeout: 20_000 }).toBe(true)
  // Las demás no se hicieron: se guardan explícitamente como false, no sin marca (que se confundiría con un registro antiguo)
  expect(guardadas(fake)?.['1']?.done).toBe(false)
  expect(guardadas(fake)?.['2']?.done).toBe(false)

  // Recargar a medias: la serie hecha sigue hecha y marcar otra no deshace la anterior
  await page.reload()
  await page.getByRole('button', { name: /Empezar entrenamiento|Continuar/ }).first().click()
  // La app recuerda la vista en lista: ya no hay botón para pasar a ella
  await expect(page.getByRole('button', { name: 'Marcar serie 1 como no hecha' }).first()).toBeVisible()
  await page.getByRole('button', { name: 'Marcar serie 2 como hecha' }).first().click()
  await expect.poll(() => guardadas(fake)?.['1']?.done, { timeout: 20_000 }).toBe(true)
  expect(guardadas(fake)?.['0']?.done).toBe(true)
})

test('sin conexión, el cierre no dice que el entrenador ya la ve; al volver la conexión, sí', async ({ page, fake, context }) => {
  seedWorld(fake, { clientHasAccount: true, clientConsented: true })
  await entrarComoCliente(page)
  await page.getByRole('button', { name: 'Empezar entrenamiento' }).click()
  await expect(page.getByRole('button', { name: 'HECHO' })).toBeVisible() // el entreno (carga diferida) ya está en pantalla antes de cortar la red
  await context.setOffline(true)
  await page.getByRole('button', { name: 'HECHO' }).click()
  await cerrarDescanso(page)
  await page.getByRole('button', { name: 'Terminar', exact: true }).click() // a medias: en la cabecera se llama solo «Terminar»
  await page.getByRole('button', { name: /Terminar igual/ }).click()
  await expect(page.getByText('¡Buen trabajo!')).toBeVisible()
  await expect(page.getByText(/guardada en este dispositivo/)).toBeVisible()
  await expect(page.getByText('Tu entrenador verá tu sesión.')).toHaveCount(0)

  await context.setOffline(false)
  await expect(page.getByText('Tu entrenador verá tu sesión.')).toBeVisible()
})
