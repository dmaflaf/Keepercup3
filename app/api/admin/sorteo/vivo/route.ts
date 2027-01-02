import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/db'
import { esColor, exigirAdmin, generarCodigo } from '@/lib/sorteo'
import { premiosVivo, ponerEnVivo, pad4, pantallaVisible, ponerPantalla } from '@/lib/sorteo-vivo'

export const dynamic = 'force-dynamic'
const falla = (message: string, status = 400) => NextResponse.json({ ok: false, message }, { status })

// Sorteo en vivo (solo administrador)
export async function GET() {
  const no = await exigirAdmin(); if (no) return no
  const [{ ps, vivo }, visible] = await Promise.all([premiosVivo(), pantallaVisible()])
  return NextResponse.json({
    ok: true, enVivo: vivo, visible,
    premios: ps.map((p) => ({
      id: p.id, orden: p.orden, nombre: p.nombre, patrocinador: p.patrocinador, grupo: p.categoria, lugar: p.lugar,
      ganadores: p.numeros.map((n) => ({ id: n.id, boleto: `${n.color.toUpperCase()} ${pad4(n.numero)}`, estado: n.estado, codigoCobro: n.codigoCobro, nombres: n.boleto?.nombres || null, telefono: n.boleto?.telefono || null, registrado: !!n.boleto })),
    })),
  }, { headers: { 'Cache-Control': 'no-store' } })
}

export async function POST(req: NextRequest) {
  const no = await exigirAdmin(); if (no) return no
  const b = await req.json().catch(() => ({})) as Record<string, unknown>
  const accion = String(b.accion || '')
  if (accion === 'detener') { await ponerEnVivo(null); return NextResponse.json({ ok: true }) }
  if (accion === 'pantalla') { await ponerPantalla(b.visible === true); return NextResponse.json({ ok: true }) }
  const premio = await prisma.sorteoPremio.findUnique({ where: { id: String(b.premioId || '') }, include: { numeros: { where: { estado: { not: 'pendiente' } } } } })
  if (!premio) return falla('Premio no encontrado', 404)

  if (accion === 'empezar') {
    if (premio.numeros.length) return falla('Ese premio ya tiene ganador.')
    await ponerEnVivo(premio.id); return NextResponse.json({ ok: true })
  }
  const color = String(b.color || ''), numero = Number(b.numero)
  if ((accion === 'buscar' || accion === 'publicar') && (!esColor(color) || !Number.isInteger(numero) || numero < 1 || numero > 99999)) return falla('Escribe el color y el número del boleto.')

  if (accion === 'buscar') {
    const [bol, usado] = await Promise.all([
      prisma.sorteoBoleto.findUnique({ where: { color_numero: { color, numero } }, select: { nombres: true, telefono: true, correo: true, club: true } }),
      prisma.sorteoNumero.findUnique({ where: { color_numero: { color, numero } }, include: { premio: { select: { nombre: true } } } }),
    ])
    return NextResponse.json({ ok: true, boleto: `${color.toUpperCase()} ${pad4(numero)}`, registrado: bol, yaGano: usado && usado.estado !== 'pendiente' ? usado.premio.nombre : null, reservado: usado && usado.estado === 'pendiente' ? usado.premio.nombre : null })
  }
  if (accion === 'publicar') {
    if (premio.numeros.length) return falla('Ese premio ya tiene ganador. Usa «Deshacer» si te equivocaste.')
    const usado = await prisma.sorteoNumero.findUnique({ where: { color_numero: { color, numero } }, include: { premio: { select: { nombre: true } } } })
    if (usado) return falla(usado.estado === 'pendiente' ? `Ese boleto está cargado como número ganador de «${usado.premio.nombre}». Quítalo de ahí primero (pestaña Premios).` : `Ese boleto ya ganó «${usado.premio.nombre}».`, 409)
    const bol = await prisma.sorteoBoleto.findUnique({ where: { color_numero: { color, numero } }, select: { id: true } })
    const n = await prisma.sorteoNumero.create({ data: { premioId: premio.id, color, numero, origen: 'vivo', estado: 'ganado', boletoId: bol?.id || null, codigoCobro: generarCodigo(8), ganadoAt: new Date() } })
    await ponerEnVivo(null)
    return NextResponse.json({ ok: true, codigoCobro: n.codigoCobro })
  }
  if (accion === 'deshacer') {
    // Quita al ganador publicado (en vivo o sacado en la tómbola) mientras no se haya entregado el premio
    const r = await prisma.sorteoNumero.deleteMany({ where: { premioId: premio.id, estado: 'ganado', origen: { in: ['vivo', 'tombola'] } } })
    if (!r.count) return falla('No hay ganador para deshacer (o ya se entregó el premio).')
    return NextResponse.json({ ok: true })
  }
  if (accion === 'orden') {
    await prisma.sorteoPremio.update({ where: { id: premio.id }, data: { orden: Number(b.orden) || 0 } }); return NextResponse.json({ ok: true })
  }
  return falla('Acción desconocida')
}
