import type { Page } from '@playwright/test'
import { test, expect as expectBase } from './support/test'
import { seedWorld, ids, TOKEN, CLIENT_LOGIN } from './support/seed'
import type { FakeSupabase } from './support/fakeSupabase'
import { MODELOS_PROGRAMACION } from '../src/lib/modelosProgramacion'

// «Tu rutina actual» y «Programas anteriores» en el cuestionario de programación real: el cliente la describe y la sube si entrena ahora; si no, se le pregunta cuándo fue la
// última vez. Las reglas de los archivos (formatos, permisos, borrado) tienen sus propias pruebas; aquí, el recorrido con la plantilla del modelo.

test.setTimeout(150_000) // la primera carga compila los trozos diferidos
const expect = expectBase.configure({ timeout: 30_000 })

const modelo = MODELOS_PROGRAMACION.find(m => m.id === 'programacion-general')!
const PDF = Buffer.from('%PDF-1.4\n1 0 obj <</Type/Catalog>> endobj\ntrailer <<>>\n%%EOF\n')
const archivo = (name: string) => ({ name, mimeType: 'application/pdf', buffer: PDF })

function sembrar(fake: FakeSupabase) {
  seedWorld(fake, { clientHasAccount: true, clientConsented: true })
  fake.seed('survey_templates', { id: 'tmpl-c', trainer_id: ids.trainer, name: modelo.name, questions: modelo.questions, created_at: 1, auto_nuevos_desde: null })
  fake.seed('survey_schedules', { id: 'sched-c', trainer_id: ids.trainer, template_id: 'tmpl-c', client_id: ids.client, frequency: 'once', day_of_week: 0, active: true, last_sent_at: null })
}
async function entrar(page: Page) {
  await page.goto(`/?c=${TOKEN}`)
  await page.getByPlaceholder('tu@email.com').fill(CLIENT_LOGIN.email)
  await page.getByPlaceholder('Mínimo 6 caracteres').fill(CLIENT_LOGIN.password)
  await page.getByRole('button', { name: 'Iniciar sesión' }).click()
  await expect(page.getByRole('heading', { name: modelo.name })).toBeVisible({ timeout: 90_000 })
}
const elegir = (page: Page, nombre: RegExp, opcion: string) => page.getByRole('radiogroup', { name: nombre }).getByRole('radio', { name: opcion, exact: true }).click()
const entrenaAhora = (page: Page, opcion: 'Sí' | 'No') => elegir(page, /siguiendo alguna rutina/i, opcion)
const rutina = (page: Page) => page.getByRole('group', { name: /Tu rutina actual/ })
const anteriores = (page: Page) => page.getByRole('group', { name: /Programas anteriores/ })
const descripcion = (page: Page) => page.getByRole('textbox', { name: /Cómo entrenas ahora/ })
const ultimaVez = (page: Page) => page.getByRole('textbox', { name: /última vez/ })

async function rellenarObligatorias(page: Page) {
  await elegir(page, /cuál es tu objetivo principal/i, 'Ganar músculo')
  await elegir(page, /cuánto tiempo llevas entrenando/i, 'De 6 meses a 2 años')
  await elegir(page, /como mínimo/i, '3')
  await elegir(page, /como máximo/i, '4')
  await elegir(page, /cuánto tiempo tienes por sesión/i, '60-75 min')
  await elegir(page, /dónde vas a entrenar/i, 'Gimnasio completo')
  await page.getByRole('group', { name: /con qué material cuentas/i }).getByRole('checkbox', { name: 'Mancuernas' }).click()
  await elegir(page, /molestia o dolor/i, 'No')
  await elegir(page, /qué quieres hacer con tu peso/i, 'Mantenerlo')
}
async function enviar(page: Page) {
  await page.getByRole('button', { name: /Enviar respuestas/ }).click()
  await expect(page.getByRole('heading', { name: '¡Enviado!' })).toBeVisible()
}

