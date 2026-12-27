import { test, expect as expectBase } from './support/test'
import { seedWorld, ids } from './support/seed'
import { entrarComoCliente, entrarComoEntrenador, abrirFichaDelCliente, abrirAjustesDelPlan } from './support/flows'

// Análisis de técnica para el cliente: lo decide el entrenador en el plan (plan.tecnicaCliente, apagado por defecto).
// Con el interruptor encendido el cliente ve «Analizar mi serie» solo en los ejercicios que se saben medir y el análisis
// no se guarda ni se envía. El análisis en sí necesita un vídeo real y el detector de Google: aquí se comprueba lo de
// alrededor (como en analisis-tecnica.e2e.ts).

test.setTimeout(180_000)
const expect = expectBase.configure({ timeout: 45_000 })
const planDe = (fake: Parameters<typeof seedWorld>[0]) => fake.rows('planes').find(r => r.clientId === ids.client)!.plan.P

// «Pedir feedback» y «Analizar mi serie» salen al desplegar un ejercicio en la vista de lista del entreno
async function abrirEjercicioEnLista(page: import('@playwright/test').Page, nombre: string) {
  await page.getByRole('button', { name: 'Empezar entrenamiento' }).click()
  await page.getByRole('button', { name: 'Ver todos los ejercicios en lista' }).click()
  await page.getByRole('button', { name: `Más de ${nombre}` }).click()
}

async function videoDePrueba(page: import('@playwright/test').Page): Promise<Buffer> {
  const b64 = await page.evaluate(async () => {
    const c = document.createElement('canvas'); c.width = 180; c.height = 320
    const x = c.getContext('2d')!, rec = new MediaRecorder(c.captureStream(20), { mimeType: 'video/webm' }), trozos: Blob[] = []
    rec.ondataavailable = e => trozos.push(e.data)
    const fin = new Promise(ok => { rec.onstop = ok })
    rec.start()
    for (let i = 0; i < 40; i++) { x.fillStyle = '#456'; x.fillRect(0, 0, 180, 320); x.fillStyle = '#fff'; x.fillRect(60, i * 5, 60, 60); await new Promise(ok => setTimeout(ok, 50)) }
    rec.stop(); await fin
    const u = new Uint8Array(await new Blob(trozos).arrayBuffer()); let s = ''; for (const n of u) s += String.fromCharCode(n)
    return btoa(s)
  })
  return Buffer.from(b64, 'base64')
}

test('con el interruptor apagado el cliente no ve el análisis', async ({ page, fake }) => {
  seedWorld(fake, { clientHasAccount: true, clientConsented: true })
  await entrarComoCliente(page)
  await abrirEjercicioEnLista(page, 'Press banca')
  await expect(page.getByRole('button', { name: 'Pedir feedback' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Analizar mi serie' })).toHaveCount(0)
})

test('con el interruptor encendido el cliente analiza su serie en el móvil y no se guarda nada', async ({ page, fake }) => {
  seedWorld(fake, { clientHasAccount: true, clientConsented: true })
  planDe(fake).tecnicaCliente = true
  await entrarComoCliente(page)
  await abrirEjercicioEnLista(page, 'Press banca')
  await page.getByRole('button', { name: 'Analizar mi serie' }).click()
  await page.getByLabel('Vídeo de Press banca para analizar').setInputFiles({ name: 'serie.webm', mimeType: 'video/webm', buffer: await videoDePrueba(page) })
  const ventana = page.getByRole('dialog', { name: 'Analizar técnica' })
  await expect(ventana.getByText(/no sustituyen a tu entrenador/)).toBeVisible()
  await expect(ventana.getByText(/no se guarda ni se envía/)).toBeVisible()
  await ventana.getByRole('radio', { name: 'Press banca' }).click() // ya viene marcado por el nombre del ejercicio
  await ventana.getByRole('button', { name: /toca el centro del disco/ }).click()
  await expect(ventana.getByRole('button', { name: 'Analizar la serie' })).toBeEnabled()
  await ventana.getByRole('button', { name: 'Cerrar' }).click()
  await expect(ventana).toBeHidden()
  expect(fake.rows('analisis_tecnica') ?? []).toHaveLength(0)
})

test('el entrenador activa y desactiva el análisis de técnica de un cliente', async ({ page, fake }) => {
  await page.setViewportSize({ width: 1280, height: 900 })
  seedWorld(fake)
  await entrarComoEntrenador(page)
  await abrirFichaDelCliente(page)
  const menu = page.getByRole('button', { name: 'Abrir menú' })
  if (await menu.isVisible().catch(() => false)) await menu.click()
  await page.getByRole('button', { name: /^Plan/ }).first().click()
  await abrirAjustesDelPlan(page)

  const interruptor = page.getByRole('switch', { name: 'El cliente puede analizar su técnica' })
  await expect(interruptor).toHaveAttribute('aria-checked', 'false')
  await interruptor.click()
  await expect(interruptor).toHaveAttribute('aria-checked', 'true')
  await expect.poll(() => planDe(fake).tecnicaCliente, { timeout: 15_000 }).toBe(true)
  await interruptor.click()
  await expect.poll(() => planDe(fake).tecnicaCliente, { timeout: 15_000 }).toBeUndefined()
})
