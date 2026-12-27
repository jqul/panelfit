import { test, expect as expectBase } from './support/test'
import { seedWorld, ids } from './support/seed'
import { entrarComoCliente, entrarComoEntrenador } from './support/flows'
import type { Page } from '@playwright/test'

// MoveKit se retiró: sus vídeos eran una vista previa de evaluación (marca de agua, licencia solo para desarrollo).
// Ninguna pantalla debe pedirle nada, ni siquiera si en la base de datos queda la clave `profile.movekit` del interruptor
// que existió (en producción hay una fila con ella; el código ya no la lee).

test.setTimeout(120_000) // la primera carga compila los trozos diferidos
const expect = expectBase.configure({ timeout: 30_000 })

const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGNgYGD4DwABBAEAHnOcQAAAAABJRU5ErkJggg==', 'base64')

/** Anota toda petición a un dominio de MoveKit (también las de vídeo y póster) y sirve las fotos con un PNG. */
function vigilarMovekit(page: Page) {
  const pedidas: string[] = []
  page.on('request', r => { if (/movekit/i.test(new URL(r.url()).hostname)) pedidas.push(r.url()) })
  void page.route('https://cdn.jsdelivr.net/**', route => route.fulfill({ status: 200, contentType: 'image/png', body: PNG }))
  return pedidas
}

const fila = (id: string, name: string, category: string) => ({
  id, trainer_id: ids.trainer, name, description: '', category, especialidades: [], videos: [], tags: [],
  use_count: 0, video_use_count: 0, created_at: 1, updated_at: 1, deleted_at: null, material: '', archived_at: null, alternativas: [],
})

test('la biblioteca y la ficha del entrenador no piden nada a MoveKit, aunque el perfil conserve la clave antigua', async ({ page, fake }) => {
  seedWorld(fake, { clientHasAccount: true, clientConsented: true })
  fake.seed('exercise_library', fila('ex_2', 'Peso muerto rumano', 'Pierna'))
  const e = fake.rows('entrenadores').find(r => r.uid === ids.trainer)!
  e.profile = { ...(e.profile as object), movekit: { entrenador: true, clientes: [ids.client] } }
  await page.addInitScript(id => localStorage.setItem(`pf_library_default_topup_${id}`, '8'), ids.trainer)
  const pedidas = vigilarMovekit(page)

  await entrarComoEntrenador(page)
  await page.keyboard.press('Control+K')
  await page.getByRole('combobox', { name: 'Buscar' }).fill('ir a ejercicios')
  await page.keyboard.press('Enter')
  await expect(page.getByRole('heading', { name: 'Ejercicios', level: 2 })).toBeVisible()
  // La miniatura es la foto de siempre (free-exercise-db), no la de MoveKit
  await expect(page.getByRole('button', { name: 'Editar Peso muerto rumano' }).locator('img'))
    .toHaveAttribute('src', /free-exercise-db@[0-9a-f]{40}\/exercises\/Romanian_Deadlift\/0\.jpg$/)
  await page.getByRole('button', { name: 'Editar Peso muerto rumano' }).click()
  await expect(page.getByRole('img', { name: 'Peso muerto rumano: posición inicial' })).toBeVisible()
  expect(pedidas).toEqual([])
})

test('la ficha del ejercicio del cliente usa las fotos y no pide nada a MoveKit, aunque el perfil conserve la clave antigua', async ({ page, fake }) => {
  seedWorld(fake, { clientHasAccount: true, clientConsented: true })
  const e = fake.rows('entrenadores').find(r => r.uid === ids.trainer)!
  e.profile = { ...(e.profile as object), movekit: { entrenador: true, clientes: [ids.client] } }
  const pedidas = vigilarMovekit(page)

  await entrarComoCliente(page)
  await page.getByRole('button', { name: 'Empezar entrenamiento' }).click()
  await page.getByRole('button', { name: 'Ficha de Press banca' }).click()
  const ficha = page.getByRole('dialog', { name: 'Press banca' })
  await expect(ficha.getByRole('img', { name: 'Press banca: posición inicial' })).toBeVisible()
  await expect(ficha.locator('video')).toHaveCount(0)
  expect(pedidas).toEqual([])
})