test('si entrena ahora, describe y sube su rutina, añade un programa anterior y todo se envía en su pregunta', async ({ page, fake }) => {
  sembrar(fake)
  await entrar(page)
  // Sin contestar, solo está «Programas anteriores»
  await expect(anteriores(page)).toBeVisible()
  await expect(rutina(page)).toHaveCount(0)
  await expect(descripcion(page)).toHaveCount(0)
  await expect(ultimaVez(page)).toHaveCount(0)

  await entrenaAhora(page, 'Sí')
  await expect(ultimaVez(page)).toHaveCount(0)
  await descripcion(page).fill('Torso y pierna, 4 días, desde septiembre')
  await rutina(page).getByLabel('Elegir archivos').setInputFiles(archivo('Rutina de ahora.pdf'))
  await expect(rutina(page).getByText('1 de 5')).toBeVisible()
  await anteriores(page).getByLabel('Elegir archivos').setInputFiles(archivo('Plan de verano.pdf'))
  await expect(anteriores(page).getByText('1 de 5')).toBeVisible()

  await rellenarObligatorias(page)
  await enviar(page)
  const r = fake.rows('survey_responses')[0].answers as Record<string, { nombre: string }[]>
  expect(r.rutina_actual).toBe('Torso y pierna, 4 días, desde septiembre')
  expect(r.rutina_archivos.map(a => a.nombre)).toEqual(['Rutina de ahora.pdf'])
  expect(r.programas_anteriores.map(a => a.nombre)).toEqual(['Plan de verano.pdf'])
})

test('si sube la rutina y luego contesta que «No», ni el texto ni el archivo escondidos se envían', async ({ page, fake }) => {
  sembrar(fake)
  await entrar(page)
  await entrenaAhora(page, 'Sí')
  await descripcion(page).fill('Esto ya no vale')
  await rutina(page).getByLabel('Elegir archivos').setInputFiles(archivo('Vieja.pdf'))
  await expect(rutina(page).getByText('1 de 5')).toBeVisible()

  await entrenaAhora(page, 'No')
  await expect(rutina(page)).toHaveCount(0)
  await ultimaVez(page).fill('En primavera')
  await rellenarObligatorias(page)
  await enviar(page)

  const r = fake.rows('survey_responses')[0].answers as Record<string, unknown>
  expect(r).toMatchObject({ entrena_ahora: false, ultima_vez: 'En primavera' })
  expect(r).not.toHaveProperty('rutina_actual')
  expect(r).not.toHaveProperty('rutina_archivos')
  // El archivo no llega al entrenador: queda como subida sin enviar (la limpieza automática la borra a los 30 días)
  expect(fake.rows('archivos_cliente').map(f => [f.nombre, f.estado, f.response_id ?? null])).toEqual([['Vieja.pdf', 'verificado', null]])
})

test('si la pregunta se esconde y vuelve a verse con una subida a medias, no se puede enviar hasta que termine y el archivo va', async ({ page, fake }) => {
  sembrar(fake)
  // La subida tarda, como con una foto grande y mala cobertura
  await page.route(url => url.pathname.includes('/storage/v1/object/cuestionario-archivos/'), async route => { await new Promise(r => setTimeout(r, 6000)); await route.fallback() })
  await entrar(page)
  await rellenarObligatorias(page)
  await entrenaAhora(page, 'Sí')
  await rutina(page).getByLabel('Elegir archivos').setInputFiles(archivo('Lenta.pdf'))
  await expect(rutina(page).getByRole('status')).toBeVisible()
  await entrenaAhora(page, 'No')
  await entrenaAhora(page, 'Sí')

  await expect(rutina(page).getByText('Terminando de subir lo que elegiste antes…')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Espera a que terminen las subidas…' })).toBeDisabled()
  await expect(rutina(page).getByRole('button', { name: 'Añadir archivos' })).toBeDisabled()

  await expect(rutina(page).getByText('Lenta.pdf')).toBeVisible()
  await expect(rutina(page).getByText('Terminando de subir lo que elegiste antes…')).toHaveCount(0)
  await enviar(page)
  const r = fake.rows('survey_responses')[0].answers as Record<string, { nombre: string }[]>
  expect(r.rutina_archivos.map(a => a.nombre)).toEqual(['Lenta.pdf'])
})
