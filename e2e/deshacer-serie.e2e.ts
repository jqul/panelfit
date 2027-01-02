import { test, expect as expectBase } from './support/test'
import { seedWorld, ids } from './support/seed'
import { entrarComoCliente } from './support/flows'
import { conSemanaAnterior } from './support/historial'

// «Deshacer» al marcar una serie: devuelve el estado completo (fila, registro guardado, bajadas del top set, descanso y
// récord), solo vale para la última, se va solo y desaparece si se tocó algo de ese ejercicio en medio.

test.setTimeout(120_000)
const expect = expectBase.configure({ timeout: 30_000 })

const conBackoff = (fake: Parameters<typeof seedWorld>[0]) => {
  const plan = fake.rows('planes').find(r => r.clientId === ids.client)!.plan.P
  plan.weeks[0].days[0].exercises[0] = { ...plan.weeks[0].days[0].exercises[0], name: 'Sentadilla', sets: '3x3', weight: '', rir: '1', backoff: { pct: 85, reps: '5' } }
}

/** La entrada guardada del primer ejercicio de la sesión de HOY: si hay semanas anteriores sembradas, la de la última semana */
const entradaDeHoy = (fake: Parameters<typeof seedWorld>[0]) => {
  const filas = fake.rows('registros').filter(r => r.clientId === ids.client)
  const claves = filas.flatMap(f => Object.entries((f.logs ?? {}) as Record<string, unknown>)).filter(([k]) => k.endsWith('_r0')).sort(([a], [b]) => a.localeCompare(b))
  return claves[claves.length - 1]?.[1]
}

/** Lo que hay guardado de la serie `n` (0 = primera) del primer ejercicio del plan de prueba */
const serie = (fake: Parameters<typeof seedWorld>[0], n = 0) =>
  (entradaDeHoy(fake) as { sets?: Record<string, { velocity?: number; weight?: string }> } | undefined)?.sets?.[String(n)]

/** La entrada guardada del primer ejercicio, entera */
const entrada = entradaDeHoy

const deshacer = (page: Parameters<Parameters<typeof test>[2]>[0]['page']) => page.getByRole('button', { name: /^Deshacer la serie/ })

test('lista: deshacer el top set devuelve todo: la serie, las bajadas precargadas, el descanso y lo guardado', async ({ page, fake }) => {
  seedWorld(fake, { clientHasAccount: true, clientConsented: true })
  conBackoff(fake)
  await entrarComoCliente(page)
  await page.getByRole('button', { name: 'Empezar entrenamiento' }).click()
  await page.getByRole('button', { name: 'Ver todos los ejercicios en lista' }).click()
  const pesoBajada = page.getByLabel('Peso serie 2').first()
  const antes = await pesoBajada.inputValue()

  await page.getByLabel('Peso serie 1').first().fill('300')
  await page.getByLabel('Repeticiones serie 1').first().fill('3')
  // Lo escrito ya se guarda al teclear: esa es la foto de lo guardado ANTES de marcar
  await expect.poll(() => serie(fake), { timeout: 20_000 }).toEqual({ weight: '300', reps: '3' })
  const guardadoAntes = JSON.stringify(entrada(fake))
  await page.getByRole('button', { name: 'Marcar serie 1 como hecha' }).first().click()
  // Marcar: descanso a pantalla completa, bajadas calculadas, récord y lo guardado con la serie
  await expect(page.getByRole('button', { name: 'Listo, siguiente serie' })).toBeVisible()
  await expect(pesoBajada).toHaveValue('255')
  await expect.poll(() => JSON.stringify(entrada(fake)), { timeout: 20_000 }).not.toBe(guardadoAntes) // marcar cambia lo guardado (bajadas precargadas)

  // El aviso está por encima del descanso y se puede pulsar
  await expect(deshacer(page)).toHaveCount(1)
  await deshacer(page).click()

  await expect(page.getByRole('button', { name: 'Listo, siguiente serie' })).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Marcar serie 1 como hecha' }).first()).toBeVisible()
  await expect(pesoBajada).toHaveValue(antes)
  await expect(page.getByLabel('Peso serie 1').first()).toHaveValue('300') // lo escrito no se pierde, solo se desmarca
  await expect(deshacer(page)).toHaveCount(0)
  // Lo guardado vuelve a ser idéntico a lo que había justo antes de marcar
  await expect.poll(() => JSON.stringify(entrada(fake)), { timeout: 20_000 }).toBe(guardadoAntes)
})

test('foco: deshacer conserva lo escrito y la velocidad en pantalla, no deja nada guardado y se puede volver a marcar', async ({ page, fake }) => {
  seedWorld(fake, { clientHasAccount: true, clientConsented: true })
  conSemanaAnterior(fake, { 0: [['60', '5'], ['60', '5'], ['60', '5']] }) // sin historial no hay récord que enseñar
  await entrarComoCliente(page)
  await page.getByRole('button', { name: 'Empezar entrenamiento' }).click()
  const vel = page.getByLabel('Velocidad (m/s)')
  await vel.fill('0,45')
  await page.getByRole('button', { name: 'HECHO' }).click()
  await expect.poll(() => serie(fake)?.velocity, { timeout: 20_000 }).toBe(0.45)
  await expect(page.getByText(/Nuevo PR/)).toBeVisible() // el récord que salió de marcar

  await deshacer(page).click()
  await expect(page.getByText(/Nuevo PR/)).toHaveCount(0) // y se va con la serie
  await expect(page.getByRole('button', { name: 'Listo, siguiente serie' })).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'HECHO' })).toBeVisible()
  await expect(vel).toHaveValue('0,45')
  await expect.poll(() => serie(fake), { timeout: 20_000 }).toBeUndefined()

  // Volver a marcarla funciona y vuelve a guardar la velocidad
  await page.getByRole('button', { name: 'HECHO' }).click()
  await expect.poll(() => serie(fake)?.velocity, { timeout: 20_000 }).toBe(0.45)
})

