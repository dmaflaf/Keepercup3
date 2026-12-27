'use client'

import { useEffect, useRef, useState } from 'react'

interface Fila { teamId: string; equipo: string; pj: number; pg: number; pe: number; pp: number; gf: number; gc: number; dg: number; pts: number; pos: number }
interface Grupo { id: string; nombre: string; tabla: Fila[] }
interface Fase { id: string; nombre: string; tipo: string; grupos: Grupo[] }
interface Partido { id: string; localId: string; visitanteId: string; jornadaJuego?: number | null; faseId: string; grupoId: string | null; jornada: string; jornadaNum: number; fecha: string | null; hora: string | null; escenario: string | null; estado: string; local: string; visitante: string; golesLocal: number | null; golesVisitante: number | null; penalesLocal: number | null; penalesVisitante: number | null; periodo?: string; eventos?: { playerId: string | null; teamId: string; tipo: string; jugador: string | null }[] }
interface Gol { playerId: string; jugador: string; numero: number | null; equipo: string; goles: number; detalle?: { nombre: string; goles: number }[] }
interface San { playerId: string; jugador: string; numero: number | null; equipo: string; totalAmarillas: number; rojas: number; suspendidoProximo: number; precaucion: boolean; vuelta?: { noJuega: string[]; vuelve: { jornada: string; fecha: string | null; rival: string } | null; siguienteEtapa: boolean; cumplio: boolean } | null }
interface SecGol { id: string; nombre: string; goleadores: Gol[] }
interface Datos { ok: boolean; llaves?: LlaveCopa[]; fichajes?: { copa: string; teamId: string; club: string; origen: string; jugador: string; posicion: string | null }[]; clasificadosFichaje?: { copa: string; teamId: string; club: string; pendientes: number }[]; cuposFichaje?: number; goleadoresPor?: SecGol[]; torneos: { id: string; nombre: string }[]; torneo: { id: string; nombre: string; amarillasSuspension: number } | null; fases: Fase[]; partidos: Partido[]; goleadores: Gol[]; sanciones: San[]; estadisticas?: { porteros: { jugador: string; numero: number | null; equipo: string; partidos: number; golesRecibidos: number; vallas: number; promedio: number }[]; minPorteros?: number; minClub?: number; masPartidos: { jugador: string; numero: number | null; equipo: string; partidos: number }[]; ataque: { equipo: string; teamId: string; valor: number; pj: number; promedio?: number }[]; defensa: { equipo: string; teamId: string; valor: number; pj: number; promedio?: number }[] }; fairplay?: { teamId: string; equipo: string; amarillas: number; dobles: number; rojas: number; puntos: number }[] }

const TABS = ['Resultados', 'Fixture', 'Tablas', 'Finales', 'Goleadores', 'Fair play', 'Estadísticas', 'Sanciones'] as const

