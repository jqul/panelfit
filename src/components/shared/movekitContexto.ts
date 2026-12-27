import { createContext } from 'react'

/**
 * ¿Se enseñan los vídeos de MoveKit (uso personal, ver lib/imagenesMovekit.ts)? Apagado por defecto: solo lo enciende
 * quien monta la pantalla (la biblioteca del entrenador o la vista de un cliente nombrado) según el interruptor del perfil.
 */
export const MovekitContext = createContext(false)
