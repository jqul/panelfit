import { test, expect as expectBase } from './support/test'
import { seedWorld, ids } from './support/seed'
import { entrarComoEntrenador } from './support/flows'

// En la ficha del ejercicio el entrenador ve la foto que verá su cliente (de free-exercise-db), según el nombre:
// con un nombre sin cruce fiable no sale ninguna.

const fila = (id: string, name: string, category: string) => ({
  id, trainer_id: ids.trainer, name, description: '', category, especialidades: [], videos: [], tags: [],
  use_count: 0, video_use_count: 0, created_at: 1, updated_at: 1, deleted_at: null, material: '', archived_at: null, alternativas: [],
})

test.setTimeout(120_000) // la primera carga compila el trozo diferido de la biblioteca
const expect = expectBase.configure({ timeout: 30_000 })

test('la ficha del ejercicio enseña su foto y la quita si el nombre no tiene una fiable', async ({ page, fake }) => {
  seedWorld(fake, { clientHasAccount: true, clientConsented: true })
  fake.seed('exercise_library', fila('ex_2', 'Peso muerto rumano', 'Pierna'))
  await page.addInitScript(id => localStorage.setItem(`pf_library_default_topup_${id}`, '8'), ids.trainer)
  // La CDN pública se sustituye por un PNG de 1x1: la prueba no depende de la red
  await page.route('https://cdn.jsdelivr.net/**', route =>
    route.fulfill({ status: 200, contentType: 'image/png', body: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGNgYGD4DwABBAEAHnOcQAAAAABJRU5ErkJggg==', 'base64') }))

  await entrarComoEntrenador(page)
  await page.keyboard.press('Control+K')
  await page.getByRole('combobox', { name: 'Buscar' }).fill('ir a ejercicios')
  await page.keyboard.press('Enter')
  await expect(page.getByRole('heading', { name: 'Ejercicios', level: 2 })).toBeVisible()

  // La miniatura de la lista es la foto (no el pictograma del grupo muscular)
  await expect(page.getByRole('button', { name: 'Editar Peso muerto rumano' }).locator('img'))
    .toHaveAttribute('src', /free-exercise-db@[0-9a-f]{40}\/exercises\/Romanian_Deadlift\/0\.jpg$/)

  await page.getByRole('button', { name: 'Editar Peso muerto rumano' }).click()
  await expect(page.getByRole('img', { name: 'Peso muerto rumano: posición inicial' })).toBeVisible()
  await expect(page.getByRole('img', { name: 'Peso muerto rumano: posición final' })).toBeVisible()

  // Con un calificativo de los que se ponen en los planes sigue siendo el mismo ejercicio...
  const nombre = page.getByRole('textbox', { name: 'Nombre *' })
  await nombre.fill('Peso muerto rumano pesado')
  await expect(page.getByRole('img', { name: 'Peso muerto rumano pesado: posición inicial' })).toBeVisible()
  // ...y con un nombre que no sabemos cruzar, mejor ninguna foto que una equivocada
  await nombre.fill('Sentadilla con mochila')
  await expect(page.getByRole('img', { name: /posición inicial/ })).toHaveCount(0)
})