export default function TorneoPublico() {
  const [d, setD] = useState<Datos | null>(null)
  const [tab, setTab] = useState<(typeof TABS)[number]>('Resultados')
  const [error, setError] = useState('')
  const [faseTabla, setFaseTabla] = useState('') // fase elegida en Tablas (por defecto, la actual)
  const [copaTabla, setCopaTabla] = useState('Copa Oro') // en una fase con copas: Copa Oro o Copa Plata
  const [secGol, setSecGol] = useState('todo') // sección de goleadores
  const [secSan, setSecSan] = useState('todo') // sección de sanciones: todo, una fase de grupos o la Fase Final
  // Fase y fecha elegidas en Resultados y en Fixture (vacío = la que corresponde ahora)
  const [selR, setSelR] = useState<{ fase: string; fecha: number | null }>({ fase: '', fecha: null })
  const [selF, setSelF] = useState<{ fase: string; fecha: number | null }>({ fase: '', fecha: null })
  const cargar = (id?: string) =>
    fetch('/api/torneo/publico' + (id ? `?torneoId=${id}` : '')).then((r) => r.json()).then((r) => (r.ok ? setD(r) : setError('No disponible'))).catch(() => setError('No disponible'))
  useEffect(() => {
    const q = new URLSearchParams(window.location.search).get('tab')?.toLowerCase()
    const n = (v: string) => v.toLowerCase().normalize('NFD').replace(/[^a-z]/g, '')
    const t = TABS.find((x) => n(x) === n(q || ''))
    if (t) setTab(t)
  }, [])
  useEffect(() => { cargar(); const t = setInterval(() => { if (document.visibilityState === 'visible') cargar(d?.torneo?.id) }, 20000); return () => clearInterval(t) }, [d?.torneo?.id]) // eslint-disable-line react-hooks/exhaustive-deps

  const botonCompartir = d ? <div><button onClick={() => compartir(d, tab, tab === 'Tablas' ? faseVisible(d, faseTabla)?.id : undefined, tab === 'Tablas' ? copaTabla : secGol)} style={{ margin: '0 0 14px', padding: '9px 14px', borderRadius: 8, border: '1px solid #2a3b55', background: '#0F223D', color: '#F3F6F8', fontWeight: 700, cursor: 'pointer' }}>📤 Descargar como imagen para compartir</button></div> : null
  const enVivo = (d?.partidos || []).filter((p) => p.estado !== 'finalizado' && p.estado !== 'suspendido' && p.periodo && ['t1', 'descanso', 't2', 'fin', 'et1', 'et2', 'penales'].includes(p.periodo))
  // Últimos resultados: los jugados hoy; si hoy no hay, todos los de la última fecha jugada
  const finalizados = (d?.partidos || []).filter((p) => p.estado === 'finalizado')
  const hoyEc = new Date(Date.now() - 5 * 3600 * 1000).toISOString().slice(0, 10)
  const deHoy = finalizados.filter((p) => p.fecha === hoyEc)
  const ultimaFecha = Math.max(0, ...finalizados.map((p) => p.jornadaNum))
  const ultimos = (deHoy.length ? deHoy : finalizados.filter((p) => p.jornadaNum === ultimaFecha)).sort((a, b) => `${b.fecha || ''} ${b.hora || ''}`.localeCompare(`${a.fecha || ''} ${a.hora || ''}`))
  const tituloUltimos = deHoy.length ? 'Resultados de hoy' : `Últimos resultados · ${etiquetaJornada(finalizados.filter((p) => p.jornadaNum === ultimaFecha))}`
  // Finales: Gran Final y 3.er puesto de cada copa, arriba de todo (horario antes de jugarse, resultado después)
  const copaFase = new Map((d?.fases || []).map((f) => [f.id, copaDe(f.nombre)]))
  const finales = (d?.partidos || []).filter((p) => /^(final|tercer puesto)$/i.test(p.jornada || '') && copaFase.get(p.faseId))
    .sort((a, b) => (copaFase.get(a.faseId) === 'Copa Oro' ? 0 : 1) - (copaFase.get(b.faseId) === 'Copa Oro' ? 0 : 1) || (/^final$/i.test(a.jornada) ? 0 : 1) - (/^final$/i.test(b.jornada) ? 0 : 1))
  const podios = (['Copa Oro', 'Copa Plata'] as const).map((copa) => podioDe(copa, finales.filter((p) => copaFase.get(p.faseId) === copa))).filter((x): x is Podio => !!x)
  const fecha = (f: string | null) => (f ? new Date(f + 'T12:00:00').toLocaleDateString('es-EC', { weekday: 'short', day: 'numeric', month: 'short' }) : 'Por definir')

  return (
    <div style={{ minHeight: '100vh', background: 'radial-gradient(900px 500px at 50% -10%,#12305a 0%,#051225 62%)', color: '#F3F6F8', fontFamily: "'Work Sans',system-ui,sans-serif" }}>
      <div style={{ maxWidth: 900, margin: '0 auto', padding: '20px 16px 60px' }}>
        <a href="/" style={{ color: '#93A4B8', fontSize: 14 }}>← Keeper Cup</a>
        <h1 style={{ fontSize: 34, fontWeight: 900, margin: '10px 0 4px' }}>{d?.torneo?.nombre || 'Torneo'}</h1>
        {d && d.torneos.length > 1 && (
          <select value={d.torneo?.id} onChange={(e) => cargar(e.target.value)} style={{ background: '#0B1B33', color: '#fff', border: '1px solid #345', padding: 8, borderRadius: 6, marginBottom: 8 }}>
            {d.torneos.map((t) => <option key={t.id} value={t.id}>{t.nombre}</option>)}
          </select>
        )}
        {error && <p>{error}</p>}
        {d && !d.torneo && <p style={{ color: '#93A4B8' }}>El torneo se publicará muy pronto.</p>}
        {d?.torneo && (
          <>
            {enVivo.map((p) => (
              <a key={p.id} href={`/torneo/vivo/${p.id}`} style={{ display: 'flex', alignItems: 'center', gap: 10, background: '#bf1b2c', color: '#fff', borderRadius: 12, padding: '14px 16px', margin: '14px 0 0', textDecoration: 'none', fontWeight: 800, flexWrap: 'wrap' }}>
                <span style={{ background: '#fff', color: '#bf1b2c', borderRadius: 6, padding: '2px 8px', fontSize: 12 }}>🔴 EN VIVO</span>
                <span style={{ flex: 1, minWidth: 180, display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}><Escudo id={p.localId} nombre={p.local} tam={22} />{p.local} <b style={{ fontSize: 22 }}>{p.golesLocal ?? 0} - {p.golesVisitante ?? 0}</b> {p.visitante}<Escudo id={p.visitanteId} nombre={p.visitante} tam={22} /></span>
                <span style={{ fontSize: 13, opacity: 0.9 }}>Ver partido y eventos ›</span>
              </a>
            ))}
            {podios.length > 0 && <Campeones podios={podios} />}
            {finales.length > 0 && (
              <div style={{ ...card, marginTop: 14, padding: 12, border: '2px solid #D9A93A', background: 'linear-gradient(180deg,#132a4a,#0F223D)' }}>
                <h3 style={{ ...h3, fontSize: 17 }}>🏆 {finales.every((p) => p.estado === 'finalizado') ? 'Así terminaron las Finales' : '¡Llegamos a las Finales!'} <span style={{ color: '#93A4B8', fontWeight: 400, fontSize: 12 }}>· {finales.filter((p) => p.estado === 'finalizado').length} de {finales.length} jugados</span></h3>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill,minmax(260px,1fr))', gap: 8 }}>
                  {finales.map((p) => {
                    const fin = p.estado === 'finalizado', vivo = !fin && p.estado !== 'suspendido' && !!p.periodo && !['previo', 'fin'].includes(p.periodo)
                    const gran = /^final$/i.test(p.jornada)
                    return (
                      <a key={p.id} href={vivo ? `/torneo/vivo/${p.id}` : `/torneo/partido/${p.id}`} style={{ display: 'block', background: '#0B1B33', border: '1px solid ' + (gran ? 'rgba(217,169,58,.6)' : '#1f3150'), borderRadius: 10, padding: '9px 10px', color: '#F3F6F8', textDecoration: 'none' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, fontSize: 12, fontWeight: 800, color: '#D9A93A', marginBottom: 6 }}><span>{gran ? '🏆 Gran Final' : '🥉 3.er y 4.º puesto'} · {copaFase.get(p.faseId)}</span>{vivo && <span style={{ color: '#ff5a6a' }}>● EN VIVO</span>}</div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 13.5 }}>
                          <span style={{ flex: 1, textAlign: 'right', fontWeight: 600, display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: 6 }}>{p.local}<Escudo id={p.localId} nombre={p.local} tam={26} /></span>
                          <b style={{ minWidth: 58, textAlign: 'center', color: '#D9A93A', fontSize: fin || vivo ? 18 : 16 }}>{fin || vivo ? `${p.golesLocal ?? 0}-${p.golesVisitante ?? 0}` : p.hora || 'vs'}</b>
                          <span style={{ flex: 1, fontWeight: 600, display: 'flex', alignItems: 'center', gap: 6 }}><Escudo id={p.visitanteId} nombre={p.visitante} tam={26} />{p.visitante}</span>
                        </div>
                        <div style={{ textAlign: 'center', color: '#93A4B8', fontSize: 12, marginTop: 5 }}>{fin ? (p.penalesLocal != null ? `Penales ${p.penalesLocal}-${p.penalesVisitante} · ` : '') + 'Terminado' : `${fecha(p.fecha)}${p.escenario ? ' · ' + p.escenario : ''}`}</div>
                      </a>)
                  })}
                </div>
              </div>
            )}
            {ultimos.length > 0 && (
              <div style={{ ...card, marginTop: 14, padding: 12 }}>
                <h3 style={{ ...h3, fontSize: 15 }}>{tituloUltimos} <span style={{ color: '#93A4B8', fontWeight: 400, fontSize: 12 }}>· {ultimos.length} partido(s)</span></h3>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill,minmax(250px,1fr))', gap: 8 }}>
                  {ultimos.map((p) => (
                    <a key={p.id} href={`/torneo/partido/${p.id}`} style={{ display: 'flex', alignItems: 'center', gap: 6, background: '#0B1B33', borderRadius: 8, padding: '8px 10px', color: '#F3F6F8', textDecoration: 'none', fontSize: 13 }}>
                      <span style={{ flex: 1, textAlign: 'right', display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: 6 }}>{p.local}<Escudo id={p.localId} nombre={p.local} tam={18} /></span><b style={{ color: '#D9A93A', minWidth: 44, textAlign: 'center' }}>{p.golesLocal}-{p.golesVisitante}{p.penalesLocal != null && <small style={{ display: 'block', fontSize: 10.5, color: '#93A4B8', fontWeight: 600 }}>pen. {p.penalesLocal}-{p.penalesVisitante}</small>}</b><span style={{ flex: 1, display: 'flex', alignItems: 'center', gap: 6 }}><Escudo id={p.visitanteId} nombre={p.visitante} tam={18} />{p.visitante}</span><span style={{ color: '#93A4B8' }}>›</span>
                    </a>
                  ))}
                </div>
              </div>
            )}
            <div style={{ display: 'flex', gap: 8, margin: '14px 0 6px', flexWrap: 'wrap' }}>
              {TABS.filter((t) => t !== 'Finales' || (d.llaves || []).length > 0).map((t) => (
                t === 'Finales'
                  // La fase más importante: botón destacado en verde Keeper Cup con borde dorado
                  ? <button key={t} onClick={() => setTab(t)} style={{ padding: '10px 18px', borderRadius: 8, border: '2px solid #D9A93A', background: tab === t ? 'linear-gradient(135deg,#2fd14f,#12892a)' : 'linear-gradient(135deg,#1aa33a,#0b5e1f)', color: '#fff', fontWeight: 900, cursor: 'pointer', boxShadow: tab === t ? '0 0 0 3px rgba(217,169,58,.45), 0 0 18px rgba(47,209,79,.55)' : '0 0 12px rgba(26,163,58,.35)', letterSpacing: 0.3 }}>🏆 {t}</button>
                  : <button key={t} onClick={() => setTab(t)} style={{ padding: '10px 16px', borderRadius: 8, border: '1px solid ' + (tab === t ? '#D9A93A' : '#2a3b55'), background: tab === t ? '#D9A93A' : '#0F223D', color: tab === t ? '#211603' : '#F3F6F8', fontWeight: 700, cursor: 'pointer' }}>{t}</button>
              ))}
            </div>

            {tab === 'Tablas' && (() => {
              // Un botón por fase; por defecto la más reciente con partidos (la que se está jugando)
              const conTabla = d.fases.filter((f) => f.grupos.some((g) => g.tabla.length))
              if (conTabla.length < 2) return null
              const actual = [...conTabla].reverse().find((f) => d.partidos.some((p) => p.faseId === f.id)) || conTabla[conTabla.length - 1]
              const sel = conTabla.find((f) => f.id === faseTabla) || actual
              return (
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 12 }}>
                  {conTabla.map((f) => (
                    <button key={f.id} onClick={() => setFaseTabla(f.id)} style={boton(sel.id === f.id)}>{f.nombre}</button>
                  ))}
                </div>
              )
            })()}


            {tab === 'Resultados' && (() => {
              const jugados = d.partidos.filter((p) => p.estado === 'finalizado')
              if (!jugados.length) return <div style={card}><p style={{ color: '#93A4B8', margin: 0 }}>Todavía no hay partidos jugados.</p></div>
              // Por defecto: la última fecha jugada
              const ultimo = [...jugados].sort((x, y) => x.jornadaNum - y.jornadaNum).pop()!
              const { fase, fecha: n, nav } = elegir(d, jugados, selR, setSelR, ultimo.faseId, (ps) => Math.max(...ps.map((p) => p.jornadaNum)))
              const ps = jugados.filter((p) => p.faseId === fase && p.jornadaNum === n).sort((x, y) => `${x.fecha || ''}${x.hora || ''}`.localeCompare(`${y.fecha || ''}${y.hora || ''}`))
              return (<>
                {nav}
                <div style={card}>
                  <h3 style={h3}>{etiquetaJornada(ps)} <span style={{ color: '#93A4B8', fontWeight: 400, fontSize: 13 }}>· {ps.length} partidos jugados</span></h3>
                  {ps.map((p) => (<div key={p.id}>{mixtoFinal(ps) && <RotuloRonda p={p} />}
                    <a href={`/torneo/partido/${p.id}`} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '11px 0', borderTop: '1px solid #1f3150', fontSize: 14, color: '#F3F6F8', textDecoration: 'none' }}>
                      <span style={{ flex: 1, textAlign: 'right', fontWeight: 600, display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: 6 }}>{p.local}<Escudo id={p.localId} nombre={p.local} tam={24} /></span>
                      <b style={{ minWidth: 64, textAlign: 'center', color: '#D9A93A', fontSize: 18 }}>{p.golesLocal} - {p.golesVisitante}</b>
                      <span style={{ flex: 1, fontWeight: 600, display: 'flex', alignItems: 'center', gap: 6 }}><Escudo id={p.visitanteId} nombre={p.visitante} tam={24} />{p.visitante}</span>
                      <span style={{ width: 96, color: '#93A4B8', fontSize: 12, textAlign: 'right' }}>{fecha(p.fecha)} ›</span>
                    </a></div>
                  ))}
                </div>
              </>)
            })()}

            {tab === 'Tablas' && (() => {
              const f = faseVisible(d, faseTabla) || d.fases.find((x) => x.grupos.some((g) => g.tabla.length))
              if (!f || !tieneCopas(f)) return null
              return <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 12 }}>{['Copa Oro', 'Copa Plata'].filter((c) => f.grupos.some((g) => copaDe(g.nombre) === c)).map((c) => <button key={c} onClick={() => setCopaTabla(c)} style={boton(copaTabla === c, true)}>{c === 'Copa Oro' ? '🥇 ' : '🥈 '}{c}</button>)}</div>
            })()}
            {tab === 'Tablas' && botonCompartir}
            {tab === 'Tablas' && d.fases.filter((f) => !faseVisible(d, faseTabla) || f.id === faseVisible(d, faseTabla)!.id).map((f) => f.grupos.filter((g) => g.tabla.length && (!tieneCopas(f) || copaDe(g.nombre) === copaTabla)).map((g) => (
              <div key={g.id} style={card}>
                <h3 style={h3}>{f.nombre} · {g.nombre}</h3>
                <div style={{ overflowX: 'auto' }}>
                  <table style={{ width: '100%', fontSize: 14, borderCollapse: 'collapse' }}>
                    <thead><tr style={{ color: '#93A4B8', textAlign: 'center' }}><th style={{ textAlign: 'left' }}>#</th><th style={{ textAlign: 'left' }}>Equipo</th>{['PJ', 'PG', 'PE', 'PP', 'GF', 'GC', 'DG', 'PTS'].map((h) => <th key={h} style={{ padding: '6px 4px' }}>{h}</th>)}</tr></thead>
                    <tbody>{g.tabla.map((r) => (
                      <tr key={r.teamId} style={{ borderTop: '1px solid #1f3150', textAlign: 'center' }}>
                        <td style={{ textAlign: 'left', padding: '8px 4px' }}>{r.pos}</td><td style={{ textAlign: 'left', fontWeight: 600 }}><a href={`/torneo/club/${r.teamId}`} style={{ color: 'inherit', textDecoration: 'none' }}>{r.equipo}</a></td>
                        <td>{r.pj}</td><td>{r.pg}</td><td>{r.pe}</td><td>{r.pp}</td><td>{r.gf}</td><td>{r.gc}</td><td>{r.dg}</td><td style={{ fontWeight: 900, color: '#D9A93A' }}>{r.pts}</td>
                      </tr>))}</tbody>
                  </table>
                </div>
              </div>
            )))}

            {tab === 'Fixture' && (() => {
              if (!d.partidos.length) return <div style={card}><p style={{ color: '#93A4B8', margin: 0 }}>Todavía no hay partidos programados.</p></div>
              // Por defecto: la próxima fecha por jugar (o la última, si ya se jugó todo)
              const pend = d.partidos.filter((p) => p.estado !== 'finalizado').sort((x, y) => x.jornadaNum - y.jornadaNum)[0]
              const ref = pend || [...d.partidos].sort((x, y) => x.jornadaNum - y.jornadaNum).pop()!
              const { fase, fecha: n, nav } = elegir(d, d.partidos, selF, setSelF, ref.faseId, (ps) => {
                const pe = ps.filter((p) => p.estado !== 'finalizado').map((p) => p.jornadaNum)
                return pe.length ? Math.min(...pe) : Math.max(...ps.map((p) => p.jornadaNum))
              })
              const ps = d.partidos.filter((p) => p.faseId === fase && p.jornadaNum === n).sort((x, y) => `${x.fecha || '9'}${x.hora || ''}`.localeCompare(`${y.fecha || '9'}${y.hora || ''}`))
              return (<>
                {nav}
                <div style={card}>
                  <h3 style={h3}>{etiquetaJornada(ps)} <span style={{ color: '#93A4B8', fontWeight: 400, fontSize: 13 }}>· {ps.filter((p) => p.estado === 'finalizado').length} de {ps.length} jugados</span></h3>
                  {ps.map((p) => (<div key={p.id}>{mixtoFinal(ps) && <RotuloRonda p={p} />}
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '10px 0', borderTop: '1px solid #1f3150', fontSize: 14 }}>
                          <a href={`/torneo/club/${p.localId}`} style={{ flex: 1, textAlign: 'right', fontWeight: 600, color: 'inherit', textDecoration: 'none', display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: 6 }}>{p.local}<Escudo id={p.localId} nombre={p.local} tam={24} /></a>
                          <span style={{ minWidth: 70, textAlign: 'center', fontWeight: 900, color: p.estado === 'finalizado' ? '#D9A93A' : '#93A4B8', fontSize: p.estado === 'finalizado' ? 18 : 13 }}>
                            {p.estado === 'suspendido'
                              ? <a href={`/torneo/partido/${p.id}`} style={{ color: '#fff', background: '#7f1d1d', borderRadius: 6, padding: '4px 8px', textDecoration: 'none', fontSize: 12 }}>⛔ SUSP. {p.golesLocal ?? 0}-{p.golesVisitante ?? 0}</a>
                              : p.estado !== 'finalizado' && p.periodo && p.periodo !== 'previo' && p.periodo !== 'fin'
                              ? <a href={`/torneo/vivo/${p.id}`} style={{ color: '#fff', background: '#bf1b2c', borderRadius: 6, padding: '4px 8px', textDecoration: 'none', fontSize: 13 }}>🔴 EN VIVO {p.golesLocal ?? 0}-{p.golesVisitante ?? 0}</a>
                              : p.estado === 'finalizado' ? `${p.golesLocal} - ${p.golesVisitante}` : p.hora || 'vs'}
                          </span>
                          <a href={`/torneo/club/${p.visitanteId}`} style={{ flex: 1, fontWeight: 600, color: 'inherit', textDecoration: 'none', display: 'flex', alignItems: 'center', gap: 6 }}><Escudo id={p.visitanteId} nombre={p.visitante} tam={24} />{p.visitante}</a>
                          <span style={{ width: 120, color: '#93A4B8', fontSize: 12, textAlign: 'right' }}>{fecha(p.fecha)}{p.escenario ? ' · ' + p.escenario : ''}{p.estado === 'suspendido' ? ' · suspendido' : ''}{p.jornadaJuego && p.jornadaJuego !== p.jornadaNum && p.estado !== 'finalizado' ? <b style={{ color: '#fb923c' }}> · {p.jornadaJuego > p.jornadaNum ? 'diferido' : 'adelantado'} a la Fecha {p.jornadaJuego}</b> : ''}{p.estado === 'finalizado' && <> · <a href={`/torneo/partido/${p.id}`} style={{ color: '#D9A93A' }}>Detalle</a></>}</span>
                        </div></div>
                  ))}
                </div>
              </>)
            })()}

            {tab === 'Goleadores' && (() => {
              const secs = d.goleadoresPor?.length ? d.goleadoresPor : [{ id: 'todo', nombre: 'Goleadores Global', goleadores: d.goleadores }]
              const sec = secs.find((x) => x.id === secGol) || secs[0]
              return (<>
                {secs.length > 1 && <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 12 }}>{secs.map((x) => <button key={x.id} onClick={() => setSecGol(x.id)} style={boton(x.id === sec.id)}>{x.nombre}</button>)}</div>}
                {botonCompartir}
                <div style={card}>
                  <h3 style={h3}>{sec.id === 'todo' ? 'Goleadores Global' : `Goleadores · ${sec.nombre}`}</h3>
                  {sec.id.startsWith('Copa') && <p style={{ color: '#93A4B8', fontSize: 13, margin: '0 0 6px' }}>Jugadores de los clubes de la {sec.nombre}, con todos sus goles del torneo.</p>}
                  {sec.goleadores.length === 0 && <p style={{ color: '#93A4B8' }}>Todavía no hay goles registrados.</p>}
                  {sec.goleadores.slice(0, 50).map((g, i) => {
                    const top = i < 3, tam = top ? 52 : 40
                    return (
                      <div key={g.playerId} style={{ display: 'flex', gap: 12, padding: top ? '11px 0' : '8px 0', borderTop: '1px solid #1f3150', fontSize: 14, alignItems: 'center' }}>
                        <b style={{ width: 22, color: top ? '#D9A93A' : '#93A4B8', fontSize: top ? 18 : 14 }}>{i + 1}</b>
                        <Foto id={g.playerId} nombre={g.jugador} tam={tam} oro={top} />
                        <span style={{ flex: 1, minWidth: 0 }}><b style={{ fontSize: top ? 16 : 14 }}>{g.jugador}</b>{g.numero != null && <span style={{ color: '#93A4B8' }}> #{g.numero}</span>}<br /><span style={{ color: '#93A4B8', fontSize: 13 }}>{g.equipo}{(() => { const det = [...(g.detalle || [])]; if (sec.id.startsWith('Copa') && !det.some((x) => x.nombre === sec.nombre)) det.push({ nombre: sec.nombre, goles: 0 }); return det.length > 1 || sec.id.startsWith('Copa') ? ` · ${det.map((x) => `${x.nombre}: ${x.goles}`).join(' · ')}` : '' })()}</span></span>
                        <b style={{ color: '#D9A93A', fontSize: top ? 24 : 18 }}>{g.goles}</b>
                      </div>
                    )
                  })}
                </div>
              </>)
            })()}

            {tab === 'Finales' && podios.length > 0 && <Campeones podios={podios} />}
            {tab === 'Finales' && <Llaves llaves={d.llaves || []} fichajes={d.fichajes || []} clasificados={d.clasificadosFichaje || []} cupos={d.cuposFichaje || 2} />}

            {tab === 'Estadísticas' && d.estadisticas && (
              <>
                <div style={card}>
                  <h3 style={h3}>🧤 Mejores porteros</h3>
                  <p style={{ color: '#93A4B8', fontSize: 13, marginTop: 0 }}>Menos goles recibidos por partido, entre los que jugaron al menos {d.estadisticas.minPorteros ?? 2} partidos. A igual promedio, gana el que jugó más. Vallas = partidos sin recibir gol. Datos de fechas 1 a 5 estimados.</p>
                  {d.estadisticas.porteros.length === 0 && <p style={{ color: '#93A4B8' }}>Sin datos todavía.</p>}
                  {d.estadisticas.porteros.map((p, i) => (
                    <div key={i} style={fila}><b style={{ width: 24, color: '#93A4B8' }}>{i + 1}</b><span style={{ flex: 1 }}><b>{p.jugador}</b> <span style={{ color: '#93A4B8' }}>· {p.equipo}</span></span><span style={{ color: '#93A4B8', fontSize: 12 }}>{p.partidos} PJ · {p.golesRecibidos} GC · {p.vallas} valla{p.vallas === 1 ? '' : 's'}</span><b style={{ color: '#D9A93A', minWidth: 64, textAlign: 'right' }} title="goles recibidos por partido">{p.promedio.toFixed(2)} <span style={{ fontSize: 11, fontWeight: 400, color: '#93A4B8' }}>x PJ</span></b></div>
                  ))}
                </div>
                <div style={card}>
                  <h3 style={h3}>🔥 Mejor ataque</h3>
                  <p style={{ color: '#93A4B8', fontSize: 13, marginTop: 0 }}>Más goles a favor por partido, en todo el torneo.</p>
                  {d.estadisticas.ataque.map((r, i) => <div key={r.teamId} style={fila}><b style={{ width: 24, color: '#93A4B8' }}>{i + 1}</b><a href={`/torneo/club/${r.teamId}`} style={{ flex: 1, fontWeight: 600, color: 'inherit', textDecoration: 'none' }}>{r.equipo}</a><span style={{ color: '#93A4B8', fontSize: 12 }}>{r.valor} GF en {r.pj} PJ</span><b style={{ color: '#D9A93A', minWidth: 64, textAlign: 'right' }}>{(r.promedio ?? r.valor / r.pj).toFixed(2)} <span style={{ fontSize: 11, fontWeight: 400, color: '#93A4B8' }}>x PJ</span></b></div>)}
                </div>
                <div style={card}>
                  <h3 style={h3}>🛡️ Mejor defensa</h3>
                  <p style={{ color: '#93A4B8', fontSize: 13, marginTop: 0 }}>Menos goles recibidos por partido, en todo el torneo (todas las fases). A igual promedio, gana el que jugó más.</p>
                  {d.estadisticas.defensa.map((r, i) => <div key={r.teamId} style={fila}><b style={{ width: 24, color: '#93A4B8' }}>{i + 1}</b><a href={`/torneo/club/${r.teamId}`} style={{ flex: 1, fontWeight: 600, color: 'inherit', textDecoration: 'none' }}>{r.equipo}</a><span style={{ color: '#93A4B8', fontSize: 12 }}>{r.valor} GC en {r.pj} PJ</span><b style={{ color: '#D9A93A', minWidth: 64, textAlign: 'right' }}>{(r.promedio ?? r.valor / r.pj).toFixed(2)} <span style={{ fontSize: 11, fontWeight: 400, color: '#93A4B8' }}>x PJ</span></b></div>)}
                </div>
                <div style={card}>
                  <h3 style={h3}>👟 Más partidos jugados</h3>
                  {d.estadisticas.masPartidos.length === 0 && <p style={{ color: '#93A4B8' }}>Sin datos todavía.</p>}
                  {d.estadisticas.masPartidos.map((p, i) => <div key={i} style={fila}><b style={{ width: 24, color: '#93A4B8' }}>{i + 1}</b><span style={{ flex: 1 }}><b>{p.jugador}</b> <span style={{ color: '#93A4B8' }}>· {p.equipo}</span></span><b style={{ color: '#D9A93A' }}>{p.partidos}</b></div>)}
                </div>
              </>
            )}

            {tab === 'Fair play' && (
              <div style={card}>
                <h3 style={h3}>Fair play</h3>
                <p style={{ color: '#93A4B8', fontSize: 13, marginTop: 0 }}>Menos puntos = mejor conducta. Amarilla 1 · doble amarilla 3 · roja directa 3.</p>
                {(d.fairplay || []).length === 0 && <p style={{ color: '#93A4B8' }}>Sin tarjetas registradas.</p>}
                {(d.fairplay || []).map((c, i) => (
                  <div key={c.teamId} style={{ display: 'flex', gap: 10, padding: '9px 0', borderTop: '1px solid #1f3150', fontSize: 14, alignItems: 'center' }}>
                    <b style={{ width: 24, color: '#93A4B8' }}>{i + 1}</b><a href={`/torneo/club/${c.teamId}`} style={{ flex: 1, fontWeight: 600, color: 'inherit', textDecoration: 'none' }}>{c.equipo}</a>
                    <span>🟨 {c.amarillas}</span><span>🟨🟨 {c.dobles}</span><span>🟥 {c.rojas}</span><b style={{ color: '#D9A93A', fontSize: 18, minWidth: 34, textAlign: 'right' }}>{c.puntos}</b>
                  </div>
                ))}
              </div>
            )}

            {tab === 'Sanciones' && (() => {
              // Secciones: cada fase de grupos (Fase 1, Fase 2) y la Fase Final (todas las eliminatorias juntas)
              const secDe = (faseId: string) => { const f = d.fases.find((x) => x.id === faseId); return !f ? '' : f.tipo === 'eliminatoria' ? 'final' : f.id }
              const secs = [...d.fases.filter((f) => f.tipo !== 'eliminatoria').map((f) => ({ id: f.id, nombre: f.nombre })), ...(d.fases.some((f) => f.tipo === 'eliminatoria') ? [{ id: 'final', nombre: 'Fase Final' }] : [])]
                .filter((x) => d.partidos.some((p) => secDe(p.faseId) === x.id && (p.eventos || []).some((e) => ['amarilla', 'doble_amarilla', 'roja'].includes(e.tipo))))
              const sec = secs.some((x) => x.id === secSan) ? secSan : 'todo'
              const estado = new Map(d.sanciones.map((x) => [x.playerId, x]))
              const filas = new Map<string, { playerId: string; jugador: string; equipo: string; am: number; dob: number; roj: number }>()
              if (sec !== 'todo') for (const p of d.partidos) {
                if (secDe(p.faseId) !== sec) continue
                for (const e of p.eventos || []) {
                  if (!e.playerId || !['amarilla', 'doble_amarilla', 'roja'].includes(e.tipo)) continue
                  const x = filas.get(e.playerId) || { playerId: e.playerId, jugador: e.jugador || estado.get(e.playerId)?.jugador || '?', equipo: e.teamId === p.localId ? p.local : p.visitante, am: 0, dob: 0, roj: 0 }
                  if (e.tipo === 'amarilla') x.am++; else if (e.tipo === 'doble_amarilla') x.dob++; else x.roj++
                  filas.set(e.playerId, x)
                }
              }
              const regla = sec === 'final' ? 'Fase Final: las amarillas sueltas no suspenden (sí se cobran). Doble amarilla = 1 partido · roja directa = 2 partidos. Las sanciones pendientes de la Fase 2 por doble amarilla o roja se cumplen aquí.'
                : sec === 'todo' ? `${d.torneo.amarillasSuspension} amarillas acumuladas en una fase = 1 partido · doble amarilla = 1 · roja directa = 2. Al cambiar de fase las amarillas vuelven a cero.`
                : `Tarjetas recibidas en ${secs.find((x) => x.id === sec)?.nombre}. ${d.torneo.amarillasSuspension} amarillas en esta fase = 1 partido de suspensión.`
              const estadoTxt = (pid: string) => { const s = estado.get(pid); return !s ? <span style={{ color: '#93A4B8' }}>Habilitado</span> : s.suspendidoProximo > 0 ? <b style={{ color: '#ff8a7a' }}>Suspendido {s.suspendidoProximo}</b> : s.precaucion ? <b style={{ color: '#D9A93A' }}>En precaución</b> : <span style={{ color: '#93A4B8' }}>Habilitado</span> }
              return (
              <div style={card}>
                <h3 style={h3}>Sanciones y tarjetas</h3>
                {secs.length > 0 && <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', margin: '4px 0 10px' }}>
                  {[{ id: 'todo', nombre: 'Estado actual' }, ...secs].map((x) => <button key={x.id} onClick={() => setSecSan(x.id)} style={{ padding: '7px 12px', borderRadius: 8, border: '1px solid ' + (sec === x.id ? '#D9A93A' : '#2a3b55'), background: sec === x.id ? '#D9A93A' : '#0F223D', color: sec === x.id ? '#211603' : '#F3F6F8', fontWeight: 700, cursor: 'pointer', fontSize: 13 }}>{x.nombre}</button>)}
                </div>}
                <p style={{ color: '#93A4B8', fontSize: 13, marginTop: 0 }}>{regla}</p>
                {sec !== 'todo' && [...filas.values()].sort((a, b) => (b.roj + b.dob) - (a.roj + a.dob) || b.am - a.am || a.jugador.localeCompare(b.jugador)).map((f) => (
                  <div key={f.playerId} style={{ display: 'flex', gap: 10, padding: '9px 0', borderTop: '1px solid #1f3150', fontSize: 14, alignItems: 'center', flexWrap: 'wrap' }}>
                    <span style={{ flex: 1, minWidth: 180 }}><b>{f.jugador}</b> <span style={{ color: '#93A4B8' }}>· {f.equipo}</span></span>
                    <span>🟨 {f.am}</span>{f.dob > 0 && <span>🟨🟥 {f.dob}</span>}<span>🟥 {f.roj}</span>{estadoTxt(f.playerId)}
                  </div>))}
                {sec === 'todo' && d.sanciones.length === 0 && <p style={{ color: '#93A4B8' }}>Sin tarjetas registradas.</p>}
                {sec === 'todo' && d.sanciones.map((s) => (
                  <div key={s.playerId} style={{ display: 'flex', gap: 10, padding: '9px 0', borderTop: '1px solid #1f3150', fontSize: 14, alignItems: 'center', flexWrap: 'wrap' }}>
                    <span style={{ flex: 1, minWidth: 180 }}><b>{s.jugador}</b> <span style={{ color: '#93A4B8' }}>· {s.equipo}</span></span>
                    <span>🟨 {s.totalAmarillas}</span><span>🟥 {s.rojas}</span>
                    {s.suspendidoProximo > 0 ? <b style={{ color: '#ff8a7a' }}>Suspendido {s.suspendidoProximo} partido(s)</b> : s.precaucion ? <b style={{ color: '#D9A93A' }}>En precaución</b> : <span style={{ color: '#93A4B8' }}>Habilitado{s.vuelta?.cumplio ? ' · cumplió su sanción' : ''}</span>}
                    {s.suspendidoProximo > 0 && s.vuelta && !s.vuelta.cumplio && (
                      <span style={{ flexBasis: '100%', fontSize: 13, color: '#cfd8e3', paddingLeft: 2 }}>
                        {s.vuelta.noJuega.length > 0 && <>No juega: <b>{s.vuelta.noJuega.join(', ')}</b></>}
                        {s.vuelta.siguienteEtapa && <>{s.vuelta.noJuega.length ? ' · ' : ''}Cumple en la <b>siguiente etapa</b></>}
                        {s.vuelta.vuelve && <> · <span style={{ color: '#7ee2a8' }}>Vuelve: <b>{s.vuelta.vuelve.jornada}</b>{s.vuelta.vuelve.fecha ? ` (${new Date(s.vuelta.vuelve.fecha + 'T12:00:00').toLocaleDateString('es-EC', { weekday: 'short', day: 'numeric', month: 'short' })})` : ''} vs {s.vuelta.vuelve.rival}</span></>}
                        {!s.vuelta.vuelve && !s.vuelta.siguienteEtapa && s.vuelta.noJuega.length > 0 && <> · <span style={{ color: '#7ee2a8' }}>Vuelve después de la {s.vuelta.noJuega[s.vuelta.noJuega.length - 1]}</span></>}
                      </span>)}
                  </div>
                ))}
              </div>
              )
            })()}
          </>
        )}
      </div>
    </div>
  )
}

