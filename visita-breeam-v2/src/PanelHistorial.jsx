import React, { useEffect, useState } from 'react';
import { listarObras, listarVisitas, crearObra, nuevaVisita, obtenerVisita, exportarHistorial, importarHistorial, migrarVisitaActual, migracionDisponible } from './historialObras.js';

export default function PanelHistorial({ onAbrir }) {
  const [obras, setObras] = useState([]);
  const [obraId, setObraId] = useState('');
  const [visitas, setVisitas] = useState([]);
  const [nombre, setNombre] = useState('');
  const [fecha, setFecha] = useState(new Date().toISOString().slice(0,10));
  const [mensaje, setMensaje] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const actualizar = async (id = obraId) => { const todas = await listarObras(); setObras(todas); if (id) setVisitas(await listarVisitas(id)); };
  useEffect(() => { actualizar().catch(e => setMensaje(e.message)); }, []);
  const ejecutar = async fn => { setOcupado(true); try { await fn(); setMensaje('Operación completada.'); } catch(e) { setMensaje(`Error: ${e.message}`); } finally { setOcupado(false); } };
  const obra = obras.find(o => o.id === obraId);
  const abrir = async v => { const completa = await obtenerVisita(v.id); onAbrir(completa); };
  return <section className="space-y-4 rounded-2xl bg-white p-4 shadow-sm">
    <h2 className="text-xl font-bold text-teal-900">Obras e historial mensual</h2>
    <label className="block text-sm font-semibold">Seleccionar obra
      <select value={obraId} onChange={e => { setObraId(e.target.value); actualizar(e.target.value); }} className="mt-1 w-full rounded-xl border p-3">
        <option value="">Selecciona una obra</option>{obras.map(o => <option key={o.id} value={o.id}>{o.nombre}</option>)}
      </select>
    </label>
    <div className="flex flex-wrap gap-2">
      <input value={nombre} onChange={e=>setNombre(e.target.value)} placeholder="Nombre de nueva obra" className="min-w-0 flex-1 rounded-xl border p-3" />
      <button type="button" disabled={ocupado} onClick={()=>ejecutar(async()=>{const o=await crearObra(nombre);setObraId(o.id);setNombre('');await actualizar(o.id);})} className="rounded-xl bg-teal-700 px-4 py-2 text-white">Crear obra</button>
    </div>
    {obra && <>
      <label className="block text-sm font-semibold">Fecha de la nueva visita
        <input type="date" value={fecha} onChange={e=>setFecha(e.target.value)} className="mt-1 w-full rounded-xl border p-3" />
      </label>
      <div className="flex flex-wrap gap-2">
        <button type="button" disabled={ocupado} onClick={()=>ejecutar(async()=>{const v=await nuevaVisita({obra,fecha});await actualizar();onAbrir(v);})} className="rounded-xl bg-teal-700 px-4 py-3 text-white">Nueva desde cero</button>
        <button type="button" disabled={ocupado||!visitas.length} onClick={()=>ejecutar(async()=>{const anterior=await obtenerVisita(visitas[0].id);const v=await nuevaVisita({obra,fecha,anterior});await actualizar();onAbrir(v);})} className="rounded-xl bg-teal-700 px-4 py-3 text-white disabled:opacity-40">Copiar última visita</button>
        {migracionDisponible() && <button type="button" disabled={ocupado} onClick={()=>ejecutar(async()=>{const v=await migrarVisitaActual(obra,fecha);await actualizar();onAbrir(v);})} className="rounded-xl border px-4 py-3">Importar visita anterior del navegador</button>}
      </div>
      <h3 className="font-bold">Visitas archivadas</h3>
      <div className="space-y-2">{visitas.length===0&&<p className="text-sm text-slate-500">Todavía no hay visitas para esta obra.</p>}{visitas.map(v=><div key={v.id} className="flex items-center justify-between rounded-xl border p-3"><div><b>{v.fecha}</b><p className="text-xs text-slate-500">{v.estado} · {Object.values(v.registros||{}).filter(r=>r.revisado).length} revisados</p></div><button type="button" onClick={()=>ejecutar(()=>abrir(v))} className="rounded-lg bg-teal-700 px-3 py-2 text-white">Abrir</button></div>)}</div>
    </>}
    <div className="border-t pt-4"><h3 className="mb-2 font-bold">Copia de seguridad</h3><button type="button" disabled={ocupado} onClick={()=>ejecutar(exportarHistorial)} className="mr-2 rounded-xl bg-slate-700 px-4 py-3 text-white">Exportar historial JSON</button><label className="inline-block rounded-xl border px-4 py-3">Importar historial JSON<input type="file" accept=".json,application/json" className="hidden" onChange={e=>ejecutar(async()=>{await importarHistorial(e.target.files[0]);await actualizar();})}/></label><p className="mt-2 text-xs text-slate-600">Guarda las copias en un almacenamiento corporativo autorizado. No borres datos del navegador antes de exportar.</p></div>
    <p role="status" className="text-sm text-teal-800">{mensaje}</p>
  </section>;
}
