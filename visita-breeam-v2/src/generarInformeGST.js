import ExcelJS from 'exceljs';

/** Genera la hoja VISITA MÓVIL sobre la plantilla que el usuario selecciona.
 * Una foto visualmente ajustada a H (FOTO 1) y otra a I (FOTO 2).
 * ExcelJS inserta imágenes ancladas a celdas, no objetos nativos «imagen en celda».
 */
export async function generarInformeGST({ plantilla, meta = {}, registros = {} }) {
  if (!plantilla || !/\.xlsx$/i.test(plantilla.name)) {
    throw new Error('Selecciona la plantilla GST en formato .xlsx.');
  }
  const libro = new ExcelJS.Workbook();
  await libro.xlsx.load(await plantilla.arrayBuffer());
  const hoja = libro.getWorksheet('VISITA MÓVIL');
  if (!hoja) throw new Error('La plantilla no contiene la hoja VISITA MÓVIL.');

  // Cabecera real de la plantilla adjunta.
  if (meta.informe) hoja.getCell('B4').value = String(meta.informe);
  if (meta.constructora) hoja.getCell('F4').value = String(meta.constructora);
  if (meta.responsable) hoja.getCell('I4').value = String(meta.responsable);
  if (meta.fase) hoja.getCell('B5').value = String(meta.fase);
  if (meta.fecha) hoja.getCell('F5').value = new Date(`${meta.fecha}T12:00:00`);
  if (meta.obra) hoja.getCell('I5').value = String(meta.obra);

  // Las claves están en L8:L52. No depender de números de fila fijos.
  const porClave = new Map();
  for (let fila = 8; fila <= 52; fila++) {
    const clave = String(hoja.getCell(`L${fila}`).value || hoja.getCell(`B${fila}`).value || '').trim().toUpperCase();
    if (clave) porClave.set(clave, fila);
  }

  let criteriosCompletados = 0;
  let fotosInsertadas = 0;
  const pendientes = [];
  for (const [ref, registro] of Object.entries(registros)) {
    if (!registro) continue;
    const fila = porClave.get(ref.trim().toUpperCase());
    if (!fila) { pendientes.push(ref); continue; }

    const tieneDatos = Boolean(registro.implantada || registro.mantenimiento || registro.comentario || registro.estado || registro.fotos?.length);
    if (!tieneDatos) continue;
    criteriosCompletados++;
    hoja.getCell(`E${fila}`).value = registro.implantada || '';
    hoja.getCell(`F${fila}`).value = registro.mantenimiento || '';
    const extra = [registro.responsable && `Responsable: ${registro.responsable}`, registro.plazo && `Plazo: ${registro.plazo}`].filter(Boolean).join('\n');
    hoja.getCell(`G${fila}`).value = [registro.comentario || '', extra].filter(Boolean).join('\n');
    hoja.getCell(`K${fila}`).value = registro.estado || '';
    hoja.getCell(`J${fila}`).value = registro.estado === 'PENDIENTE FOTO' ? 'SI' : (registro.fotos?.length ? 'NO' : '');

    const fotos = (registro.fotos || []).slice(0, 2);
    if (fotos.length) hoja.getRow(fila).height = Math.max(hoja.getRow(fila).height || 15, 96);
    for (let indice = 0; indice < fotos.length; indice++) {
      const dataUrl = fotos[indice]?.data;
      if (typeof dataUrl !== 'string' || !dataUrl.startsWith('data:image/')) continue;
      const [cabecera, base64] = dataUrl.split(',');
      if (!base64) continue;
      const extension = cabecera.includes('png') ? 'png' : 'jpeg';
      const id = libro.addImage({ base64, extension });
      // Columna H = índice 7; columna I = índice 8. Fila de Excel 1-based.
      const columna = 7 + indice;
      hoja.addImage(id, {
        tl: { col: columna + 0.08, row: fila - 1 + 0.06 },
        br: { col: columna + 0.92, row: fila - 1 + 0.94 },
        editAs: 'oneCell'
      });
      fotosInsertadas++;
    }
  }

  const bytes = await libro.xlsx.writeBuffer();
  const obra = String(meta.obra || 'OBRA').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-zA-Z0-9_-]/g, '_');
  const fecha = meta.fecha || new Date().toISOString().slice(0, 10);
  const nombre = `GST03-RSD01-USE02_${obra}_${fecha}_VISITA_MOVIL.xlsx`;
  const url = URL.createObjectURL(new Blob([bytes], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
  const enlace = document.createElement('a');
  enlace.href = url;
  enlace.download = nombre;
  document.body.appendChild(enlace);
  enlace.click();
  enlace.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
  return { nombre, criteriosCompletados, fotosInsertadas, pendientes };
}
