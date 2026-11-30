'use client'

import { useEffect, useState } from 'react'
import { useParams } from 'next/navigation'
import { etiquetaMinuto, mmss, periodoNumero, segundos, Periodo } from '@/lib/planilla'

interface Ev { tipo: string; teamId: string; minuto: number | null; periodo: number | null; nombre?: string; numero?: number | null }
interface JugA { nombre: string; numero: number | null; goles: number; amarilla: boolean; roja: boolean; sale: number | null; entra?: number | null; porQuien?: string | null }
interface Ali { dt: string | null; titulares: JugA[]; entraron: JugA[] }
interface Est { amarillas: number; rojas: number; faltas: number; cambios: number }
interface Datos {
  servidor: number
  partido: { torneo: string; jornada: string; fecha: string | null; hora: string | null; escenario: string | null; estado: string; periodo: Periodo; local: string; visitante: string; localId: string; visitanteId: string; golesLocal: number; golesVisitante: number; penalesLocal: number | null; penalesVisitante: number | null; relojBase: number; relojDesde: number | null; dur: number }
  alineaciones: { local: Ali; visitante: Ali }
  estadisticas: { local: Est; visitante: Est }
  eventos: Ev[]
}
const ICONO: Record<string, string> = { gol: '⚽', gol_penal: '⚽', autogol: '⚽', amarilla: '🟨', doble_amarilla: '🟨🟥', roja: '🟥', entra: '🔄' }
const TXT: Record<string, string> = { gol: 'Gol', gol_penal: 'Gol de penal', autogol: 'Autogol', amarilla: 'Amarilla', doble_amarilla: 'Doble amarilla', roja: 'Roja directa' }
const PERIODO: Record<string, string> = { previo: 'Por comenzar', t1: '1.er tiempo', descanso: 'Descanso', t2: '2.º tiempo', fin: 'Fin del partido', et1: '1.er tiempo extra', et2: '2.º tiempo extra', penales: 'Penales' }
const ORO = '#D9A93A', GRIS = '#93A4B8', LINEA = '#1f3150'
type Tab = 'resumen' | 'alineaciones' | 'estadisticas'

