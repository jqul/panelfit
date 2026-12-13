import { test, expect as expectBase } from './support/test'
import { seedWorld, ids } from './support/seed'
import { entrarComoCliente } from './support/flows'

// Análisis de técnica (beta): herramienta del entrenador. El análisis en sí necesita un vídeo real y el detector de
// Google, así que aquí se comprueba lo de alrededor: abrirlo, qué pide antes de empezar, y que el cliente solo ve lo
// que se comparte. La seguridad está en supabase/hardening/tests/bloque51_analisis_tecnica.sql.

test.setTimeout(180_000)
const expect = expectBase.configure({ timeout: 45_000 })

// Un vídeo de 2 segundos grabado en el propio navegador: no hace falta guardar ninguno en el repo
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

test('el entrenador abre la herramienta, que pide ejercicio y disco antes de analizar, y decide qué comparte', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 })
  await page.goto('/?demo=1')
  await page.getByRole('button', { name: /^Clientes/ }).first().click()
  await page.getByText('María García').first().click()
  await page.getByRole('button', { name: /^Progreso/ }).first().click()
  await page.getByRole('button', { name: /Vídeos/ }).first().click()

  // Lo guardado: compartir es un interruptor
  const tarjeta = page.getByRole('article', { name: 'Análisis de técnica de Press banca' })
  await expect(tarjeta).toContainText('No despegar la cadera del banco')
  const compartir = tarjeta.getByRole('switch', { name: 'Compartir con el cliente' })
  await expect(compartir).toHaveAttribute('aria-checked', 'true')
  await compartir.click()
  await expect(compartir).toHaveAttribute('aria-checked', 'false')
  await expect(tarjeta).toContainText('Solo lo ves tú')

  // Un vídeo propio
  await page.getByLabel('Vídeo para analizar').setInputFiles({ name: 'serie.webm', mimeType: 'video/webm', buffer: await videoDePrueba(page) })
  const ventana = page.getByRole('dialog', { name: 'Analizar técnica' })
  const analizar = ventana.getByRole('button', { name: 'Analizar la serie' })
  // Grabado con MediaRecorder, como los que comprime la app: sin duración. Aun así se puede mover
  await expect(ventana.getByText(/de 0:0[123],\d/)).toBeVisible()
  await expect(analizar).toBeDisabled()
  await ventana.getByRole('radio', { name: 'Press banca' }).click()
  await expect(analizar).toBeDisabled()
  await ventana.getByRole('button', { name: /toca el centro del disco/ }).click()
  await expect(ventana.getByTestId('circulo-disco')).toBeVisible()
  await expect(analizar).toBeEnabled()
  await ventana.getByRole('button', { name: 'Cerrar' }).click()
  await expect(ventana).toBeHidden()
})

test('el cliente ve en su Progreso el análisis compartido y no el privado', async ({ page, fake }) => {
  seedWorld(fake, { clientHasAccount: true, clientConsented: true })
  const fila = { client_id: ids.client, fecha: '2026-12-10', tipo: 'banca', video_feedback_id: null, created_at: new Date().toISOString() }
  fake.seed('analisis_tecnica', { ...fila, id: 'a1', ejercicio: 'Press banca pesado', visible_cliente: true, resumen: { reps: [{ n: 1, nota: 92, velocidad: 0.3, recorrido: 41, pausa: 1, aviso: 'No despegar la cadera del banco' }] } })
  fake.seed('analisis_tecnica', { ...fila, id: 'a2', ejercicio: 'Press banca ligero', visible_cliente: false, resumen: { reps: [{ n: 1, nota: 80, velocidad: 0.3, recorrido: 41 }] } })
  await entrarComoCliente(page)
  await page.getByRole('button', { name: 'Progreso', exact: true }).click()
  await page.getByRole('tab', { name: 'Más', exact: true }).click()
  const tarjeta = page.getByRole('article', { name: 'Análisis de técnica de Press banca pesado' })
  await expect(tarjeta).toContainText('No despegar la cadera del banco')
  await expect(tarjeta.getByRole('switch')).toHaveCount(0) // compartir y borrar son del entrenador
  await expect(page.getByText('Press banca ligero')).toHaveCount(0)
})
