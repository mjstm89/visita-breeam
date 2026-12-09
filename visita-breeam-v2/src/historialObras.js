// Gestión local de obras y visitas mensuales BREEAM. Sin servidor.
// Los registros incluyen fotos y se almacenan en IndexedDB.
const DB_NAME = 'breeam-visitas-v1';
const STORE = 'visitas';
const PROJECTS = 'obras';

function dbOpen() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(PROJECTS)) db.createObjectStore(PROJECTS, { keyPath: 'id' });
      if (!db.objectStoreNames.contains(STORE)) {
        const s = db.createObjectStore(STORE, { keyPath: 'id' });
        s.createIndex('obraId', 'obraId', { unique: false });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}
async function operate(store, mode, action) {
  const db = await dbOpen();
  try {
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(store, mode);
      const req = action(tx.objectStore(store));
      let result;
      req.onsuccess = () => { result = req.result; };
      req.onerror = () => reject(req.error);
      tx.oncomplete = () => resolve(result);
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error || new Error('Transacción cancelada'));
    });
  } finally { db.close(); }
}
const uid = () => crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
const copy = obj => structuredClone(obj);
export const listarObras = () => operate(PROJECTS, 'readonly', s => s.getAll());
export const listarVisitas = async obraId => (await operate(STORE, 'readonly', s => s.getAll()))
  .filter(v => v.obraId === obraId).sort((a,b) => b.fecha.localeCompare(a.fecha));
export const obtenerVisita = id => operate(STORE, 'readonly', s => s.get(id));
export async function crearObra(nombre, constructora = '') {
  if (!nombre?.trim()) throw new Error('Indica el nombre de la obra.');
  const obra = { id: uid(), nombre: nombre.trim(), constructora: constructora.trim(), creada: new Date().toISOString() };
  await operate(PROJECTS, 'readwrite', s => s.add(obra));
  return obra;
}
export async function nuevaVisita({ obra, fecha, informe, anterior = null }) {
  if (!obra?.id || !fecha) throw new Error('Selecciona una obra y fecha.');
  const visitas = await listarVisitas(obra.id);
  if (visitas.some(v => v.fecha === fecha)) throw new Error('Ya existe una visita para esa obra y fecha. Ábrela para continuar.');
  const meta = anterior ? { ...copy(anterior.meta), obra: obra.nombre, constructora: obra.constructora || anterior.meta.constructora, fecha, informe: informe || '' }
    : { obra: obra.nombre, constructora: obra.constructora || '', fecha, informe: informe || '', responsable: '', fase: '' };
  const registros = anterior ? copy(anterior.registros) : {};
  if (anterior) {
    for (const registro of Object.values(registros)) {
      registro.revisado = false;
      registro.estadoAnterior = registro.estado || '';
      registro.fotos = (registro.fotos || []).map(f => ({ ...f, origenVisita: f.origenVisita || anterior.id, fechaOriginal: f.fechaOriginal || anterior.fecha }));
    }
  }
  const visita = { id: uid(), obraId: obra.id, fecha, meta, registros, origen: anterior?.id || null, estado: 'en curso', creada: new Date().toISOString(), actualizada: new Date().toISOString() };
  await operate(STORE, 'readwrite', s => s.add(visita));
  return visita;
}
export async function guardarVisita(visita) {
  if (!visita?.id || !visita?.obraId) throw new Error('Visita inválida.');
  const guardada = { ...copy(visita), actualizada: new Date().toISOString() };
  await operate(STORE, 'readwrite', s => s.put(guardada));
  return guardada;
}
export async function finalizarVisita(visita) {
  return guardarVisita({ ...visita, estado: 'finalizada' });
}
export async function exportarHistorial() {
  const datos = { formato: 'breeam-historial-v1', exportado: new Date().toISOString(), obras: await listarObras(), visitas: await operate(STORE, 'readonly', s => s.getAll()) };
  const blob = new Blob([JSON.stringify(datos)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a'); a.href = url; a.download = `BREEAM_HISTORIAL_${new Date().toISOString().slice(0,10)}.json`;
  document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 30000);
  return { obras: datos.obras.length, visitas: datos.visitas.length };
}
export async function importarHistorial(file) {
  if (!file) throw new Error('Selecciona una copia JSON.');
  const data = JSON.parse(await file.text());
  if (data.formato !== 'breeam-historial-v1' || !Array.isArray(data.obras) || !Array.isArray(data.visitas)) throw new Error('Archivo de historial no válido.');
  // Importación aditiva: no elimina visitas locales. IDs iguales se actualizan.
  for (const obra of data.obras) await operate(PROJECTS, 'readwrite', s => s.put(obra));
  for (const visita of data.visitas) await operate(STORE, 'readwrite', s => s.put(visita));
  return { obras: data.obras.length, visitas: data.visitas.length };
}
export function migracionDisponible() {
  return Boolean(localStorage.getItem('bm') || localStorage.getItem('br'));
}
export async function migrarVisitaActual(obra, fecha = new Date().toISOString().slice(0,10)) {
  const meta = JSON.parse(localStorage.getItem('bm') || '{}');
  const registros = JSON.parse(localStorage.getItem('br') || '{}');
  const visita = await nuevaVisita({ obra, fecha: meta.fecha || fecha, informe: meta.informe || '' });
  return guardarVisita({ ...visita, meta: { ...visita.meta, ...meta, obra: obra.nombre }, registros: copy(registros) });
}