export default function Vivo() {
  const { id } = useParams<{ id: string }>()
  const [d, setD] = useState<Datos | null>(null)
  const [error, setError] = useState('')
  const [salto, setSalto] = useState(0) // diferencia entre el reloj del servidor y el de este teléfono
  const [ahora, setAhora] = useState(() => Date.now())
  const [tab, setTab] = useState<Tab>('resumen')
  const [lado, setLado] = useState<'local' | 'visitante'>('local')

  useEffect(() => {
    let vivo = true, d0 = false
    const traer = async () => {
      if (document.visibilityState !== 'visible' && d0) return
      d0 = true
      const r = await fetch(`/api/torneo/vivo/${id}`).then((x) => x.json()).catch(() => null)
      if (!vivo || !r) return
      if (!r.ok) { setError(r.message || 'No disponible'); return }
      setSalto(r.servidor - Date.now()); setD(r)
    }
    traer()
    const t = setInterval(traer, 5000)
    const c = setInterval(() => setAhora(Date.now()), 500)
    return () => { vivo = false; clearInterval(t); clearInterval(c) }
  }, [id])

  if (error) return <Pagina><p style={{ textAlign: 'center', paddingTop: 80 }}>{error}</p></Pagina>
  if (!d) return <Pagina><p style={{ textAlign: 'center', paddingTop: 80 }}>Cargando…</p></Pagina>
  const p = d.partido
  const fin = p.estado === 'finalizado'
  const seg = segundos({ periodo: p.periodo, base: p.relojBase, desde: p.relojDesde }, ahora + salto)
  const enJuego = !fin && ['t1', 't2', 'et1', 'et2'].includes(p.periodo)
  const minuto = Math.floor(seg / 60) + 1
  const anadido = (p.periodo === 't1' && seg > p.dur * 60) || (p.periodo === 't2' && seg > 2 * p.dur * 60) || (p.periodo === 'et1' && seg > (2 * p.dur + 15) * 60) || (p.periodo === 'et2' && seg > (2 * p.dur + 30) * 60)
  const min = (e: { minuto: number | null; periodo: number | null }) => etiquetaMinuto(e.minuto, e.periodo, p.dur)
  // Goles de cada equipo (el autogol cuenta para el rival) para mostrarlos bajo el marcador
  const golesDe = (teamId: string) => d.eventos.filter((e) => (['gol', 'gol_penal'].includes(e.tipo) ? e.teamId === teamId : e.tipo === 'autogol' && e.teamId !== teamId))
  const apellido = (n?: string) => { const x = (n || '').split(' ').filter(Boolean); return x.length >= 3 ? x[x.length - 2] : x[x.length - 1] || '' }
  const eventos = d.eventos.filter((e) => e.tipo !== 'sale').slice().reverse()
  const hayAli = d.alineaciones.local.titulares.length + d.alineaciones.visitante.titulares.length > 0

  return (
    <Pagina>
      <p style={{ textAlign: 'center', color: ORO, fontSize: 13, margin: '4px 0 12px' }}>{p.torneo} · {p.jornada}{p.escenario ? ' · ' + p.escenario : ''}</p>
      <div style={{ background: '#0f1b2e', border: `1px solid ${LINEA}`, borderRadius: 18, padding: '18px 12px' }}>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr auto 1fr', gap: 8, alignItems: 'start', textAlign: 'center' }}>
          <Equipo id={p.localId} nombre={p.local} />
          <div style={{ fontSize: 46, fontWeight: 900, color: ORO, lineHeight: 1, paddingTop: 10, whiteSpace: 'nowrap' }}>{p.golesLocal} - {p.golesVisitante}</div>
          <Equipo id={p.visitanteId} nombre={p.visitante} />
        </div>
        {p.penalesLocal !== null && <p style={{ textAlign: 'center', margin: '6px 0 0', color: GRIS }}>Penales {p.penalesLocal} - {p.penalesVisitante}</p>}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, marginTop: 10, fontSize: 12.5, color: '#C9D3DD' }}>
          {[p.localId, p.visitanteId].map((t, i) => (
            <div key={t} style={{ textAlign: i ? 'left' : 'right' }}>
              {golesDe(t).map((e, k) => <div key={k}>⚽ {apellido(e.nombre)} {min(e)}{e.tipo === 'gol_penal' ? ' (p)' : e.tipo === 'autogol' ? ' (a.g.)' : ''}</div>)}
            </div>))}
        </div>
        <p style={{ textAlign: 'center', margin: '14px 0 0' }}>
          {fin ? <b style={{ color: '#2fb344' }}>FINALIZADO</b> : p.periodo === 'previo' ? <span style={{ color: GRIS }}>Comienza {p.hora || 'pronto'}</span>
            : <>{enJuego && <span style={{ color: '#fff', background: '#bf1b2c', borderRadius: 6, padding: '2px 8px', fontWeight: 800, marginRight: 8 }}>EN VIVO</span>}
              <b style={{ fontSize: 24, fontVariantNumeric: 'tabular-nums' }}>{enJuego ? `${anadido ? etiquetaMinuto(minuto, periodoNumero(p.periodo), p.dur) : mmss(seg)}` : ''}</b>
              <span style={{ color: GRIS, marginLeft: 8 }}>{PERIODO[p.periodo]}</span></>}
        </p>
      </div>

      <div style={{ display: 'flex', gap: 6, margin: '16px 0 10px', background: '#0f1b2e', borderRadius: 12, padding: 4, border: `1px solid ${LINEA}` }}>
        {([['resumen', 'Resumen'], ['alineaciones', 'Alineaciones'], ['estadisticas', 'Estadísticas']] as [Tab, string][]).map(([k, t]) => (
          <button key={k} onClick={() => setTab(k)} style={{ flex: 1, padding: '10px 4px', borderRadius: 9, border: 'none', background: tab === k ? ORO : 'transparent', color: tab === k ? '#211603' : '#F3F6F8', fontWeight: 800, fontSize: 14, cursor: 'pointer' }}>{t}</button>))}
      </div>

      {tab === 'resumen' && <>
        {!eventos.length && <p style={{ color: GRIS, textAlign: 'center' }}>Todavía no hay eventos.</p>}
        {eventos.map((e, i) => {
          const loc = e.teamId === p.localId
          const lineaJ = <div style={{ textAlign: loc ? 'right' : 'left' }}><span style={{ fontWeight: 600 }}>{e.numero != null && <b style={{ color: ORO }}>{e.numero} </b>}{e.nombre}</span><small style={{ color: GRIS, display: 'block' }}>{e.tipo === 'entra' ? '⬆ entra de cambio' : TXT[e.tipo] || e.tipo}</small></div>
          return (
            <div key={i} style={{ display: 'grid', gridTemplateColumns: '1fr 60px 1fr', alignItems: 'center', gap: 6, padding: '9px 0', borderTop: `1px solid ${LINEA}` }}>
              <div>{loc && <Linea icono={ICONO[e.tipo] || ''} lado="izq">{lineaJ}</Linea>}</div>
              <b style={{ color: ORO, textAlign: 'center', fontSize: 14 }}>{min(e)}</b>
              <div>{!loc && <Linea icono={ICONO[e.tipo] || ''} lado="der">{lineaJ}</Linea>}</div>
            </div>)
        })}
      </>}

      {tab === 'alineaciones' && <>
        {!hayAli && <p style={{ color: GRIS, textAlign: 'center' }}>{p.periodo === 'previo' ? 'Las alineaciones aparecen cuando la mesa marque a los titulares.' : 'No se registró la alineación de este partido.'}</p>}
        {hayAli && <>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6, marginBottom: 10 }}>
            {(['local', 'visitante'] as const).map((l) => (
              <button key={l} onClick={() => setLado(l)} style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, padding: '9px 6px', borderRadius: 10, border: `1px solid ${lado === l ? ORO : LINEA}`, background: lado === l ? 'rgba(217,169,58,.12)' : '#0f1b2e', color: '#F3F6F8', fontWeight: 800, cursor: 'pointer', fontSize: 14, minWidth: 0 }}>
                <Escudo id={l === 'local' ? p.localId : p.visitanteId} nombre={p[l]} tam={22} /><span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{p[l]}</span>
              </button>))}
          </div>
          {(() => {
            const a = d.alineaciones[lado]
            return (
              <div style={{ background: '#0f1b2e', border: `1px solid ${LINEA}`, borderRadius: 14, padding: '6px 14px 12px' }}>
                <h4 style={{ margin: '10px 0 4px', color: ORO, fontSize: 12, letterSpacing: 1.5 }}>TITULARES ({a.titulares.length})</h4>
                {a.titulares.map((j, i) => <FilaJ key={i} j={j} />)}
                {a.entraron.length > 0 && <h4 style={{ margin: '14px 0 4px', color: ORO, fontSize: 12, letterSpacing: 1.5 }}>CAMBIOS ({a.entraron.length})</h4>}
                {a.entraron.map((j, i) => <FilaJ key={i} j={j} cambio />)}
                {a.dt && <p style={{ margin: '14px 0 0', fontSize: 13, color: GRIS }}>DT: <b style={{ color: '#F3F6F8' }}>{a.dt}</b></p>}
              </div>)
          })()}
        </>}
      </>}

      {tab === 'estadisticas' && (
        <div style={{ background: '#0f1b2e', border: `1px solid ${LINEA}`, borderRadius: 14, padding: 14 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
            <Escudo id={p.localId} nombre={p.local} tam={26} /><Escudo id={p.visitanteId} nombre={p.visitante} tam={26} />
          </div>
          {([['Goles', p.golesLocal, p.golesVisitante], ['Tarjetas amarillas', d.estadisticas.local.amarillas, d.estadisticas.visitante.amarillas], ['Tarjetas rojas', d.estadisticas.local.rojas, d.estadisticas.visitante.rojas], ['Faltas', d.estadisticas.local.faltas, d.estadisticas.visitante.faltas], ['Cambios', d.estadisticas.local.cambios, d.estadisticas.visitante.cambios]] as [string, number, number][]).map(([t, a, b]) => (
            <div key={t} style={{ padding: '10px 0', borderTop: `1px solid ${LINEA}` }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 14, marginBottom: 6 }}><b>{a}</b><span style={{ color: GRIS }}>{t}</span><b>{b}</b></div>
              <div style={{ display: 'flex', gap: 4, height: 6 }}>
                <div style={{ flex: 1, display: 'flex', justifyContent: 'flex-end', background: '#1a2a44', borderRadius: 3 }}><div style={{ width: `${a + b ? (a / (a + b)) * 100 : 0}%`, background: a >= b && a ? ORO : '#5b6b82', borderRadius: 3 }} /></div>
                <div style={{ flex: 1, background: '#1a2a44', borderRadius: 3 }}><div style={{ width: `${a + b ? (b / (a + b)) * 100 : 0}%`, height: '100%', background: b >= a && b ? ORO : '#5b6b82', borderRadius: 3 }} /></div>
              </div>
            </div>))}
          <p style={{ color: '#5d6877', fontSize: 11.5, margin: '10px 0 0' }}>Datos de la planilla de la mesa de control.</p>
        </div>)}

      {fin && <p style={{ textAlign: 'center', marginTop: 18 }}><a href={`/torneo/partido/${id}`} style={{ color: ORO }}>Ver ficha completa del partido ›</a></p>}
      <p style={{ textAlign: 'center', color: '#5d6877', fontSize: 12, marginTop: 24 }}>Se actualiza solo · Keeper Cup Series — By NIX</p>
    </Pagina>
  )
}

