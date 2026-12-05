import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/db'
import { normCedula } from '@/lib/importar'
import { cargarTorneo } from '@/lib/torneo-data'
import { cargarMultas } from '@/lib/multas-data'
import { calcularFinanzas, ETIQUETA } from '@/lib/finanzas-data'
import { goleadores } from '@/lib/torneo'
import { estadoFichaje, pedirFichaje } from '@/lib/fichaje'
import { asignacionAbierta, crearSesion, demasiadosIntentos, modoNumeros, registrarIntento, registrarNumeros, sesionPortal } from '@/lib/portal'

export const dynamic = 'force-dynamic'
const falla = (message: string, status = 400) => NextResponse.json({ ok: false, message }, { status, headers: { 'Cache-Control': 'no-store' } })

// Portal del DT: datos de SU club (solo lectura). Requiere el enlace privado + haber entrado con la cédula del DT.
export async function GET(_req: NextRequest, { params }: { params: { token: string } }) {
  const { club, ok } = await sesionPortal(params.token)
  if (!club) return falla('Enlace no válido. Pide uno nuevo a la organización.', 404)
  if (!ok) return NextResponse.json({ ok: false, entrar: true, club: club.name }, { status: 401, headers: { 'Cache-Control': 'no-store' } })

  const torneo = await prisma.torneo.findFirst({ orderBy: [{ activo: 'desc' }, { createdAt: 'desc' }] })
  const [jug, d, m, fin, solicitudes, abierta, eq] = await Promise.all([
    prisma.player.findMany({ where: { teamId: club.id }, orderBy: [{ number: 'asc' }, { lastName: 'asc' }], select: { id: true, firstName: true, lastName: true, number: true, position: true, estado: true, cedula: true, qrToken: true, images: { select: { kind: true } } } }),
    torneo ? cargarTorneo(torneo.id) : null, torneo ? cargarMultas(torneo.id) : null, torneo ? calcularFinanzas(torneo.id) : null,
    prisma.solicitudCambio.findMany({ where: { teamId: club.id }, orderBy: { createdAt: 'desc' }, take: 20 }),
    asignacionAbierta(), prisma.team.findUnique({ where: { id: club.id }, select: { numerosGrabados: true } }),
  ])
  const numeros = { modo: modoNumeros(abierta, eq?.numerosGrabados ?? null), grabados: eq?.numerosGrabados ?? null }
  const oculta = (c: string | null) => (c && c.length >= 7 ? `${c.slice(0, 4)}•••${c.slice(-3)}` : '')
  const san = (m?.sanciones || []).filter((s) => s.teamId === club.id)
  const precaucion = (acum: number) => !!m && m.torneo.amarillasSuspension > 1 && acum === m.torneo.amarillasSuspension - 1
  const jugadores = jug.map((j) => {
    const s = san.find((x) => x.playerId === j.id)
    const kinds = j.images.map((i) => i.kind)
    return {
      id: j.id, numero: j.number, nombre: `${j.firstName} ${j.lastName}`.trim(), posicion: j.position, cedula: oculta(j.cedula),
      estado: s && s.estado === 'SUSPENDIDO' ? 'suspendido' : j.estado, sancion: s && s.estado === 'SUSPENDIDO' ? `Suspendido: ${s.pendientes.map((f) => `Fecha ${f}`).join(', ')}${s.fuera ? ' (+ siguiente etapa)' : ''} · ${s.motivo}` : s && precaucion(s.acum) ? `En precaución: ${s.acum} amarillas` : null,
      faltaFoto: !kinds.includes('selfie'), faltaCedula: !j.cedula || !kinds.includes('cedula_front') || !kinds.includes('cedula_back'), carnetListo: j.estado === 'habilitado' && !!j.qrToken,
    }
  })
  const partidos = (d?.partidos || []).filter((p) => p.localId === club.id || p.visitanteId === club.id)
  const nom = (id: string) => d?.nombreEquipo.get(id) || '?'
  const proximos = partidos.filter((p) => p.estado !== 'finalizado').sort((a, b) => a.jornadaNum - b.jornadaNum || `${a.fecha || '9'}${a.hora || ''}`.localeCompare(`${b.fecha || '9'}${b.hora || ''}`)).slice(0, 6)
    .map((p) => ({ jornada: p.jornada, fecha: p.fecha, hora: p.hora, escenario: p.escenario, rival: nom(p.localId === club.id ? p.visitanteId : p.localId), local: p.localId === club.id, estado: p.estado }))
  const jugados = partidos.filter((p) => p.estado === 'finalizado').sort((a, b) => b.jornadaNum - a.jornadaNum).slice(0, 5)
    .map((p) => ({ id: p.id, jornada: p.jornada, rival: nom(p.localId === club.id ? p.visitanteId : p.localId), gf: p.localId === club.id ? p.golesLocal : p.golesVisitante, gc: p.localId === club.id ? p.golesVisitante : p.golesLocal }))
  const fila = fin?.filas.find((f) => f.teamId === club.id)
  const exon = (fin?.cargos || []).filter((c) => c.teamId === club.id && !c.anulado && c.monto === 0)
  const cuenta = fila ? {
    conceptos: Object.keys(ETIQUETA).filter((k) => fila.porConcepto[k].cargado || fila.porConcepto[k].pagado || exon.some((c) => c.concepto === k)).map((k) => ({ concepto: ETIQUETA[k], detalle: exon.find((c) => c.concepto === k && !fila.porConcepto[k].cargado)?.detalle || null, cargado: fila.porConcepto[k].cargado, pagado: fila.porConcepto[k].pagado })),
    cargado: fila.cargado, pagado: fila.pagado, saldo: fila.saldo,
    pagos: (fin?.pagos || []).filter((p) => p.teamId === club.id && !p.anulado).map((p) => ({ fecha: p.fechaPago, concepto: ETIQUETA[p.concepto] || p.concepto, comprobante: p.comprobante, monto: p.monto })),
  } : null
  // Mi equipo: tablas de sus grupos, resumen, goleadores, tarjetas por jugador y fair play
  let equipo = null
  if (d) {
    const tablas = d.fases.flatMap((f) => f.grupos.filter((g) => g.equipos.some((e) => e.id === club.id)).map((g) => ({
      fase: f.nombre, grupo: g.nombre, tipo: f.tipo,
      filas: g.tabla.map((r) => ({ pos: r.pos, equipo: r.equipo, mio: r.teamId === club.id, pj: r.pj, pg: r.pg, pe: r.pe, pp: r.pp, gf: r.gf, gc: r.gc, dg: r.dg, pts: r.pts })),
    })))
    const fin = partidos.filter((p) => p.estado === 'finalizado' && p.golesLocal != null && p.golesVisitante != null)
    const res = { pj: fin.length, pg: 0, pe: 0, pp: 0, gf: 0, gc: 0 }
    for (const p of fin) {
      const gf = (p.localId === club.id ? p.golesLocal : p.golesVisitante) as number, gc = (p.localId === club.id ? p.golesVisitante : p.golesLocal) as number
      res.gf += gf; res.gc += gc; if (gf > gc) res.pg++; else if (gf < gc) res.pp++; else res.pe++
    }
    const golClub = goleadores(d.calc).filter((g) => g.teamId === club.id).map((g) => ({ nombre: d.jugadoresInfo.get(g.playerId)?.nombre || '?', numero: d.jugadoresInfo.get(g.playerId)?.numero ?? null, goles: g.goles, penales: g.penales }))
    const TARJ: Record<string, string> = { amarilla: 'amarilla', doble_amarilla: 'doble', roja: 'roja' }
    const tj = new Map<string, { nombre: string; numero: number | null; amarillas: number; dobles: number; rojas: number; detalle: { fecha: string; tipo: string; rival: string }[] }>()
    const fp = new Map<string, number>()
    for (const p of d.partidos) for (const e of p.eventos) {
      if (!TARJ[e.tipo]) continue
      fp.set(e.teamId, (fp.get(e.teamId) || 0) + (e.tipo === 'amarilla' ? 1 : 3))
      if (e.teamId !== club.id || !e.playerId) continue
      const x = tj.get(e.playerId) || { nombre: e.jugador || '?', numero: e.numero, amarillas: 0, dobles: 0, rojas: 0, detalle: [] }
      if (e.tipo === 'amarilla') x.amarillas++; else if (e.tipo === 'doble_amarilla') x.dobles++; else x.rojas++
      x.detalle.push({ fecha: p.jornada, tipo: TARJ[e.tipo], rival: p.localId === club.id ? p.visitante : p.local })
      tj.set(e.playerId, x)
    }
    // Fair play: posición entre todos los clubes del torneo (menos puntos = mejor). Los clubes sin tarjetas empatan arriba.
    const clubesT = new Set(d.partidos.flatMap((p) => [p.localId, p.visitanteId]))
    const misPts = fp.get(club.id) || 0
    const fairplay = { puntos: misPts, pos: [...clubesT].filter((id) => (fp.get(id) || 0) < misPts).length + 1, de: clubesT.size }
    equipo = { tablas, resumen: res, goleadores: golClub, tarjetas: [...tj.values()].sort((a, b) => (b.rojas + b.dobles) - (a.rojas + a.dobles) || b.amarillas - a.amarillas), fairplay }
  }
  // Fichaje de Oro: solo se calcula si está abierto o el club ya tiene un pedido
  const pedidos = await prisma.fichajeOro.findMany({ where: { teamId: club.id, ...(torneo ? { torneoId: torneo.id } : {}) }, orderBy: { createdAt: 'asc' } })
  let fichaje = null
  const ef = await estadoFichaje(torneo?.id)
  if (ef && (ef.cfg.abierta || pedidos.length)) {
    const puede = ef.clasificados.some((c) => c.teamId === club.id)
    const pjs = await prisma.player.findMany({ where: { id: { in: pedidos.map((p) => p.playerId) } }, select: { id: true, firstName: true, lastName: true, number: true, position: true, team: { select: { name: true } } } })
    const pjm = new Map(pjs.map((j) => [j.id, j]))
    const mios = pedidos.map((p) => { const pj = pjm.get(p.playerId); return { estado: p.estado, motivo: p.motivo, jugador: pj ? `${pj.firstName} ${pj.lastName}`.trim() : '?', numero: pj?.number ?? null, posicion: pj?.position ?? null, origen: pj?.team.name || '?', partidos: p.partidos, playerId: p.playerId } })
    const usados = mios.filter((m) => m.estado !== 'rechazado').length
    fichaje = {
      abierta: ef.cfg.abierta, puede, cupos: ef.cfg.cupos, usados, hastaFecha: ef.cfg.hastaFecha, copasListas: ef.copasListas, mios,
      elegibles: ef.cfg.abierta && puede && usados < ef.cfg.cupos ? ef.elegibles.filter((x) => !ef.tomados.has(x.playerId)) : [],
    }
  }
  return NextResponse.json({
    ok: true, numeros, fichaje, equipo, club: { nombre: club.name, ciudad: club.city, dt: club.directorName, logo: !!club.logo }, torneo: torneo?.nombre || null,
    jugadores, proximos, jugados, cuenta,
    solicitudes: solicitudes.map((x) => ({ id: x.id, texto: x.texto, estado: x.estado, respuesta: x.respuesta, fecha: x.createdAt })),
  }, { headers: { 'Cache-Control': 'no-store' } })
}

