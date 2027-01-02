// Sorteo en vivo: premios «globales» y «de la final» que se sortean en el evento (ánfora/bombo).
// El organizador carga el número que salió y la página pública lo muestra al instante.
import { prisma } from '@/lib/db'

export const GRUPOS_VIVO = ['global', 'final'] as const
const CLAVE = 'vivo:premio' // premio que se está sorteando ahora (SorteoConfig)

export const pad4 = (n: number) => String(n).padStart(4, '0')
/** «María Fernanda Pérez Gómez» → «María Fernanda P.» (en la página pública no va el nombre completo) */
export function nombreCorto(n: string) {
  const p = n.trim().split(/\s+/).filter(Boolean)
  if (p.length <= 1) return p[0] || ''
  const nombres = p.length >= 4 ? p.slice(0, 2) : p.slice(0, 1)
  return `${nombres.join(' ')} ${p[nombres.length][0].toUpperCase()}.`
}

export async function premioEnVivo(): Promise<string | null> {
  const c = await prisma.sorteoConfig.findUnique({ where: { key: CLAVE } })
  return c?.value || null
}
export async function ponerEnVivo(premioId: string | null) {
  if (!premioId) await prisma.sorteoConfig.deleteMany({ where: { key: CLAVE } })
  else await prisma.sorteoConfig.upsert({ where: { key: CLAVE }, create: { key: CLAVE, value: premioId }, update: { value: premioId } })
}

// La pantalla pública solo muestra algo cuando el administrador la enciende (por defecto, oculta)
const CLAVE_PUB = 'vivo:publico'
export async function pantallaVisible(): Promise<boolean> {
  return (await prisma.sorteoConfig.findUnique({ where: { key: CLAVE_PUB } }))?.value === '1'
}
export async function ponerPantalla(visible: boolean) {
  await prisma.sorteoConfig.upsert({ where: { key: CLAVE_PUB }, create: { key: CLAVE_PUB, value: visible ? '1' : '0' }, update: { value: visible ? '1' : '0' } })
}

export async function premiosVivo() {
  const [ps, vivo] = await Promise.all([
    prisma.sorteoPremio.findMany({
      where: { categoria: { in: [...GRUPOS_VIVO] }, activo: true },
      orderBy: [{ orden: 'asc' }, { createdAt: 'asc' }],
      include: { numeros: { where: { estado: { in: ['ganado', 'entregado'] } }, include: { boleto: { select: { nombres: true, telefono: true, correo: true, club: true } } }, orderBy: { ganadoAt: 'asc' } } },
    }),
    premioEnVivo(),
  ])
  return { ps, vivo }
}