function Linea({ icono, lado, children }: { icono: string; lado: 'izq' | 'der'; children: React.ReactNode }) {
  return <div style={{ display: 'flex', alignItems: 'center', gap: 8, justifyContent: lado === 'izq' ? 'flex-end' : 'flex-start', flexDirection: lado === 'izq' ? 'row-reverse' : 'row' }}><span style={{ fontSize: 18 }}>{icono}</span>{children}</div>
}

function FilaJ({ j, cambio }: { j: JugA; cambio?: boolean }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '8px 0', borderTop: '1px solid #1f3150', fontSize: 14 }}>
      <b style={{ width: 26, textAlign: 'center', color: ORO }}>{j.numero ?? '–'}</b>
      <span style={{ flex: 1 }}>{j.nombre}{cambio && j.porQuien && <small style={{ color: GRIS, display: 'block' }}>por {j.porQuien}</small>}</span>
      <span style={{ whiteSpace: 'nowrap', fontSize: 13 }}>
        {j.goles > 0 && <span>⚽{j.goles > 1 ? `×${j.goles}` : ''} </span>}{j.amarilla && '🟨'}{j.roja && '🟥'}
        {cambio && j.entra != null && <span style={{ color: '#7CE08A' }}> ⬆{j.entra}&apos;</span>}
        {j.sale != null && <span style={{ color: '#ff8a7a' }}> ⬇{j.sale ? `${j.sale}'` : ''}</span>}
      </span>
    </div>)
}

