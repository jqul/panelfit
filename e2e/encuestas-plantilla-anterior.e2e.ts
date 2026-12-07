import { test, expect as expectBase } from './support/test'
import { seedWorld, ids } from './support/seed'
import { entrarComoEntrenador } from './support/flows'
import { MODELOS_PROGRAMACION } from '../src/lib/modelosProgramacion'

// La app reutiliza la plantilla del entrenador que se llame como el modelo. Para pasar a una versión nueva del modelo basta con cambiar el nombre de la antigua:
// lo ya enviado sigue en ella y los clientes que se creen después reciben el modelo actual.

test.setTimeout(150_000) // la primera carga compila los trozos diferidos
const expect = expectBase.configure({ timeout: 30_000 })

const general = MODELOS_PROGRAMACION.find(m => m.id === 'programacion-general')!
const ANTIGUAS = [{ id: 'objetivo', type: 'short', label: 'Pregunta de la versión anterior', required: true }]

test('al renombrar la plantilla antigua, el siguiente cliente recibe el modelo actual y lo ya enviado no cambia', async ({ page, fake }) => {
  seedWorld(fake, { clientHasAccount: true, clientConsented: true })
  fake.seed('survey_templates', { id: 'tmpl-antigua', trainer_id: ids.trainer, name: general.name, questions: ANTIGUAS, created_at: 1, auto_nuevos_desde: null })
  fake.seed('survey_schedules', { id: 'sched-antiguo', trainer_id: ids.trainer, template_id: 'tmpl-antigua', client_id: ids.client, frequency: 'once', day_of_week: 0, active: true, last_sent_at: null })
  await entrarComoEntrenador(page)

  await page.keyboard.press('Control+K')
  await page.getByRole('combobox', { name: 'Buscar' }).fill('Ir a Encuestas')
  await page.getByRole('option', { name: 'Ir a Encuestas' }).click()
  await expect(page.getByRole('button', { name: `Usar el modelo ${general.name}`, exact: true })).toHaveCount(0)
  await page.getByRole('button', { name: 'Acciones de la encuesta' }).click()
  await page.getByText('Editar preguntas').click()
  await page.getByLabel('Nombre').fill(`${general.name} (anterior)`)
  await page.getByRole('button', { name: 'Guardar plantilla' }).click()
  // El modelo vuelve a ofrecerse
  await expect(page.getByRole('button', { name: `Usar el modelo ${general.name}`, exact: true })).toBeVisible()

  await page.getByRole('button', { name: 'Nuevo cliente', exact: true }).first().click()
  await page.getByPlaceholder('Nombre', { exact: true }).fill('Nuria')
  await page.getByRole('button', { name: 'Crear cliente' }).click()
  await expect.poll(() => fake.rows('survey_schedules').length).toBe(2)

  const nueva = fake.rows('survey_templates').find(t => t.name === general.name)!
  expect(nueva.id).not.toBe('tmpl-antigua')
  expect(nueva.questions).toEqual(general.questions)
  const antigua = fake.rows('survey_templates').find(t => t.id === 'tmpl-antigua')!
  expect(antigua).toMatchObject({ name: `${general.name} (anterior)`, questions: ANTIGUAS })
  expect(fake.rows('survey_schedules').find(s => s.id === 'sched-antiguo')).toMatchObject({ template_id: 'tmpl-antigua' })
})
