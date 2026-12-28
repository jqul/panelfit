import { test, expect as expectBase } from './support/test'
import { seedWorld, ids } from './support/seed'
import { entrarComoCliente } from './support/flows'

// Cómo ve el CLIENTE los medios que el entrenador ya tiene en sus ejercicios: miniatura con su nombre accesible, vídeo que se
// abre dentro de la app (o fuera, cuando no se puede incrustar), error con salida si un fichero no carga y enlaces peligrosos
// descartados. No hay catálogo común ni análisis por vídeo: solo mostrar mejor lo que ya existe.

test.setTimeout(120_000)
const expect = expectBase.configure({ timeout: 30_000 })

const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGNgYGD4DwABBAEAHnOcQAAAAABJRU5ErkJggg==', 'base64')
const YOUTUBE = 'https://youtu.be/dQw4w9WgXcQ'
const FICHERO = 'https://e2e.test/storage/v1/object/public/trainer-videos/uid/press.mp4'

/** Press banca: fichero propio · Remo: YouTube · Curl: un enlace peligroso (no debe salir) */
function conVideos(fake: Parameters<typeof seedWorld>[0]) {
  const ex = fake.rows('planes').find(r => r.clientId === ids.client)!.plan.P.weeks[0].days[0].exercises
  ex[0].videoUrl = FICHERO
  ex[1].videoUrl = YOUTUBE
  ex[2].videoUrl = 'javascript:alert(1)'
}

async function preparar(page: Parameters<Parameters<typeof test>[2]>[0]['page']) {
  await page.route('https://cdn.jsdelivr.net/**', r => r.fulfill({ status: 200, contentType: 'image/png', body: PNG }))
  await page.route('https://img.youtube.com/**', r => r.fulfill({ status: 200, contentType: 'image/png', body: PNG }))
  await page.route('https://www.youtube-nocookie.com/**', r => r.fulfill({ status: 200, contentType: 'text/html', body: '<html><body>reproductor de prueba</body></html>' }))
}