function Equipo({ id, nombre }: { id: string; nombre: string }) {
  return <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6 }}><Escudo id={id} nombre={nombre} tam={48} /><b style={{ fontSize: 15, lineHeight: 1.15 }}>{nombre}</b></div>
}

function Escudo({ id, nombre, tam }: { id: string; nombre: string; tam: number }) {
  const [mal, setMal] = useState(false)
  const ini = nombre.split(' ').filter(Boolean).slice(0, 2).map((x) => x[0]).join('').toUpperCase()
  if (mal) return <span style={{ width: tam, height: tam, borderRadius: tam, background: '#1f3150', color: '#C9D3DD', fontSize: tam * 0.38, fontWeight: 900, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>{ini}</span>
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={`/api/torneo/escudo/${id}`} alt="" width={tam} height={tam} onError={() => setMal(true)} style={{ width: tam, height: tam, objectFit: 'contain', flexShrink: 0 }} />
}

function Pagina({ children }: { children: React.ReactNode }) {
  return <div style={{ minHeight: '100vh', background: '#0a121b', color: '#fff', fontFamily: 'system-ui, sans-serif' }}><div style={{ maxWidth: 560, margin: '0 auto', padding: '16px 14px 40px' }}>
    <p style={{ textAlign: 'center', fontWeight: 900, letterSpacing: 2, margin: '4px 0' }}>KEEPER CUP <span style={{ color: '#2fb344' }}>3</span></p>{children}</div></div>
}
