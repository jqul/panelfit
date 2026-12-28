import { describe, expect, it } from 'vitest'
import { clasificarVideo, etiquetaVideo, idYoutube, portadaYoutube, seAbreFuera, videosDeEjercicio } from './medioEjercicio'

describe('clasificarVideo', () => {
  it('reconoce YouTube en sus formas habituales', () => {
    for (const u of ['https://www.youtube.com/watch?v=dQw4w9WgXcQ', 'https://youtu.be/dQw4w9WgXcQ', 'https://www.youtube.com/embed/dQw4w9WgXcQ', 'https://m.youtube.com/shorts/dQw4w9WgXcQ', 'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?rel=0']) {
      expect(clasificarVideo(u), u).toMatchObject({ tipo: 'youtube', id: 'dQw4w9WgXcQ' })
    }
  })

  it('un fichero de vídeo, o algo del depósito público de vídeos, se reproduce dentro de la app', () => {
    expect(clasificarVideo('https://abc.supabase.co/storage/v1/object/public/trainer-videos/uid/sentadilla.mp4')).toMatchObject({ tipo: 'archivo' })
    expect(clasificarVideo('https://abc.supabase.co/storage/v1/object/public/trainer-videos/uid/1712345678')).toMatchObject({ tipo: 'archivo' })
    expect(clasificarVideo('https://ejemplo.com/clips/remo.WEBM?x=1')).toMatchObject({ tipo: 'archivo' })
  })

  it('otras webs son un enlace que se abre fuera', () => {
    expect(clasificarVideo('https://vimeo.com/123456')).toMatchObject({ tipo: 'enlace' })
    expect(clasificarVideo('https://www.instagram.com/reel/abc/')).toMatchObject({ tipo: 'enlace' })
  })

  it('un YouTube falso (otro dominio con un identificador parecido) no se trata como YouTube', () => {
    expect(clasificarVideo('https://malo.example/watch?v=dQw4w9WgXcQ')).toMatchObject({ tipo: 'enlace' })
  })

  it('descarta lo vacío, lo que no es una dirección y los esquemas peligrosos', () => {
    for (const u of ['', '   ', undefined, null, 'no es una url', 'javascript:alert(1)', 'data:text/html,<b>x</b>', 'file:///C:/video.mp4', 'ftp://x.com/a.mp4']) expect(clasificarVideo(u), String(u)).toBeNull()
  })
})

describe('videosDeEjercicio', () => {
  const yt = 'https://youtu.be/dQw4w9WgXcQ'
  it('principal primero, sin repetidos ni inválidos', () => {
    const v = videosDeEjercicio({ videoUrl: yt, videoUrls: [yt, 'javascript:alert(1)', '', 'https://x.com/a.mp4', ' https://youtu.be/dQw4w9WgXcQ '.trim()] })
    expect(v.map(x => x.tipo)).toEqual(['youtube', 'archivo'])
  })
  it('sin vídeos da una lista vacía', () => {
    expect(videosDeEjercicio({})).toEqual([])
    expect(videosDeEjercicio({ videoUrl: '' })).toEqual([])
  })
  it('si solo está en la lista, también sale', () => {
    expect(videosDeEjercicio({ videoUrls: [yt] })).toHaveLength(1)
  })
})

describe('utilidades', () => {
  it('portada de YouTube', () => {
    expect(portadaYoutube('abcdefghijk')).toBe('https://img.youtube.com/vi/abcdefghijk/default.jpg')
    expect(portadaYoutube('abcdefghijk', true)).toBe('https://img.youtube.com/vi/abcdefghijk/mqdefault.jpg')
    expect(idYoutube('https://example.com/')).toBeNull()
  })
  it('qué se abre fuera de la app', () => {
    const yt = clasificarVideo('https://youtu.be/dQw4w9WgXcQ')!
    const arch = clasificarVideo('https://x.com/a.mp4')!
    const otro = clasificarVideo('https://vimeo.com/1')!
    expect(seAbreFuera(yt, true)).toBe(true)
    expect(seAbreFuera(yt, false)).toBe(false)
    expect(seAbreFuera(arch, true)).toBe(false)
    expect(seAbreFuera(otro, false)).toBe(true)
  })
  it('etiquetas para lectores de pantalla', () => {
    expect(etiquetaVideo('Press banca', 0, 1)).toBe('Ver vídeo de Press banca')
    expect(etiquetaVideo('Press banca', 1, 3)).toBe('Ver vídeo 2 de Press banca')
  })
})