test('el plan y la ficha enseñan el vídeo del entrenador con nombre accesible, y el enlace peligroso no sale', async ({ page, fake }) => {
  seedWorld(fake, { clientHasAccount: true, clientConsented: true })
  conVideos(fake)
  await preparar(page)
  await entrarComoCliente(page)
  await page.getByRole('button', { name: 'Entreno', exact: true }).click()
  await page.getByRole('button', { name: /^Ver ejercicios de DÍA A/ }).click()

  // Plan: una miniatura de vídeo por ejercicio que lo tiene; el de Curl (enlace `javascript:`) no tiene
  await expect(page.getByRole('button', { name: 'Ver vídeo de Press banca' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Ver vídeo de Remo con barra' })).toBeVisible()
  await expect(page.getByRole('button', { name: /Ver vídeo de Curl/ })).toHaveCount(0)
  expect(await page.locator('a[href^="javascript:"]').count()).toBe(0)
  // La de YouTube lleva su fotograma
  await expect(page.getByRole('button', { name: 'Ver vídeo de Remo con barra' }).locator('img')).toHaveAttribute('src', /img\.youtube\.com\/vi\/dQw4w9WgXcQ\/default\.jpg$/)

  // YouTube en escritorio: se ve dentro de la app, con salida a YouTube; Escape cierra
  await page.getByRole('button', { name: 'Ver vídeo de Remo con barra' }).click()
  const reproductor = page.getByRole('dialog', { name: 'Remo con barra' })
  await expect(reproductor.locator('iframe')).toHaveAttribute('src', /youtube-nocookie\.com\/embed\/dQw4w9WgXcQ/)
  await expect(reproductor.getByRole('link', { name: 'Abrir en YouTube' })).toHaveAttribute('href', YOUTUBE)
  await page.keyboard.press('Escape')
  await expect(reproductor).toHaveCount(0)
})

test('con el vídeo de YouTube (iframe de otro origen) se entra y se sale con el teclado sin que el foco escape del diálogo', async ({ page, fake }) => {
  seedWorld(fake, { clientHasAccount: true, clientConsented: true })
  conVideos(fake)
  await preparar(page)
  // Un iframe de otro origen con dos controles dentro, como el reproductor real: sus teclas no llegan al documento de la app
  await page.route('https://www.youtube-nocookie.com/**', r => r.fulfill({ status: 200, contentType: 'text/html', body: '<html><body><button id="a">uno</button><button id="b">dos</button></body></html>' }))
  await entrarComoCliente(page)
  await page.getByRole('button', { name: 'Entreno', exact: true }).click()
  await page.getByRole('button', { name: /^Ver ejercicios de DÍA A/ }).click()
  await page.getByRole('button', { name: 'Ver vídeo de Remo con barra' }).click()
  const reproductor = page.getByRole('dialog', { name: 'Remo con barra' })
  await expect(reproductor.locator('iframe')).toBeVisible()
  const marco = () => page.frames().find(f => /youtube-nocookie\.com/.test(f.url()))!
  await expect.poll(() => page.frames().some(f => /youtube-nocookie\.com/.test(f.url()))).toBe(true)

  // Dónde está el foco: dentro del diálogo (o dentro del iframe, que es un elemento del diálogo), nunca en la página de debajo
  const dentro = () => reproductor.evaluate(el => el.contains(document.activeElement))
  const enIframe = () => marco().evaluate(() => document.activeElement?.id ?? '')
  const visto = new Set<string>()
  for (let i = 0; i < 12; i++) {
    await page.keyboard.press('Tab')
    expect(await dentro()).toBe(true)
    const id = await enIframe()
    if (id) visto.add(id)
  }
  // El recorrido hacia delante pasó por los dos controles del iframe: se puede entrar y se sale de él
  expect([...visto].sort()).toEqual(['a', 'b'])
  visto.clear()
  for (let i = 0; i < 12; i++) {
    await page.keyboard.press('Shift+Tab')
    expect(await dentro()).toBe(true)
    const id = await enIframe()
    if (id) visto.add(id)
  }
  expect([...visto].sort()).toEqual(['a', 'b'])
  await page.keyboard.press('Escape')
  await expect(reproductor).toHaveCount(0)
})

test('un fichero de vídeo se carga solo al pedirlo, sin autoarranque obligatorio, y si falla da salida', async ({ page, fake }) => {
  seedWorld(fake, { clientHasAccount: true, clientConsented: true })
  conVideos(fake)
  await preparar(page)
  const pedidos: string[] = []
  // El «vídeo» no es un vídeo de verdad: el navegador no podrá reproducirlo y debe saltar el error con su salida
  await page.route(FICHERO, async r => { pedidos.push(r.request().url()); await new Promise(ok => setTimeout(ok, 1500)); return r.fulfill({ status: 200, contentType: 'video/mp4', body: Buffer.from('no soy un mp4') }) })
  await entrarComoCliente(page)
  await page.getByRole('button', { name: 'Entreno', exact: true }).click()
  await page.getByRole('button', { name: /^Ver ejercicios de DÍA A/ }).click()

  // Mientras no se pida, no se baja nada
  await expect(page.getByRole('button', { name: 'Ver vídeo de Press banca' })).toBeVisible()
  expect(pedidos).toHaveLength(0)

  await page.getByRole('button', { name: 'Ver vídeo de Press banca' }).click()
  const reproductor = page.getByRole('dialog', { name: 'Press banca' })
  const video = reproductor.locator('video')
  await expect(video).toHaveAttribute('src', FICHERO)
  await expect(video).toHaveAttribute('controls', '')
  await expect(video).toHaveAttribute('preload', 'metadata')
  expect(await video.getAttribute('autoplay')).toBeNull()
  await expect(reproductor.getByRole('status')).toHaveText('Cargando vídeo…')
  await expect(reproductor.getByRole('alert')).toContainText('No se ha podido cargar el vídeo')
  await expect(reproductor.getByRole('button', { name: 'Reintentar' })).toBeVisible()
  await expect(reproductor.getByRole('link', { name: 'Abrir en otra pestaña' })).toHaveAttribute('href', FICHERO)

  // El foco no sale del diálogo ni tabulando hacia delante ni hacia atrás, y la página de debajo no se alcanza
  const dentro = () => reproductor.evaluate(el => el.contains(document.activeElement))
  for (let i = 0; i < 8; i++) { await page.keyboard.press('Tab'); expect(await dentro()).toBe(true) }
  for (let i = 0; i < 8; i++) { await page.keyboard.press('Shift+Tab'); expect(await dentro()).toBe(true) }
  expect(await page.evaluate(() => document.querySelectorAll('body > [inert]').length)).toBeGreaterThan(0)

  // Reintentar vuelve a pedirlo
  const antes = pedidos.length
  await reproductor.getByRole('button', { name: 'Reintentar' }).click()
  await expect.poll(() => pedidos.length).toBeGreaterThan(antes)
  await reproductor.getByRole('button', { name: 'Cerrar', exact: true }).first().click()
  await expect(reproductor).toHaveCount(0)
  // Al cerrar, la página vuelve a ser alcanzable
  expect(await page.evaluate(() => document.querySelectorAll('body [inert]').length)).toBe(0)
})

test('en la ficha el vídeo va primero y Escape cierra solo el vídeo, no la ficha', async ({ page, fake }) => {
  seedWorld(fake, { clientHasAccount: true, clientConsented: true })
  conVideos(fake)
  await preparar(page)
  await entrarComoCliente(page)
  await page.getByRole('button', { name: 'Empezar entrenamiento' }).click()
  await page.getByRole('button', { name: 'Ver todos los ejercicios en lista' }).click()
  await page.getByRole('button', { name: 'Ficha de Remo con barra' }).click()
  const ficha = page.getByRole('dialog', { name: 'Remo con barra' })
  const tarjeta = ficha.getByRole('button', { name: 'Ver vídeo de Remo con barra' })
  await expect(tarjeta).toBeVisible()
  // El vídeo del entrenador está por encima de las fotos orientativas
  const yVideo = (await tarjeta.boundingBox())!.y
  const foto = ficha.getByRole('img', { name: /posición inicial/ })
  if (await foto.count()) expect((await foto.boundingBox())!.y).toBeGreaterThan(yVideo)

  await tarjeta.click()
  const video = page.getByRole('dialog').filter({ has: page.locator('iframe') })
  await expect(video.locator('iframe')).toBeVisible()
  // Con el vídeo abierto, la ficha de debajo no es alcanzable (ni con el teclado ni con el lector de pantalla)
  expect(await page.evaluate(() => document.querySelectorAll('body > [inert]').length)).toBeGreaterThan(0)
  await page.keyboard.press('Escape')
  await expect(video.locator('iframe')).toHaveCount(0)
  await expect(ficha).toBeVisible()
  expect(await page.evaluate(() => document.querySelectorAll('body [inert]').length)).toBe(0)
  await expect(tarjeta).toBeFocused()
})

test('en el entreno en foco sale la miniatura del ejercicio y abre su vídeo', async ({ page, fake }) => {
  seedWorld(fake, { clientHasAccount: true, clientConsented: true })
  conVideos(fake)
  await preparar(page)
  await entrarComoCliente(page)
  await page.getByRole('button', { name: 'Empezar entrenamiento' }).click()
  await expect(page.getByRole('button', { name: 'Ver vídeo de Press banca' })).toBeVisible()
  await page.getByRole('button', { name: 'Ver vídeo de Press banca' }).click()
  await expect(page.getByRole('dialog', { name: 'Press banca' }).locator('video')).toBeVisible()
})

test('sin vídeo del entrenador, el entreno en foco enseña la foto orientativa y al tocarla abre la ficha', async ({ page, fake }) => {
  seedWorld(fake, { clientHasAccount: true, clientConsented: true })
  await preparar(page)
  await entrarComoCliente(page)
  await page.getByRole('button', { name: 'Empezar entrenamiento' }).click()
  const miniatura = page.getByRole('button', { name: 'Ver cómo se hace Press banca' })
  await expect(miniatura.locator('img')).toHaveAttribute('src', /free-exercise-db@[0-9a-f]{40}\/exercises\/Barbell_Bench_Press_-_Medium_Grip\/0\.jpg$/)
  // No es un vídeo: sin botón de vídeo
  await expect(page.getByRole('button', { name: /Ver vídeo de/ })).toHaveCount(0)
  await miniatura.click()
  await expect(page.getByRole('dialog', { name: 'Press banca' })).toBeVisible()
})

test.describe('en el móvil', () => {
  test.use({ userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1', viewport: { width: 390, height: 844 } })

  test('un vídeo de YouTube se abre en YouTube (como antes) y no tapa la app con un reproductor sin probar', async ({ page, fake, context }) => {
    seedWorld(fake, { clientHasAccount: true, clientConsented: true })
    conVideos(fake)
    await preparar(page)
    await context.route('https://youtu.be/**', r => r.fulfill({ status: 200, contentType: 'text/html', body: '<html><body>youtube</body></html>' }))
    await entrarComoCliente(page)
    await page.getByRole('button', { name: 'Entreno', exact: true }).click()
    await page.getByRole('button', { name: /^Ver ejercicios de DÍA A/ }).click()
    const nueva = context.waitForEvent('page')
    await page.getByRole('button', { name: 'Ver vídeo de Remo con barra' }).click()
    const destino = await nueva
    expect(destino.url()).toContain('youtu.be/dQw4w9WgXcQ')
    await expect(page.getByRole('dialog', { name: 'Remo con barra' })).toHaveCount(0)
  })
})
