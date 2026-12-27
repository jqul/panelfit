import { test, expect as expectBase } from './support/test'
import { seedWorld, ids } from './support/seed'
import { entrarComoCliente, entrarComoEntrenador } from './support/flows'
import type { FakeSupabase } from './support/fakeSupabase'
import type { Page } from '@playwright/test'

// Los vídeos de MoveKit son una vista previa de evaluación: solo salen si el perfil del entrenador lo activa y, en la vista
// del cliente, solo para los clientes que nombra. Para cualquier otra cuenta no se pide nada a MoveKit.

const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGNgYGD4DwABBAEAHnOcQAAAAABJRU5ErkJggg==', 'base64')

const fila = (id: string, name: string, category: string) => ({
  id, trainer_id: ids.trainer, name, description: '', category, especialidades: [], videos: [], tags: [],
  use_count: 0, video_use_count: 0, created_at: 1, updated_at: 1, deleted_at: null, material: '', archived_at: null, alternativas: [],
})

test.setTimeout(120_000) // la primera carga compila los trozos diferidos
const expect = expectBase.configure({ timeout: 30_000 })

/** Escribe el interruptor en el perfil del entrenador (en la vida real se hace a mano en la base de datos). */
function activarMovekit(fake: FakeSupabase, movekit: unknown) {
  const e = fake.rows('entrenadores').find(r => r.uid === ids.trainer)!
  e.profile = { ...(e.profile as object), movekit }
}

/** Sustituye las dos redes públicas y anota qué se pidió a cada una. El vídeo de MoveKit falla a propósito: se comprueba la vuelta a las fotos. */
async function simularRedes(page: Page) {
  const movekit: string[] = []
  const fotos: string[] = []
  await page.route('https://previews.movekit.com/**', route => {
    movekit.push(route.request().url())
    return route.request().url().endsWith('.mp4') ? route.fulfill({ status: 404, body: '' }) : route.fulfill({ status: 200, contentType: 'image/png', body: PNG })
  })
  await page.route('https://cdn.jsdelivr.net/**', route => { fotos.push(route.request().url()); return route.fulfill({ status: 200, contentType: 'image/png', body: PNG }) })
  return { movekit, fotos }
}

async function irAEjercicios(page: Page) {
  await entrarComoEntrenador(page)
  await page.keyboard.press('Control+K')
  await page.getByRole('combobox', { name: 'Buscar' }).fill('ir a ejercicios')
  await page.keyboard.press('Enter')
  await expect(page.getByRole('heading', { name: 'Ejercicios', level: 2 })).toBeVisible()
}

async function prepararBiblioteca(page: Page, fake: FakeSupabase) {
  seedWorld(fake, { clientHasAccount: true, clientConsented: true })
  fake.seed('exercise_library', fila('ex_2', 'Peso muerto rumano', 'Pierna'))
  await page.addInitScript(id => localStorage.setItem(`pf_library_default_topup_${id}`, '8'), ids.trainer)
}

test('con el interruptor del entrenador, la lista enseña la miniatura de MoveKit y la ficha pide su vídeo (y si no carga, las fotos)', async ({ page, fake }) => {
  await prepararBiblioteca(page, fake)
  activarMovekit(fake, { entrenador: true })
  const redes = await simularRedes(page)
  await irAEjercicios(page)

  await expect(page.getByRole('button', { name: 'Editar Peso muerto rumano' }).locator('img'))
    .toHaveAttribute('src', 'https://previews.movekit.com/exercises/barbell-romanian-deadlift/poster-thumb.webp')

  await page.getByRole('button', { name: 'Editar Peso muerto rumano' }).click()
  await expect.poll(() => redes.movekit.some(u => u.endsWith('/barbell-romanian-deadlift/video.mp4'))).toBe(true)
  // El vídeo de la prueba falla: vuelven las fotos de siempre
  await expect(page.getByRole('img', { name: 'Peso muerto rumano: posición inicial' })).toBeVisible()
})

test('sin el interruptor no se pide nada a MoveKit: la lista y la ficha usan solo las fotos', async ({ page, fake }) => {
  await prepararBiblioteca(page, fake)
  const redes = await simularRedes(page)
  await irAEjercicios(page)

  await expect(page.getByRole('button', { name: 'Editar Peso muerto rumano' }).locator('img'))
    .toHaveAttribute('src', /free-exercise-db@[0-9a-f]{40}\/exercises\/Romanian_Deadlift\/0\.jpg$/)
  await page.getByRole('button', { name: 'Editar Peso muerto rumano' }).click()
  await expect(page.getByRole('img', { name: 'Peso muerto rumano: posición inicial' })).toBeVisible()
  expect(redes.movekit).toEqual([])
})

async function abrirFichaDePressBanca(page: Page) {
  await entrarComoCliente(page)
  await page.getByRole('button', { name: 'Empezar entrenamiento' }).click()
  await page.getByRole('button', { name: 'Ficha de Press banca' }).click()
  const ficha = page.getByRole('dialog', { name: 'Press banca' })
  await expect(ficha.getByText('3x5')).toBeVisible()
  return ficha
}

test('en la vista del cliente, el vídeo solo sale al cliente que nombra el interruptor', async ({ page, fake }) => {
  seedWorld(fake, { clientHasAccount: true, clientConsented: true })
  activarMovekit(fake, { entrenador: true, clientes: [ids.client] })
  const redes = await simularRedes(page)
  const ficha = await abrirFichaDePressBanca(page)
  await expect.poll(() => redes.movekit.some(u => u.endsWith('/barbell-bench-press/video.mp4'))).toBe(true)
  await expect(ficha.getByRole('img', { name: 'Press banca: posición inicial' })).toBeVisible() // el vídeo de la prueba falla
})

test('otro cliente del mismo entrenador no ve vídeos de MoveKit aunque el panel los tenga activados', async ({ page, fake }) => {
  seedWorld(fake, { clientHasAccount: true, clientConsented: true })
  activarMovekit(fake, { entrenador: true, clientes: ['otro-cliente'] })
  const redes = await simularRedes(page)
  const ficha = await abrirFichaDePressBanca(page)
  await expect(ficha.getByRole('img', { name: 'Press banca: posición inicial' })).toBeVisible()
  expect(redes.movekit).toEqual([])
})