const fila: React.CSSProperties = { display: 'flex', alignItems: 'center', gap: 10, padding: '8px 0', borderTop: '1px solid #1f3150', fontSize: 14 }

/** Dibuja la tabla (o los goleadores) en una imagen vertical y la descarga o la comparte. */
const boton = (activo: boolean, chico = false): React.CSSProperties => ({ padding: chico ? '7px 12px' : '9px 16px', borderRadius: 8, border: '1px solid ' + (activo ? '#D9A93A' : '#2a3b55'), background: activo ? '#D9A93A' : '#0F223D', color: activo ? '#1a1206' : '#F3F6F8', fontWeight: 800, fontSize: chico ? 13 : 15, cursor: 'pointer' })

/** Botones de fase y de fecha. Devuelve la fase y la fecha elegidas (o las de por defecto) y los botones. */
/** Nombre de una fecha: si en la misma fecha van la Final y el 3.er puesto, se llama «Finales». */
function etiquetaJornada(ps: Partido[]) {
  const js = Array.from(new Set(ps.map((p) => p.jornada).filter(Boolean)))
  return js.length > 1 && js.some((j) => /^final$/i.test(j)) ? 'Finales' : js[0] || ''
}
const mixtoFinal = (ps: Partido[]) => etiquetaJornada(ps) === 'Finales'
const RotuloRonda = ({ p }: { p: Partido }) => <div style={{ fontSize: 12, fontWeight: 800, color: '#D9A93A', paddingTop: 10 }}>{/^final$/i.test(p.jornada) ? '🏆 Gran Final' : /tercer/i.test(p.jornada) ? '🥉 Tercer y cuarto puesto' : p.jornada}</div>