test.describe('en móvil', () => {
  test.use({ viewport: { width: 390, height: 844 } })
test('varias series seguidas: un solo aviso, el de la última, que no tapa la acción siguiente, y deshace solo esa', async ({ page, fake }) => {
  seedWorld(fake, { clientHasAccount: true, clientConsented: true })
  await entrarComoCliente(page)
  await page.getByRole('button', { name: 'Empezar entrenamiento' }).click()
  await page.getByRole('button', { name: 'Ver todos los ejercicios en lista' }).click()

  await page.getByRole('button', { name: 'Marcar serie 1 como hecha' }).first().click()
  await page.getByRole('button', { name: 'Listo, siguiente serie' }).click()
  await expect.poll(() => serie(fake, 0)?.weight !== undefined, { timeout: 20_000 }).toBe(true)
  const guardadaAntes = serie(fake, 1) // la serie 2 tal y como estaba guardada antes de marcarla
  // Con el aviso en pantalla, la serie siguiente se puede marcar (no queda tapada) y el aviso pasa a ser el de la nueva
  await expect(deshacer(page)).toHaveCount(1)
  // En móvil tampoco queda sobre los botones de la cabecera (Terminar)
  const cabecera = (await page.getByRole('button', { name: /^Terminar/ }).first().boundingBox())!
  const avisoCaja = (await deshacer(page).boundingBox())!
  const chocan = (a: typeof cabecera, b: typeof cabecera) => !(a.x + a.width <= b.x || a.x >= b.x + b.width || a.y + a.height <= b.y || a.y >= b.y + b.height)
  expect(chocan(cabecera, avisoCaja)).toBe(false)
  const siguiente = page.getByRole('button', { name: 'Marcar serie 2 como hecha' }).first()
  const caja = (await siguiente.boundingBox())!
  const aviso = (await deshacer(page).boundingBox())!
  expect(caja.y + caja.height <= aviso.y || caja.y >= aviso.y + aviso.height || caja.x + caja.width <= aviso.x || caja.x >= aviso.x + aviso.width).toBe(true)
  await siguiente.click()
  await page.getByRole('button', { name: 'Listo, siguiente serie' }).click()
  await expect(deshacer(page)).toHaveCount(1)
  await expect(deshacer(page)).toHaveAccessibleName(/serie 2 de/)

  await deshacer(page).click()
  await expect(page.getByRole('button', { name: 'Marcar serie 2 como hecha' }).first()).toBeVisible()
  await expect(page.getByRole('button', { name: 'Marcar serie 1 como no hecha' }).first()).toBeVisible() // la anterior sigue hecha
  await expect.poll(() => serie(fake, 0)?.weight !== undefined, { timeout: 20_000 }).toBe(true)
  await expect.poll(() => serie(fake, 1), { timeout: 20_000 }).toEqual(guardadaAntes) // la serie 2 vuelve a lo guardado antes de marcarla
})
})

test('si se toca algo de ese ejercicio en medio, el aviso se va en vez de ofrecer algo inexacto; y se va solo a los segundos', async ({ page, fake }) => {
  seedWorld(fake, { clientHasAccount: true, clientConsented: true })
  await entrarComoCliente(page)
  await page.getByRole('button', { name: 'Empezar entrenamiento' }).click()
  await page.getByRole('button', { name: 'Ver todos los ejercicios en lista' }).click()

  await page.getByRole('button', { name: 'Marcar serie 1 como hecha' }).first().click()
  await page.getByRole('button', { name: 'Listo, siguiente serie' }).click()
  await expect(deshacer(page)).toHaveCount(1)
  await page.getByLabel('Peso serie 2').first().fill('77') // cambio en el mismo ejercicio
  await expect(deshacer(page)).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Marcar serie 1 como no hecha' }).first()).toBeVisible() // lo marcado se queda

  // Sin tocar nada, se retira solo (6 s) y la serie sigue hecha
  await page.getByRole('button', { name: 'Marcar serie 2 como hecha' }).first().click()
  await page.getByRole('button', { name: 'Listo, siguiente serie' }).click()
  await expect(deshacer(page)).toHaveCount(1)
  await expect(deshacer(page)).toHaveCount(0, { timeout: 20_000 })
  await expect(page.getByRole('button', { name: 'Marcar serie 2 como no hecha' }).first()).toBeVisible()

  // Desmarcar a mano no ofrece deshacer
  await page.getByRole('button', { name: 'Marcar serie 2 como no hecha' }).first().click()
  await expect(deshacer(page)).toHaveCount(0)
})
