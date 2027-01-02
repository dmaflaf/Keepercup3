import { NextResponse } from 'next/server'
import { premiosVivo, nombreCorto, pad4, pantallaVisible } from '@/lib/sorteo-vivo'

export const dynamic = 'force-dynamic'

// Público: premios del sorteo en vivo y sus ganadores (solo nombre corto y boleto; nada de teléfonos ni correos)
export async function GET() {
  try {
    if (!(await pantallaVisible())) return NextResponse.json({ ok: true, oculto: true, enVivo: null, premios: [] }, { headers: { 'Cache-Control': 'public, s-maxage=2, stale-while-revalidate=5' } })
    const { ps, vivo } = await premiosVivo()
    return NextResponse.json({
      ok: true, enVivo: vivo,
      premios: ps.map((p) => ({
        id: p.id, orden: p.orden, nombre: p.nombre, patrocinador: p.patrocinador, grupo: p.categoria,
        estado: p.numeros.length ? 'ganado' : vivo === p.id ? 'sorteando' : 'pendiente',
        ganadores: p.numeros.map((n) => ({ boleto: `${n.color.toUpperCase()} ${pad4(n.numero)}`, color: n.color, numero: pad4(n.numero), nombre: n.boleto ? nombreCorto(n.boleto.nombres) : null, club: n.boleto?.club || null, cuando: n.ganadoAt })),
      })),
    }, { headers: { 'Cache-Control': 'public, s-maxage=2, stale-while-revalidate=5' } })
  } catch {
    return NextResponse.json({ ok: false, message: 'No disponible' }, { status: 503 })
  }
}