function elegir(d: Datos, lista: Partido[], sel: { fase: string; fecha: number | null }, set: (s: { fase: string; fecha: number | null }) => void, faseDefecto: string, fechaDefecto: (ps: Partido[]) => number) {
  const fases = d.fases.filter((f) => lista.some((p) => p.faseId === f.id))
  const fase = fases.find((f) => f.id === sel.fase)?.id || faseDefecto
  const deFase = lista.filter((p) => p.faseId === fase)
  const fechas = Array.from(new Set(deFase.map((p) => p.jornadaNum))).sort((a, b) => a - b)
  const n = sel.fecha != null && fechas.includes(sel.fecha) && (sel.fase === fase || !sel.fase) ? sel.fecha : fechaDefecto(deFase)
  const nav = (
    <div style={{ marginBottom: 12 }}>
      {fases.length > 1 && <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 8 }}>
        {fases.map((f) => <button key={f.id} onClick={() => set({ fase: f.id, fecha: null })} style={boton(f.id === fase)}>{f.nombre}</button>)}
      </div>}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
        {fechas.map((j) => <button key={j} onClick={() => set({ fase, fecha: j })} style={boton(j === n, true)}>{etiquetaJornada(deFase.filter((p) => p.jornadaNum === j)) || `Fecha ${j}`}</button>)}
      </div>
    </div>
  )
  return { fase, fecha: n, nav }
}

