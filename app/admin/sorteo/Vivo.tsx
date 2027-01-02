'use client'
// Pestaña «Sorteo en vivo»: premios globales y de la final. El número sale del ánfora en el evento;
// aquí se carga y la página pública (/sorteo-en-vivo.html) lo muestra al instante.
import { useCallback, useEffect, useState } from 'react'

interface Gan { id: string; boleto: string; estado: string; codigoCobro: string | null; nombres: string | null; telefono: string | null; registrado: boolean }
interface PV { id: string; orden: number; nombre: string; patrocinador: string; grupo: string; lugar: string; ganadores: Gan[] }
const inp = 'px-3 py-2 bg-slate-700 border border-slate-600 rounded-lg text-white'
const btn = 'px-4 py-2 rounded-lg font-semibold disabled:opacity-40'
async function api(url: string, body?: unknown, method = 'POST') {
  const r = await fetch(url, { method, headers: { 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined })
  return r.json().catch(() => ({ ok: false, message: 'Respuesta inválida' }))
}

export default function SorteoVivo() {
  const [d, setD] = useState<{ enVivo: string | null; visible: boolean; premios: PV[] } | null>(null)
  const [msg, setMsg] = useState('')
  const [np, setNp] = useState({ grupo: 'global', nombre: '', patrocinador: '', lugar: '' })
  const [num, setNum] = useState<Record<string, { color: string; numero: string }>>({})
  const [chk, setChk] = useState<Record<string, { boleto: string; registrado: { nombres: string; telefono: string | null; club: string | null } | null; yaGano: string | null; reservado: string | null } | null>>({})
  const cargar = useCallback(async () => { const r = await fetch('/api/admin/sorteo/vivo', { cache: 'no-store' }).then((x) => x.json()).catch(() => null); if (r?.ok) setD(r) }, [])
  useEffect(() => { cargar() }, [cargar])
  if (!d) return <p className="text-slate-400">Cargando…</p>

  const crear = async () => {
    if (!np.nombre.trim()) { setMsg('Escribe el premio'); return }
    const orden = Math.max(0, ...d.premios.filter((p) => p.grupo === np.grupo).map((p) => p.orden)) + 1
    const r = await api('/api/admin/sorteo/premios', { nombre: np.nombre, categoria: np.grupo, patrocinador: np.patrocinador, lugar: np.lugar, orden })
    setMsg(r.ok ? `Premio ${orden} creado` : r.message); if (r.ok) setNp({ ...np, nombre: '', patrocinador: '' }); cargar()
  }
  const borrar = async (p: PV) => { if (!window.confirm(`¿Borrar «${p.nombre}»?`)) return; const r = await api('/api/admin/sorteo/premios?id=' + p.id, undefined, 'DELETE'); setMsg(r.ok ? 'Borrado' : r.message); cargar() }
  const accion = async (b: Record<string, unknown>, pregunta?: string) => { if (pregunta && !window.confirm(pregunta)) return null; const r = await api('/api/admin/sorteo/vivo', b); if (!r.ok) { setMsg(r.message); window.alert(r.message || 'No se pudo') } else setMsg(''); cargar(); return r }
  const n = (id: string) => num[id] || { color: 'negro', numero: '' }
  const buscar = async (p: PV) => { const r = await accion({ accion: 'buscar', premioId: p.id, color: n(p.id).color, numero: Number(n(p.id).numero) }); if (r?.ok) setChk({ ...chk, [p.id]: r }) }
  const publicar = async (p: PV) => {
    const c = chk[p.id]; if (!c) return
    const r = await accion({ accion: 'publicar', premioId: p.id, color: n(p.id).color, numero: Number(n(p.id).numero) }, `¿Publicar el boleto ${c.boleto} como ganador de «${p.nombre}»?\n\nSe verá al instante en la página pública.`)
    if (r?.ok) { setChk({ ...chk, [p.id]: null }); setNum({ ...num, [p.id]: { color: n(p.id).color, numero: '' } }) }
  }
  const grupos: [string, string][] = [['global', '🎁 Premios globales'], ['final', '🏆 Premios de la Gran Final']]

  return (<div>
    <section className="bg-slate-800 border border-slate-700 rounded-xl p-6 mb-6">
      <div className="flex flex-wrap items-center gap-3 mb-2">
        <h2 className="text-xl font-bold">🎤 Sorteo en vivo</h2>
        <span className="ml-auto flex flex-wrap items-center gap-2">
          <span className={`px-3 py-1.5 rounded-lg text-sm font-semibold ${d.visible ? 'bg-green-700' : 'bg-slate-600'}`}>Pantalla pública: {d.visible ? 'VISIBLE' : 'OCULTA'}</span>
          <button className={btn + ' ' + (d.visible ? 'bg-slate-600 hover:bg-slate-500' : 'bg-green-600 hover:bg-green-500')} onClick={() => accion({ accion: 'pantalla', visible: !d.visible }, d.visible ? '¿Ocultar la pantalla pública? Mostrará solo «Próximamente».' : '¿Mostrar la pantalla pública? Se verán los premios y los ganadores publicados.')}>{d.visible ? 'Ocultar' : 'Mostrar al público'}</button>
          <a href="/sorteo-en-vivo.html" target="_blank" className="px-4 py-2 bg-yellow-500 text-black rounded-lg font-semibold">Abrir pantalla ↗</a>
        </span>
      </div>
      <p className="text-slate-400 text-sm mb-4">Así funciona en el evento: <b>1)</b> toca <b>«Empezar»</b> en el premio: la página pública muestra «Sorteando ahora». <b>2)</b> Saca el boleto del ánfora y escribe su color y número. <b>3)</b> <b>«Revisar»</b> te dice si está registrado en la web y a nombre de quién. <b>4)</b> <b>«Publicar ganador»</b>: aparece al instante en la pantalla. Si te equivocas, <b>«Deshacer»</b>.</p>
      <div className="grid md:grid-cols-6 gap-2">
        <select className={inp} value={np.grupo} onChange={(e) => setNp({ ...np, grupo: e.target.value })}><option value="global">Premio global</option><option value="final">Premio de la Final</option></select>
        <input className={inp + ' md:col-span-2'} placeholder="Premio (ej. 1 membresía Acceso VIP de 12 meses)" value={np.nombre} onChange={(e) => setNp({ ...np, nombre: e.target.value })} />
        <input className={inp} placeholder="Auspiciante (ej. MUSCLE HOUSE)" value={np.patrocinador} onChange={(e) => setNp({ ...np, patrocinador: e.target.value })} />
        <input className={inp} placeholder="Dónde se reclama" value={np.lugar} onChange={(e) => setNp({ ...np, lugar: e.target.value })} />
        <button className={btn + ' bg-red-600 hover:bg-red-700'} onClick={crear}>Agregar premio</button>
      </div>
      {msg && <p className="mt-3 text-yellow-300">{msg}</p>}
      {d.enVivo && <div className="mt-4 flex items-center gap-3 bg-red-900/40 border border-red-600 rounded-lg p-3"><span className="animate-pulse">🔴</span><b>Sorteando ahora: {d.premios.find((p) => p.id === d.enVivo)?.nombre}</b><button className={btn + ' ml-auto bg-slate-600'} onClick={() => accion({ accion: 'detener' })}>Quitar «sorteando»</button></div>}
    </section>
    {grupos.map(([g, titulo]) => {
      const lista = d.premios.filter((p) => p.grupo === g)
      return (<section key={g} className="bg-slate-800 border border-slate-700 rounded-xl p-6 mb-6">
        <h3 className="text-lg font-bold mb-3">{titulo} <span className="text-slate-400 font-normal text-sm">· {lista.filter((p) => p.ganadores.length).length} de {lista.length} sorteados</span></h3>
        {!lista.length && <p className="text-slate-500 text-sm">Todavía no hay premios en este grupo.</p>}
        {lista.map((p) => {
          const gan = p.ganadores[0], c = chk[p.id], vivo = d.enVivo === p.id
          return (<div key={p.id} className={`border rounded-lg p-4 mb-3 ${vivo ? 'border-red-500 bg-red-950/30' : gan ? 'border-green-600' : 'border-slate-600'}`}>
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-yellow-400 font-black">Premio {p.orden}</span>
              <b>{p.nombre}</b>{p.patrocinador && <span className="text-slate-300">· {p.patrocinador}</span>}
              <span className="ml-auto flex gap-2">
                {!gan && !vivo && <button className={btn + ' bg-red-600 hover:bg-red-700 text-sm'} onClick={() => accion({ accion: 'empezar', premioId: p.id })}>▶ Empezar</button>}
                {!gan && <button className="text-red-400 text-sm" onClick={() => borrar(p)}>Borrar</button>}
              </span>
            </div>
            {gan ? (
              <div className="mt-3 flex flex-wrap items-center gap-3">
                <span className="text-2xl font-black text-yellow-300">🏆 {gan.boleto}</span>
                <span>{gan.nombres ? <>{gan.nombres} <span className="text-slate-400">{gan.telefono || ''}</span></> : <span className="text-orange-300">Boleto no registrado en la web: el dueño del boleto físico debe acercarse</span>}</span>
                <span className="text-slate-400 text-sm">Código de cobro: <b className="text-white">{gan.codigoCobro}</b> · {gan.estado}</span>
                {gan.estado === 'ganado' && <button className="ml-auto text-sm text-slate-300 underline" onClick={() => accion({ accion: 'deshacer', premioId: p.id }, `¿Quitar al ganador ${gan.boleto} de «${p.nombre}»? Vuelve a quedar por sortear.`)}>Deshacer</button>}
              </div>
            ) : (
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <select className={inp} value={n(p.id).color} onChange={(e) => { setNum({ ...num, [p.id]: { ...n(p.id), color: e.target.value } }); setChk({ ...chk, [p.id]: null }) }}><option value="negro">⚫ Negro</option><option value="rojo">🔴 Rojo</option></select>
                <input className={inp + ' w-32 text-lg font-bold'} inputMode="numeric" placeholder="Número" value={n(p.id).numero} onChange={(e) => { setNum({ ...num, [p.id]: { ...n(p.id), numero: e.target.value.replace(/\D/g, '').slice(0, 5) } }); setChk({ ...chk, [p.id]: null }) }} />
                <button className={btn + ' bg-slate-600 hover:bg-slate-500'} disabled={!n(p.id).numero} onClick={() => buscar(p)}>Revisar</button>
                {c && <span className="text-sm">{c.yaGano ? <span className="text-red-400">✖ {c.boleto} ya ganó «{c.yaGano}»</span> : c.reservado ? <span className="text-red-400">✖ {c.boleto} está cargado como número de «{c.reservado}»</span> : c.registrado ? <span className="text-green-400">✔ {c.boleto} registrado por <b>{c.registrado.nombres}</b> {c.registrado.telefono ? `(…${c.registrado.telefono.slice(-4)})` : ''}{c.registrado.club ? ` · hincha de ${c.registrado.club}` : ''}</span> : <span className="text-orange-300">⚠ {c.boleto} no está registrado en la web. Puedes publicarlo igual: el dueño del boleto físico lo reclama.</span>}</span>}
                {c && !c.yaGano && !c.reservado && <button className={btn + ' bg-yellow-500 text-black'} onClick={() => publicar(p)}>📣 Publicar ganador</button>}
              </div>
            )}
          </div>)
        })}
      </section>)
    })}
  </div>)
}
