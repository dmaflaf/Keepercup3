import { NextResponse } from 'next/server'
import { prisma } from '@/lib/db'

export const dynamic = 'force-dynamic'

// Partido en vivo para el público: marcador, reloj, alineaciones y eventos. Sin datos personales.
export async function GET(_req: Request, { params }: { params: { id: string } }) {
  const p = await prisma.partido.findUnique({ where: { id: params.id } })
  if (!p) return NextResponse.json({ ok: false, message: 'Partido no encontrado' }, { status: 404 })
  const torneo = await prisma.torneo.findUnique({ where: { id: p.torneoId } })
  if (!torneo?.publico) return NextResponse.json({ ok: false, message: 'No disponible' }, { status: 404 })
  const [equipos, eventos] = await Promise.all([
    prisma.team.findMany({ where: { id: { in: [p.localId, p.visitanteId] } }, select: { id: true, name: true, directorName: true } }),
    prisma.evento.findMany({ where: { partidoId: p.id }, orderBy: [{ periodo: 'asc' }, { minuto: 'asc' }, { createdAt: 'asc' }] }),
  ])
  const ids = Array.from(new Set(eventos.map((e) => e.playerId).filter(Boolean) as string[]))
  const jug = await prisma.player.findMany({ where: { id: { in: ids } }, select: { id: true, firstName: true, lastName: true, number: true } })
  const j = new Map(jug.map((x) => [x.id, x]))
  const nombre = (id: string | null) => { const x = id ? j.get(id) : null; return x ? { nombre: `${x.firstName} ${x.lastName}`, numero: x.number } : null }
  const marcador = { l: 0, v: 0 }
  for (const e of eventos) {
    if (e.tipo === 'gol' || e.tipo === 'gol_penal') (e.teamId === p.localId ? marcador.l++ : marcador.v++)
    else if (e.tipo === 'autogol') (e.teamId === p.localId ? marcador.v++ : marcador.l++)
  }
  const tanda = (t: string, tipo: string) => eventos.filter((e) => e.teamId === t && e.tipo === tipo).length
  // Alineaciones: titulares (y si salieron), los que entraron de cambio (minuto y por quién) y lo que hizo cada uno
  const alineacion = (teamId: string) => {
    const ev = eventos.filter((e) => e.teamId === teamId)
    const de = (pid: string) => ev.filter((e) => e.playerId === pid)
    const info = (pid: string) => {
      const x = de(pid)
      return {
        ...(nombre(pid) || { nombre: '?', numero: null }),
        goles: x.filter((e) => e.tipo === 'gol' || e.tipo === 'gol_penal').length,
        amarilla: x.some((e) => e.tipo === 'amarilla'), roja: x.some((e) => e.tipo === 'roja' || e.tipo === 'doble_amarilla'),
        sale: x.find((e) => e.tipo === 'sale')?.minuto ?? (x.some((e) => e.tipo === 'sale') ? 0 : null),
      }
    }
    const tit = ev.filter((e) => e.tipo === 'titular' && e.playerId).map((e) => e.playerId as string)
    const salen = ev.filter((e) => e.tipo === 'sale')
    const entran = ev.filter((e) => e.tipo === 'entra' && e.playerId).map((e) => {
      const par = salen.find((s) => s.clienteId && e.clienteId && s.clienteId.replace(/-s$/, '') === e.clienteId.replace(/-e$/, ''))
      return { ...info(e.playerId as string), entra: e.minuto, porQuien: par?.playerId ? nombre(par.playerId)?.nombre ?? null : null }
    })
    const orden = <T extends { numero: number | null }>(l: T[]) => l.sort((a, b) => (a.numero ?? 999) - (b.numero ?? 999))
    return { dt: equipos.find((t) => t.id === teamId)?.directorName || null, titulares: orden(Array.from(new Set(tit)).map(info)), entraron: entran }
  }
  const est = (teamId: string) => {
    const ev = eventos.filter((e) => e.teamId === teamId)
    return { amarillas: ev.filter((e) => e.tipo === 'amarilla').length, rojas: ev.filter((e) => e.tipo === 'roja' || e.tipo === 'doble_amarilla').length, faltas: ev.filter((e) => e.tipo === 'falta').length, cambios: ev.filter((e) => e.tipo === 'entra').length }
  }
  return NextResponse.json({
    ok: true, servidor: Date.now(),
    partido: {
      torneo: torneo.nombre, jornada: p.jornada, fecha: p.fecha, hora: p.hora, escenario: p.escenario, estado: p.estado, periodo: p.periodo,
      local: equipos.find((t) => t.id === p.localId)?.name || '?', visitante: equipos.find((t) => t.id === p.visitanteId)?.name || '?',
      localId: p.localId, visitanteId: p.visitanteId,
      golesLocal: p.marcadorManual && p.golesLocal !== null ? p.golesLocal : marcador.l, golesVisitante: p.marcadorManual && p.golesVisitante !== null ? p.golesVisitante : marcador.v,
      penalesLocal: p.penalesLocal ?? (p.periodo === 'penales' ? tanda(p.localId, 'tanda_gol') : null), penalesVisitante: p.penalesVisitante ?? (p.periodo === 'penales' ? tanda(p.visitanteId, 'tanda_gol') : null),
      relojBase: p.relojBaseSeg, relojDesde: p.relojDesde ? p.relojDesde.getTime() : null, dur: torneo.minutosTiempo,
    },
    alineaciones: { local: alineacion(p.localId), visitante: alineacion(p.visitanteId) },
    estadisticas: { local: est(p.localId), visitante: est(p.visitanteId) },
    eventos: eventos.filter((e) => !e.tipo.startsWith('tanda') && e.tipo !== 'titular' && e.tipo !== 'falta').map((e) => ({ tipo: e.tipo, teamId: e.teamId, minuto: e.minuto, periodo: e.periodo, ...(nombre(e.playerId) || {}) })),
  }, { headers: { 'Cache-Control': 'public, s-maxage=3, stale-while-revalidate=10' } })
}