/** «Copa Oro» / «Copa Plata» según el nombre del grupo o de la fase (ej. «Grupo 4 Copa Plata»). */
const copaDe = (t: string) => (/\boro\b/i.test(t) ? 'Copa Oro' : /\bplata\b/i.test(t) ? 'Copa Plata' : null)
const tieneCopas = (f: Fase) => f.grupos.some((g) => copaDe(g.nombre))

/** Foto del goleador (miniatura pública); si no tiene foto, sus iniciales. */
// ── Llaves de la Fase Final (Art. 41): cuartos a los lados, semis, final al centro y tercer puesto ──
interface EqLlave { teamId: string; nombre: string; provisional: boolean }
interface Cruce { id: string; local: EqLlave | null; visitante: EqLlave | null; origenLocal: string; origenVisitante: string; gl: number | null; gv: number | null; pl: number | null; pv: number | null; ganador: 'local' | 'visitante' | null; partidoId: string | null; fecha: string | null; hora: string | null; escenario: string | null; estado: string | null }
interface LlaveCopa { copa: string; cruces: Cruce[]; campeon: EqLlave | null; gruposTerminados: number }

function Llaves({ llaves, fichajes, clasificados, cupos }: { llaves: LlaveCopa[]; fichajes: NonNullable<Datos['fichajes']>; clasificados: NonNullable<Datos['clasificadosFichaje']>; cupos: number }) {
  const [copa, setCopa] = useState(llaves[0]?.copa || '')
  // Ancho disponible: en el celular se usa el mismo esquema, en versión compacta y ajustada a la pantalla
  const [ancho, setAncho] = useState(900)
  const caja0 = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const f = () => setAncho((caja0.current?.clientWidth || window.innerWidth) - 34) // menos el relleno de la tarjeta
    f(); window.addEventListener('resize', f); return () => window.removeEventListener('resize', f)
  }, [])
  const l = llaves.find((x) => x.copa === copa) || llaves[0]
  if (!l) return <div style={card}>Las llaves aparecen cuando se arma la Fase 2.</div>
  const c = (id: string) => l.cruces.find((x) => x.id === id) as Cruce
  const oro = l.copa === 'Copa Oro', acento = oro ? '#D9A93A' : '#C9D3DD'
  const compacto = ancho < 700
  // Medidas: completo (computadora) o compacto (celular, con códigos de 3 letras)
  const G = compacto
    ? { W: 70, H: 44, X: [0, 76, 152, 228, 304], Y: { a: 52, b: 196, s: 124, t: 206 }, trofeo: { top: 4, alto: 82 }, alto: 272, et: 9 }
    : { W: 146, H: 62, X: [0, 172, 344, 516, 688], Y: { a: 78, b: 318, s: 198, t: 340 }, trofeo: { top: 24, alto: 150 }, alto: 436, et: 10.5 }
  const ANCHO = G.X[4] + G.W
  const escala = compacto ? Math.min(1.6, ancho / ANCHO) : 1
  const cab = 4 + G.et * 1.4 // alto del rótulo sobre cada caja
  const mid = (y: number) => y + cab + G.H / 2
  const caja = (cr: Cruce, x: number | null, y = 0, w: number | string = G.W, chico = compacto) => (
    <div key={cr.id + (x == null ? 'l' : 'g')} style={x == null ? { width: w } : { position: 'absolute', left: x, top: y, width: w }}>
      <div style={{ fontSize: chico ? 8 : 10.5, color: '#93A4B8', marginBottom: chico ? 2 : 3, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', lineHeight: 1.2 }}>
        <b style={{ color: acento }}>{cr.id === 'F' ? 'FINAL' : cr.id === 'T' ? (chico ? '3.º' : '3.er PUESTO') : cr.id}</b>
        {!chico && cr.fecha ? ` · ${new Date(cr.fecha + 'T12:00:00').toLocaleDateString('es-EC', { weekday: 'short', day: 'numeric', month: 'short' })}${cr.hora ? ' ' + cr.hora : ''}` : ''}
      </div>
      <div style={{ background: '#0B1A30', border: `1px solid ${cr.id === 'F' ? acento : '#2a3b55'}`, borderRadius: chico ? 6 : 10, overflow: 'hidden', boxShadow: cr.id === 'F' ? `0 0 0 2px ${acento}33` : undefined }}>
        {([['local', cr.local, cr.origenLocal, cr.gl, cr.pl], ['visitante', cr.visitante, cr.origenVisitante, cr.gv, cr.pv]] as const).map(([lado, eq, origen, g, pen], i) => {
          const gano = cr.ganador === lado, perdio = cr.ganador && !gano
          return (
            <div key={lado} style={{ display: 'flex', alignItems: 'center', gap: chico ? 3 : 7, height: (chico ? 44 : 62) / 2, padding: chico ? '0 4px' : '0 8px', borderTop: i ? '1px solid #1f3150' : undefined, background: gano ? `${acento}1f` : undefined, opacity: perdio ? 0.45 : 1 }}>
              {eq ? <Escudo id={eq.teamId} nombre={eq.nombre} tam={chico ? 13 : 20} /> : <span style={{ width: chico ? 13 : 20, height: chico ? 13 : 20, borderRadius: 10, border: '1px dashed #3a4d69', flexShrink: 0 }} />}
              <span style={{ flex: 1, minWidth: 0, fontSize: chico ? 10 : 13, fontWeight: gano ? 900 : chico ? 800 : 600, letterSpacing: chico ? 0.3 : undefined, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: chico ? 'clip' : 'ellipsis', color: eq ? (eq.provisional ? '#A9B7C6' : '#F3F6F8') : '#6F8198', fontStyle: eq?.provisional ? 'italic' : undefined }} title={eq ? eq.nombre : origen}>
                {eq ? (chico ? codigo(eq.nombre) : eq.nombre) : chico ? origenCorto(origen) : origen}
              </span>
              {g != null && <b style={{ fontSize: chico ? 10 : 14, color: gano ? acento : '#F3F6F8' }}>{g}{pen != null ? <span style={{ fontSize: chico ? 7.5 : 10, color: '#93A4B8' }}>{chico ? `(${pen})` : ` (${pen})`}</span> : null}</b>}
            </div>)
        })}
      </div>
      {!chico && cr.partidoId && <a href={`/torneo/partido/${cr.partidoId}`} style={{ fontSize: 10.5, color: '#93A4B8' }}>{cr.estado === 'finalizado' ? 'ver partido ›' : cr.escenario || 'ver partido ›'}</a>}
    </div>)
  const ronda = (t: string, ids: string[]) => (
    <div style={{ marginBottom: 14 }}>
      <div style={{ fontSize: 11, fontWeight: 900, letterSpacing: 1.5, color: '#93A4B8', margin: '4px 0 6px' }}>{t}</div>
      <div style={{ display: 'grid', gridTemplateColumns: ids.length > 1 ? '1fr 1fr' : '1fr', gap: 10 }}>{ids.map((id) => caja(c(id), null, 0, '100%', false))}</div>
    </div>)
  const provisional = l.cruces.some((x) => x.local?.provisional || x.visitante?.provisional)
  const { W, X, Y } = G
  const xm = (a: number, b: number) => (a + b) / 2
  return (
    <div style={card} ref={caja0}>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 10 }}>
        {llaves.map((x) => <button key={x.copa} onClick={() => setCopa(x.copa)} style={{ padding: '8px 14px', borderRadius: 8, border: '1px solid ' + (x.copa === l.copa ? '#D9A93A' : '#2a3b55'), background: x.copa === l.copa ? '#D9A93A' : '#0F223D', color: x.copa === l.copa ? '#211603' : '#F3F6F8', fontWeight: 800, cursor: 'pointer' }}>{x.copa === 'Copa Oro' ? '🥇' : '🥈'} {x.copa}</button>)}
      </div>
      <h3 style={h3}>🏆 Fase Final · {l.copa}</h3>
      <p style={{ color: '#93A4B8', fontSize: 13, marginTop: 0 }}>
        {l.gruposTerminados < 4 ? <>Cada club aparece en su llave apenas termina su grupo de la Fase 2 ({l.gruposTerminados} de 4 grupos terminados). </> : provisional ? '' : 'Clasificados definidos. '}
        Cruces según el Art. 41: 1.º de un grupo contra el 2.º del grupo cruzado (1–3 y 2–4).
      </p>
      {l.campeon && <div style={{ textAlign: 'center', margin: '6px 0 4px', fontSize: compacto ? 16 : 18, fontWeight: 900, color: acento }}>🏆 Campeón {l.copa}: {l.campeon.nombre}</div>}
      <div style={{ overflow: 'hidden', paddingBottom: 4 }}>
        <div style={{ width: ANCHO * escala, height: G.alto * escala, margin: '0 auto' }}>
          <div style={{ position: 'relative', width: ANCHO, height: G.alto, transform: `scale(${escala})`, transformOrigin: '0 0' }}>
            {!compacto && ([['CUARTOS', X[0]], ['SEMIFINAL', X[1]], ['SEMIFINAL', X[3]], ['CUARTOS', X[4]]] as const).map(([t, x], i) => <div key={i} style={{ position: 'absolute', left: x, top: 0, width: W, textAlign: 'center', fontSize: 11, fontWeight: 900, letterSpacing: 1.5, color: '#93A4B8' }}>{t}</div>)}
            {compacto && ([['4tos', X[0]], ['Semi', X[1]], ['Semi', X[3]], ['4tos', X[4]]] as const).map(([t, x], i) => <div key={i} style={{ position: 'absolute', left: x, top: 0, width: W, textAlign: 'center', fontSize: 9, fontWeight: 900, color: '#93A4B8' }}>{t}</div>)}
            <div style={{ position: 'absolute', left: X[2], top: G.trofeo.top, width: W, height: G.trofeo.alto, display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
              <Trofeo copa={l.copa} alto={G.trofeo.alto - (compacto ? 12 : 22)} />
              <div style={{ fontSize: compacto ? 7.5 : 11, fontWeight: 900, letterSpacing: compacto ? 0.5 : 2, color: acento, marginTop: 2, whiteSpace: 'nowrap' }}>{oro ? 'KEEPER CUP' : 'POSTURALLI CUP'}</div>
            </div>
            <svg width={ANCHO} height={G.alto} style={{ position: 'absolute', inset: 0, pointerEvents: 'none' }} fill="none" stroke="#3a4d69" strokeWidth={compacto ? 1.5 : 2}>
              <path d={`M${X[0] + W},${mid(Y.a)} H${xm(X[0] + W, X[1])} V${mid(Y.b)} H${X[0] + W} M${xm(X[0] + W, X[1])},${mid(Y.s)} H${X[1]}`} />
              <path d={`M${X[1] + W},${mid(Y.s)} H${X[2]}`} />
              <path d={`M${X[4]},${mid(Y.a)} H${xm(X[3] + W, X[4])} V${mid(Y.b)} H${X[4]} M${xm(X[3] + W, X[4])},${mid(Y.s)} H${X[3] + W}`} />
              <path d={`M${X[3]},${mid(Y.s)} H${X[2] + W}`} />
            </svg>
            {caja(c('C1'), X[0], Y.a)}{caja(c('C2'), X[0], Y.b)}
            {caja(c('S1'), X[1], Y.s)}
            {caja(c('F'), X[2], Y.s)}
            {caja(c('T'), X[2], Y.t)}
            {caja(c('S2'), X[3], Y.s)}
            {caja(c('C3'), X[4], Y.a)}{caja(c('C4'), X[4], Y.b)}
          </div>
        </div>
      </div>
      {compacto && <>
        <div style={{ borderTop: '1px solid #1f3150', margin: '8px 0 10px' }} />
        {ronda('CUARTOS DE FINAL', ['C1', 'C2', 'C3', 'C4'])}
        {ronda('SEMIFINALES', ['S1', 'S2'])}
        {ronda('FINAL Y TERCER PUESTO', ['F', 'T'])}
      </>}
      {(() => {
        // Todos los clubes de cuartos de esta copa: sus refuerzos aprobados, los que están en revisión y los que aún no tienen
        const fj = fichajes.filter((f) => f.copa === l.copa)
        const clubes = clasificados.filter((c) => c.copa === l.copa)
        fj.forEach((f) => { if (!clubes.some((c) => c.teamId === f.teamId)) clubes.push({ copa: l.copa, teamId: f.teamId, club: f.club, pendientes: 0 }) })
        if (!clubes.length) return null
        const n = (t: string) => fj.filter((f) => f.teamId === t).length
        clubes.sort((a, b) => (n(b.teamId) + b.pendientes > 0 ? 1 : 0) - (n(a.teamId) + a.pendientes > 0 ? 1 : 0) || a.club.localeCompare(b.club))
        return (
        <div style={{ marginTop: 14, border: '1px solid #D9A93A', borderRadius: 12, padding: 12, background: 'rgba(217,169,58,.07)' }}>
          <div style={{ fontWeight: 900, color: '#D9A93A', marginBottom: 2 }}>⭐ Fichajes de Oro · {l.copa}</div>
          <div style={{ color: '#93A4B8', fontSize: 12, marginBottom: 6 }}>Hasta {cupos} refuerzos por club · {fj.length} confirmado{fj.length === 1 ? '' : 's'}</div>
          {clubes.map((c) => {
            const mios = fj.filter((f) => f.teamId === c.teamId)
            return (
              <div key={c.teamId} style={{ padding: '7px 0', borderTop: '1px solid #1f3150', fontSize: 13.5 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                  <Escudo id={c.teamId} nombre={c.club} /><b>{c.club}</b>
                  {!mios.length && !c.pendientes && <span style={{ color: '#6F8198' }}>sin fichaje por ahora</span>}
                  <span style={{ marginLeft: 'auto', color: '#93A4B8', fontSize: 12 }}>{mios.length}/{cupos}</span>
                </div>
                {mios.map((f, i) => (
                  <div key={i} style={{ paddingLeft: 30, marginTop: 3 }}>⭐ <b style={{ color: '#F3F6F8' }}>{f.jugador}</b> <span style={{ color: '#93A4B8' }}>({f.posicion ? f.posicion + ' · ' : ''}viene de {f.origen})</span></div>))}
                {c.pendientes > 0 && <div style={{ paddingLeft: 30, marginTop: 3, color: '#D9A93A' }}>⏳ {c.pendientes} pedido{c.pendientes === 1 ? '' : 's'} en revisión</div>}
              </div>)
          })}
        </div>)
      })()}
      <p style={{ color: '#6F8198', fontSize: 11.5, margin: '6px 0 0' }}>C = cuartos · S = semifinal · Ganador C1 = el que gane ese cruce. Cuartos y semis empatados: penales directos. Final empatada: tiempo extra y penales (Art. 41).</p>
    </div>)
}

/** Código corto del club para el esquema en el celular: «Barrio Fino» → BFI, «Randagi» → RAN, «Barcelona Fútbol Club» → BFC */
function codigo(nombre: string) {
  const p = nombre.replace(/[.]/g, '').split(/\s+/).filter(Boolean)
  const sin = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '')
  if (p.length === 1) return sin(p[0]).slice(0, 3).toUpperCase()
  if (p.length === 2) return sin(p[0][0] + p[1].slice(0, 2)).toUpperCase()
  return sin(p.slice(0, 3).map((x) => x[0]).join('')).toUpperCase()
}
const origenCorto = (o: string) => o.replace('Ganador ', 'G.').replace('Perdedor ', 'P.').replace(/1\.º Grupo (\d)/, '1.$1').replace(/2\.º Grupo (\d)/, '2.$1')

// ── Campeones: cuando termina la Gran Final de una copa, su podio (campeón, subcampeón, 3.º y 4.º) ──
interface Podio { copa: string; lugares: { puesto: string; teamId: string; nombre: string }[] }
function ganadorDe(p: Partido): 'l' | 'v' | null {
  if (p.estado !== 'finalizado') return null
  const gl = p.golesLocal ?? 0, gv = p.golesVisitante ?? 0
  if (gl !== gv) return gl > gv ? 'l' : 'v'
  if (p.penalesLocal != null && p.penalesVisitante != null && p.penalesLocal !== p.penalesVisitante) return p.penalesLocal > p.penalesVisitante ? 'l' : 'v'
  return null
}
function podioDe(copa: string, ps: Partido[]): Podio | null {
  const F = ps.find((p) => /^final$/i.test(p.jornada)), T = ps.find((p) => /tercer/i.test(p.jornada))
  const wf = F && ganadorDe(F)
  if (!F || !wf) return null
  const eq = (p: Partido, lado: 'l' | 'v') => ({ teamId: lado === 'l' ? p.localId : p.visitanteId, nombre: lado === 'l' ? p.local : p.visitante })
  const lugares = [{ puesto: 'Campeón', ...eq(F, wf) }, { puesto: 'Subcampeón', ...eq(F, wf === 'l' ? 'v' : 'l') }]
  const wt = T && ganadorDe(T)
  if (T && wt) lugares.push({ puesto: '3.er lugar', ...eq(T, wt) }, { puesto: '4.º lugar', ...eq(T, wt === 'l' ? 'v' : 'l') })
  return { copa, lugares }
}
function Campeones({ podios }: { podios: Podio[] }) {
  return (
    <div style={{ marginTop: 14, marginBottom: 14, border: '2px solid #D9A93A', borderRadius: 16, padding: '16px 14px', background: 'radial-gradient(600px 220px at 50% 0%, rgba(217,169,58,.28), transparent 70%), linear-gradient(180deg,#1d2a3f,#0F223D)' }}>
      <div style={{ textAlign: 'center', marginBottom: 12 }}>
        <div style={{ display: 'inline-block', background: '#D9A93A', color: '#211603', fontWeight: 900, fontSize: 12, letterSpacing: '.08em', padding: '3px 12px', borderRadius: 20 }}>KEEPER CUP 3</div>
        <div style={{ fontSize: 30, fontWeight: 900, lineHeight: 1.05, marginTop: 8 }}>{podios.length > 1 ? '¡Tenemos campeones!' : `¡Campeón ${podios[0].copa}!`}</div>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(min(100%,280px),1fr))', gap: 12 }}>
        {podios.map((pd) => {
          const [c, ...resto] = pd.lugares
          return (
            <div key={pd.copa} style={{ background: 'rgba(5,18,37,.55)', border: '1px solid rgba(217,169,58,.45)', borderRadius: 14, padding: 14, textAlign: 'center' }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 10 }}><Trofeo copa={pd.copa} alto={70} /><div style={{ textAlign: 'left' }}><div style={{ fontWeight: 900, fontSize: 18 }}>{pd.copa}</div><div style={{ color: '#93A4B8', fontSize: 12 }}>{pd.copa === 'Copa Oro' ? 'Trofeo Keeper Cup' : 'Posturalli Cup'}</div></div></div>
              <a href={`/torneo/club/${c.teamId}`} style={{ display: 'block', textDecoration: 'none', color: '#F3F6F8', margin: '12px 0 4px' }}>
                <div style={{ display: 'flex', justifyContent: 'center' }}><Escudo id={c.teamId} nombre={c.nombre} tam={84} /></div>
                <div style={{ color: '#D9A93A', fontWeight: 900, fontSize: 13, letterSpacing: '.06em', marginTop: 8 }}>🏆 CAMPEÓN</div>
                <div style={{ fontWeight: 900, fontSize: 26, lineHeight: 1.1 }}>{c.nombre}</div>
              </a>
              {resto.map((l, i) => (
                <a key={l.puesto} href={`/torneo/club/${l.teamId}`} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '7px 4px', borderTop: '1px solid #1f3150', marginTop: i ? 0 : 8, color: '#F3F6F8', textDecoration: 'none', fontSize: 14 }}>
                  <span style={{ width: 22 }}>{['🥈', '🥉', '4.º'][i]}</span><Escudo id={l.teamId} nombre={l.nombre} tam={24} /><b style={{ flex: 1, textAlign: 'left' }}>{l.nombre}</b><span style={{ color: '#93A4B8', fontSize: 12 }}>{l.puesto}</span>
                </a>))}
            </div>)
        })}
      </div>
    </div>)
}

