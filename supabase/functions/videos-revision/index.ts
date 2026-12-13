// Enlaces temporales a los vídeos de técnica PENDIENTES de un cliente, para la revisión semanal automática (el depósito
// client-videos es privado). Solo la llama la propia base de datos con net.http_post y el secreto 'videos_revision' de
// internal_webhook_secrets, así que el secreto nunca sale de ella. No escribe nada.
import { createClient } from "npm:@supabase/supabase-js@2"

const supabase = createClient(
  Deno.env.get("SUPABASE_URL") ?? "",
  Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "",
)
const SEGUNDOS = 3600

function igual(a: string, b: string): boolean {
  if (a.length !== b.length) return false
  let r = 0
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i)
  return r === 0
}
const json = (cuerpo: unknown, status = 200) => new Response(JSON.stringify(cuerpo), { status, headers: { "Content-Type": "application/json" } })

Deno.serve(async (req: Request) => {
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405)
  const token = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "")
  const { data: fila } = await supabase.from("internal_webhook_secrets").select("secret").eq("name", "videos_revision").maybeSingle()
  if (!fila?.secret || !igual(token, fila.secret)) return json({ error: "Unauthorized" }, 401)

  const { client_id } = await req.json().catch(() => ({}))
  if (typeof client_id !== "string" || !/^[0-9a-f-]{36}$/i.test(client_id)) return json({ error: "client_id" }, 400)

  const { data, error } = await supabase.from("video_feedback")
    .select("id, exercise_name, client_note, created_at, video_url").eq("client_id", client_id).eq("status", "pendiente")
    .order("created_at").limit(10)
  if (error) return json({ error: "lectura" }, 500)

  const videos = []
  for (const v of data ?? []) {
    // Solo rutas de la carpeta de ese cliente: es como las guarda la app
    if (!v.video_url?.startsWith(`${client_id}/`)) continue
    const { data: f } = await supabase.storage.from("client-videos").createSignedUrl(v.video_url, SEGUNDOS)
    videos.push({ id: v.id, ejercicio: v.exercise_name, nota: v.client_note, creado: v.created_at, url: f?.signedUrl ?? null })
  }
  return json({ videos })
})
