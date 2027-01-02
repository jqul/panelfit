import { test, expect as expectBase } from './support/test'
import { seedWorld, ids } from './support/seed'
import { entrarComoCliente } from './support/flows'

// Velocidad de barra APUNTADA A MANO (m/s): se valida lo escrito, se guarda con la serie hecha, se edita, no se queda en
// el registro si se desmarca la serie y sobrevive a recargar. No tiene nada que ver con el análisis de técnica por vídeo.

test.setTimeout(120_000)
const expect = expectBase.configure({ timeout: 30_000 })

/** Lo que hay guardado de la primera serie de Press banca (primer ejercicio del plan de prueba) */
const serie0 = (fake: Parameters<typeof seedWorld>[0]) => {
  const filas = fake.rows('registros').filter(r => r.clientId === ids.client)
  for (const f of filas) for (const [k, v] of Object.entries((f.logs ?? {}) as Record<string, { sets?: Record<string, { velocity?: number; weight?: string }> }>)) if (k.endsWith('_r0')) return v.sets?.['0']
  return undefined
}

test('la velocidad manual se valida, se guarda con la serie, se edita y se quita al desmarcar', async ({ page, fake }) => {
  seedWorld(fake, { clientHasAccount: true, clientConsented: true })
  await entrarComoCliente(page)
  await page.getByRole('button', { name: 'Empezar entrenamiento' }).click()
  const vel = page.getByLabel('Velocidad (m/s)')
  const hecho = page.getByRole('button', { name: 'HECHO' })

  // Errores: se enseña por qué y no se marca la serie ni se guarda nada
  for (const malo of ['45', '0', 'abc', '-0,4']) {
    await vel.fill(malo)
    await hecho.click()
    await expect(page.getByRole('alert').filter({ hasText: /número|mayor que 0|fuera de lo normal/ })).toBeVisible()
    await expect(page.getByRole('button', { name: 'HECHO' })).toBeVisible() // la serie sigue sin marcar
  }
  expect(serie0(fake)?.velocity).toBeUndefined()

  // Coma decimal, igual que punto
  await vel.fill('0,45')
  await expect(page.getByRole('alert').filter({ hasText: /número|mayor que 0|fuera de lo normal/ })).toHaveCount(0)
  await hecho.click()
  await expect.poll(() => serie0(fake)?.velocity, { timeout: 20_000 }).toBe(0.45)

  // Al marcar sale el descanso a pantalla completa y el modo foco pasa a la serie siguiente: se cierra y se vuelve a la primera
  await page.getByRole('button', { name: 'Listo, siguiente serie' }).click()
  await page.getByRole('button', { name: 'Ir a la serie 1' }).click()
  await expect(vel).toHaveValue('0,45')

  // Editar una velocidad ya guardada: con punto, y se guarda enseguida
  await vel.fill('0.52')
  await vel.blur()
  await expect.poll(() => serie0(fake)?.velocity, { timeout: 20_000 }).toBe(0.52)
  await expect(vel).toHaveValue('0,52')

  // Una serie desmarcada no deja su velocidad en el registro
  await page.getByRole('button', { name: /desmarcar/ }).click()
  await expect.poll(() => serie0(fake)?.velocity, { timeout: 20_000 }).toBeUndefined()
})

test('la velocidad guardada sobrevive a recargar y se vuelve a ver al reabrir el entreno', async ({ page, fake }) => {
  seedWorld(fake, { clientHasAccount: true, clientConsented: true })
  await entrarComoCliente(page)
  await page.getByRole('button', { name: 'Empezar entrenamiento' }).click()
  await page.getByLabel('Velocidad (m/s)').fill('0,61')
  await page.getByRole('button', { name: 'HECHO' }).click()
  await expect.poll(() => serie0(fake)?.velocity, { timeout: 20_000 }).toBe(0.61)

  await page.reload()
  await page.getByRole('button', { name: /Empezar entrenamiento|Continuar/ }).first().click()
  // Al reabrir, la serie 1 sigue hecha (cada serie guarda su marca) y el foco sigue por la siguiente: la velocidad de la 1 se ve en la lista
  await page.getByRole('button', { name: 'Ver todos los ejercicios en lista' }).click()
  await expect(page.getByRole('button', { name: 'Marcar serie 1 como no hecha' }).first()).toBeVisible()
  await expect(page.getByRole('button', { name: /0,61 m\/s|0\.61 m\/s/ }).first()).toBeVisible()
  expect(serie0(fake)?.velocity).toBe(0.61)
})

test('en la vista de lista pasa lo mismo: coma o punto, errores sin borrar lo guardado y vaciar la quita', async ({ page, fake }) => {
  seedWorld(fake, { clientHasAccount: true, clientConsented: true })
  await entrarComoCliente(page)
  await page.getByRole('button', { name: 'Empezar entrenamiento' }).click()
  await page.getByRole('button', { name: 'Ver todos los ejercicios en lista' }).click()
  await page.getByRole('button', { name: 'Marcar serie 1 como hecha' }).first().click()
  const skip = page.getByRole('button', { name: 'Listo, siguiente serie' })
  if (await skip.isVisible().catch(() => false)) await skip.click()

  await page.getByRole('button', { name: 'Ajustes de la serie 1' }).first().click({ force: true }) // la velocidad sale en la serie activa
  await page.getByRole('button', { name: '+ Velocidad' }).first().click()
  const campo = page.getByLabel('Velocidad en m/s')
  await campo.fill('0,5'); await campo.blur()
  await expect.poll(() => serie0(fake)?.velocity, { timeout: 20_000 }).toBe(0.5)

  // Un valor malo no se guarda, no borra el anterior y se explica; se puede descartar
  await page.getByRole('button', { name: /0,5 m\/s|0\.5 m\/s/ }).first().click()
  await campo.fill('45'); await campo.blur()
  await expect(page.getByRole('alert').filter({ hasText: /fuera de lo normal/ })).toBeVisible()
  await page.getByRole('button', { name: 'Descartar' }).click()
  expect(serie0(fake)?.velocity).toBe(0.5)
  await expect(page.getByRole('button', { name: /0[.,]5 m\/s/ }).first()).toBeVisible()

  // Dejarlo vacío sí la quita, a propósito
  await page.getByRole('button', { name: /0[.,]5 m\/s/ }).first().click()
  await campo.fill(''); await campo.blur()
  await expect.poll(() => serie0(fake)?.velocity, { timeout: 20_000 }).toBeUndefined()
})