function Trofeo({ copa, alto }: { copa: string; alto: number }) {
  // eslint-disable-next-line @next/next/no-img-element
  if (copa === 'Copa Oro') return <img src="/copa-oro.jpg" alt="Keeper Cup" style={{ height: alto, width: 'auto', borderRadius: 8, WebkitMaskImage: 'radial-gradient(ellipse at center, #000 55%, transparent 75%)', maskImage: 'radial-gradient(ellipse at center, #000 55%, transparent 75%)' }} />
  // Posturalli Cup: trofeo plateado (se reemplaza por su logo cuando lo tengamos)
  return (
    <svg viewBox="0 0 64 80" style={{ height: alto, width: 'auto' }} aria-label="Posturalli Cup">
      <defs><linearGradient id="plata" x1="0" x2="1"><stop offset="0" stopColor="#8e99a6" /><stop offset=".45" stopColor="#f2f5f8" /><stop offset="1" stopColor="#7d8794" /></linearGradient></defs>
      <path d="M18 6h28v14c0 10-6 18-14 18S18 30 18 20z" fill="url(#plata)" />
      <path d="M18 10H8c0 10 5 16 12 17M46 10h10c0 10-5 16-12 17" fill="none" stroke="url(#plata)" strokeWidth="4" />
      <rect x="29" y="38" width="6" height="14" fill="url(#plata)" />
      <path d="M20 52h24l3 10H17z" fill="url(#plata)" />
      <rect x="14" y="62" width="36" height="10" rx="2" fill="#5b6672" />
      <path d="M32 12l2.4 4.9 5.4.8-3.9 3.8.9 5.4-4.8-2.6-4.8 2.6.9-5.4-3.9-3.8 5.4-.8z" fill="#ffffff" opacity=".85" />
    </svg>)
}