export async function POST(req: NextRequest, { params }: { params: { token: string } }) {
  const b = await req.json().catch(() => ({})) as { accion?: string; cedula?: string; texto?: string; asignar?: unknown; grabar?: boolean }
  if (b.accion === 'entrar') {
    const { club } = await sesionPortal(params.token)
    if (!club) return falla('Enlace no válido. Pide uno nuevo a la organización.', 404)
    const ip = (req.headers.get('x-forwarded-for') || '').split(',')[0].trim() || 'sin-ip'
    if (await demasiadosIntentos(ip)) return falla('Demasiados intentos. Espera 15 minutos.', 429)
    const ced = normCedula(String(b.cedula || ''))
    const okCed = ced.length >= 9 && normCedula(club.directorCedula || '') === ced
    await registrarIntento(ip, !okCed)
    if (!okCed) return falla('La cédula no corresponde al DT registrado de este club.', 401)
    const s = await crearSesion(club.id, params.token)
    const r = NextResponse.json({ ok: true })
    r.cookies.set(s.nombre, s.valor, s.opciones)
    return r
  }
  const { club, ok } = await sesionPortal(params.token)
  if (!club || !ok) return falla('Entra con tu cédula primero.', 401)
  if (b.accion === 'solicitud') {
    const texto = String(b.texto || '').trim().slice(0, 1000)
    if (texto.length < 5) return falla('Escribe qué hay que cambiar (por ejemplo: «El #8 se llama Juan Pérez, no Juan Peres»).')
    const abiertas = await prisma.solicitudCambio.count({ where: { teamId: club.id, estado: 'pendiente' } })
    if (abiertas >= 10) return falla('Ya tienes 10 pedidos pendientes. Espera a que la organización los revise.', 429)
    await prisma.solicitudCambio.create({ data: { teamId: club.id, texto } })
    return NextResponse.json({ ok: true })
  }
  if (b.accion === 'numeros') {
    // Asignación de números: antes de grabar, todos; después, solo los jugadores que todavía no tienen número
    const eq = await prisma.team.findUnique({ where: { id: club.id }, select: { numerosGrabados: true } })
    const modo = modoNumeros(await asignacionAbierta(), eq?.numerosGrabados ?? null)
    if (modo === 'ninguno') return falla('La asignación de números no está abierta. Pide un cambio a la organización.', 403)
    const pedido = (b.asignar && typeof b.asignar === 'object' ? b.asignar : {}) as Record<string, unknown>
    const jug = await prisma.player.findMany({ where: { teamId: club.id }, select: { id: true, number: true, firstName: true, lastName: true } })
    const final = new Map(jug.map((j) => [j.id, j.number]))
    const cambios: { id: string; de: number | null; a: number | null; nombre: string }[] = []
    for (const [id, v] of Object.entries(pedido)) {
      const j = jug.find((x) => x.id === id)
      if (!j) return falla('Hay un jugador que no es de tu club.')
      const n = v === null || v === '' ? null : Number(v)
      if (n !== null && (!Number.isInteger(n) || n < 1 || n > 99)) return falla(`${j.firstName} ${j.lastName}: el número debe ser del 1 al 99.`)
      if (n === j.number) continue
      if (modo === 'sinNumero' && j.number !== null) return falla(`Los números ya están grabados. Para cambiar el de ${j.firstName} ${j.lastName}, pide un cambio a la organización.`, 403)
      final.set(id, n); cambios.push({ id, de: j.number, a: n, nombre: `${j.firstName} ${j.lastName}`.trim() })
    }
    // Sin números repetidos en el club
    const vistos = new Map<number, string>()
    for (const j of jug) {
      const n = final.get(j.id); if (n == null) continue
      const otro = vistos.get(n)
      if (otro) return falla(`El número ${n} está repetido: ${otro} y ${j.firstName} ${j.lastName}.`)
      vistos.set(n, `${j.firstName} ${j.lastName}`.trim())
    }
    if (modo === 'todos' && b.grabar !== true) return falla('Confirma para grabar.')
    // Primero se liberan los números que cambian (permite intercambiar el 8 y el 10 sin choque), luego se asignan
    await prisma.$transaction([
      prisma.player.updateMany({ where: { id: { in: cambios.map((c) => c.id) } }, data: { number: null } }),
      ...cambios.filter((c) => c.a !== null).map((c) => prisma.player.update({ where: { id: c.id }, data: { number: c.a } })),
      ...(modo === 'todos' ? [prisma.team.update({ where: { id: club.id }, data: { numerosGrabados: new Date() } })] : []),
    ])
    await registrarNumeros(cambios.map((c) => ({ teamId: club.id, playerId: c.id, nombre: c.nombre, de: c.de, a: c.a, por: 'DT (portal)' })))
    return NextResponse.json({ ok: true, cambios: cambios.length })
  }
  if (b.accion === 'fichaje') {
    const r = await pedirFichaje(club.id, String((b as { playerId?: string }).playerId || ''), 'dt')
    if (!r.ok) return falla(r.message, 409)
    return NextResponse.json({ ok: true })
  }
  if (b.accion === 'salir') { const r = NextResponse.json({ ok: true }); r.cookies.set('portal-dt', '', { path: '/', maxAge: 0 }); return r }
  return falla('Acción desconocida')
}