function Escudo({ id, nombre, tam = 20 }: { id: string; nombre: string; tam?: number }) {
  const [mal, setMal] = useState(false)
  const ini = nombre.split(' ').filter(Boolean).slice(0, 2).map((x) => x[0]).join('').toUpperCase()
  if (mal) return <span style={{ width: tam, height: tam, borderRadius: tam, background: '#1f3150', color: '#C9D3DD', fontSize: tam * 0.42, fontWeight: 900, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>{ini}</span>
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={`/api/torneo/escudo/${id}`} alt="" width={tam} height={tam} loading="lazy" onError={() => setMal(true)} style={{ width: tam, height: tam, objectFit: 'contain', flexShrink: 0 }} />
}

function Foto({ id, nombre, tam, oro }: { id: string; nombre: string; tam: number; oro?: boolean }) {
  const [error, setError] = useState(false)
  const ini = nombre.split(' ').filter(Boolean).slice(0, 2).map((x) => x[0]).join('').toUpperCase()
  const marco: React.CSSProperties = { width: tam, height: tam, borderRadius: '50%', flexShrink: 0, border: `2px solid ${oro ? '#D9A93A' : '#2a3b55'}`, background: '#16294a', objectFit: 'cover' }
  if (error) return <span style={{ ...marco, display: 'grid', placeItems: 'center', color: '#93A4B8', fontWeight: 800, fontSize: tam / 3 }}>{ini}</span>
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={`/api/torneo/foto/${id}`} alt={nombre} width={tam} height={tam} loading="lazy" style={marco} onError={() => setError(true)} />
}

/** Fase que se muestra en Tablas: la elegida, o la más reciente con partidos. undefined = todas (hay una sola). */
function faseVisible(d: Datos, elegida: string) {
  const conTabla = d.fases.filter((f) => f.grupos.some((g) => g.tabla.length))
  if (conTabla.length < 2) return undefined
  return conTabla.find((f) => f.id === elegida) || [...conTabla].reverse().find((f) => d.partidos.some((p) => p.faseId === f.id)) || conTabla[conTabla.length - 1]
}

function compartir(d: Datos, tab: string, faseId?: string, sub?: string) {
  const filas: string[][] = []
  let titulo = tab === 'Tablas' ? 'TABLA DE POSICIONES' : 'GOLEADORES'
  if (tab === 'Tablas') {
    for (const f of d.fases.filter((x) => !faseId || x.id === faseId)) for (const g of f.grupos.filter((x) => x.tabla.length && (!tieneCopas(f) || copaDe(x.nombre) === sub))) {
      filas.push([`${f.nombre} · ${g.nombre}`, '', 'PJ', 'DG', 'PTS'])
      g.tabla.forEach((r) => filas.push([String(r.pos), r.equipo, String(r.pj), String(r.dg), String(r.pts)]))
    }
  } else {
    const sec = d.goleadoresPor?.find((x) => x.id === sub)
    if (sec && sec.id !== 'todo') titulo = `GOLEADORES · ${sec.nombre.toUpperCase()}`
    ;(sec?.goleadores || d.goleadores).slice(0, 25).forEach((g, i) => filas.push([String(i + 1), `${g.jugador} (${g.equipo})`, '', '', String(g.goles)]))
  }
  const W = 1080, H = Math.min(4000, 260 + filas.length * 54 + 80)
  const c = document.createElement('canvas'); c.width = W; c.height = H
  const x = c.getContext('2d'); if (!x) return
  const grad = x.createLinearGradient(0, 0, 0, H); grad.addColorStop(0, '#12305a'); grad.addColorStop(1, '#051225'); x.fillStyle = grad; x.fillRect(0, 0, W, H)
  x.fillStyle = '#D9A93A'; x.font = '900 54px sans-serif'; x.fillText('KEEPER CUP 3', 60, 100)
  x.fillStyle = '#F3F6F8'; x.font = '700 34px sans-serif'; x.fillText(titulo, 60, 150)
  let y = 230
  for (const f of filas) {
    const cab = f[1] === '' && f[2] === 'PJ'
    x.fillStyle = cab ? '#D9A93A' : '#F3F6F8'; x.font = (cab ? '800 28px' : '600 28px') + ' sans-serif'
    x.fillText(f[0], 60, y); if (!cab) x.fillText(f[1].slice(0, 30), 130, y)
    x.textAlign = 'right'; x.fillText(f[2], 760, y); x.fillText(f[3], 880, y); x.fillStyle = '#D9A93A'; x.font = '900 28px sans-serif'; x.fillText(f[4], 1020, y); x.textAlign = 'left'
    y += 54
    if (y > H - 40) break
  }
  x.fillStyle = '#93A4B8'; x.font = '24px sans-serif'; x.fillText('keeper.com.ec/torneo', 60, H - 30)
  c.toBlob(async (b) => {
    if (!b) return
    const file = new File([b], 'keeper-cup-3.png', { type: 'image/png' })
    const nav = navigator as Navigator & { canShare?: (d: unknown) => boolean }
    if (nav.canShare?.({ files: [file] })) { try { await nav.share({ files: [file], title: 'Keeper Cup 3' }); return } catch { /* cancelado */ } }
    const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = 'keeper-cup-3.png'; a.click()
  })
}

const card: React.CSSProperties = { background: '#0F223D', border: '1px solid rgba(224,232,240,.14)', borderRadius: 12, padding: 16, marginBottom: 14 }
const h3: React.CSSProperties = { margin: '0 0 8px', fontSize: 17, fontWeight: 900 }
