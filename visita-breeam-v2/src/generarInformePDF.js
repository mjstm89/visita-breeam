import { jsPDF } from 'jspdf';
import descripciones from './criteriosExtendidosGST.json';

// Informe A4 con paginación dinámica: conserva textos largos y evidencias.
const W = 210;
const TOP = 21;
const BOTTOM = 278;
const LEFT = 16;
const RIGHT = 194;
const WIDTH = RIGHT - LEFT;
const GREEN = [35, 89, 83];
const LIGHT = [234, 243, 240];
const DARK = [30, 48, 46];
const MUTED = [100, 112, 110];
const str = v => String(v ?? '').trim();
const mmPerPt = 25.4 / 72;

function textLines(pdf, value, width, size = 8) {
  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(size);
  return pdf.splitTextToSize(str(value) || 'Sin registrar', width);
}
function textHeight(lines, size = 8, factor = 1.25) {
  return Math.max(1, lines.length) * size * mmPerPt * factor;
}
function text(pdf, lines, x, y, size = 8, color = DARK, bold = false, factor = 1.25) {
  pdf.setFont('helvetica', bold ? 'bold' : 'normal');
  pdf.setFontSize(size);
  pdf.setTextColor(...color);
  pdf.text(lines, x, y, { lineHeightFactor: factor });
  return y + textHeight(lines, size, factor);
}
function title(pdf, s, x, y, size = 9) {
  return text(pdf, [s], x, y, size, GREEN, true);
}
function pageHeader(pdf, heading) {
  pdf.setFillColor(...GREEN);
  pdf.rect(0, 0, W, 15, 'F');
  pdf.setTextColor(255, 255, 255);
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(9);
  pdf.text(heading, 15, 9.5);
}
function addPage(pdf, heading) {
  pdf.addPage();
  pageHeader(pdf, heading);
  return TOP;
}
function finishPages(pdf) {
  const count = pdf.getNumberOfPages();
  for (let i = 1; i <= count; i++) {
    pdf.setPage(i);
    pdf.setDrawColor(218, 230, 225);
    pdf.line(15, 284, 195, 284);
    text(pdf, ['Seguimiento ambiental de obra | GST 03 · RSD 01 · USE 02'], 15, 290, 7, MUTED);
    pdf.setTextColor(...MUTED);
    pdf.setFontSize(7);
    pdf.text(`${i} / ${count}`, 194, 290, { align: 'right' });
  }
}
function photoBox(pdf, photo, x, y, width, height, caption) {
  pdf.setDrawColor(200, 215, 211);
  pdf.setFillColor(248, 250, 249);
  pdf.rect(x, y, width, height, 'FD');
  if (typeof photo?.data === 'string' && /^data:image\//.test(photo.data)) {
    try {
      const format = photo.data.startsWith('data:image/png') ? 'PNG' : 'JPEG';
      const info = pdf.getImageProperties(photo.data);
      const scale = Math.min((width - 2) / info.width, (height - 2) / info.height);
      const iw = info.width * scale;
      const ih = info.height * scale;
      pdf.addImage(photo.data, format, x + (width - iw) / 2, y + (height - ih) / 2, iw, ih);
    } catch (err) {
      text(pdf, ['Imagen no disponible'], x + 4, y + height / 2, 7, MUTED);
    }
  } else {
    text(pdf, ['Sin fotografía'], x + 4, y + height / 2, 7, MUTED);
  }
  text(pdf, [caption], x + 2, y + height + 4, 6.5, MUTED);
}
function writeFlow(pdf, value, state, options = {}) {
  const { size = 7.6, leading = 1.23, indent = 0, label = null } = options;
  const lines = textLines(pdf, value, WIDTH - indent, size);
  const step = size * mmPerPt * leading;
  if (label) {
    if (state.y + 8 > BOTTOM) state.y = addPage(pdf, state.heading);
    state.y = title(pdf, label, LEFT, state.y, 7.5) + 1;
  }
  let at = 0;
  while (at < lines.length) {
    let capacity = Math.floor((BOTTOM - state.y - 1) / step);
    if (capacity < 1) {
      state.y = addPage(pdf, state.heading);
      capacity = Math.floor((BOTTOM - state.y - 1) / step);
    }
    const part = lines.slice(at, at + capacity);
    state.y = text(pdf, part, LEFT + indent, state.y, size, DARK, false, leading) + 0.6;
    at += part.length;
  }
  state.y += 2;
}
function ficha(pdf, item, record, state, index) {
  const { grupo, ref, criterio } = item;
  const description = descripciones[ref] || criterio;
  const observations = [
    record.comentario || 'Sin observaciones registradas.',
    record.responsable && `Responsable: ${record.responsable}`,
    record.plazo && `Plazo: ${record.plazo}`
  ].filter(Boolean).join('\n');
  const descriptionLines = textLines(pdf, description, WIDTH - 2, 7.2);
  const observationLines = textLines(pdf, observations, WIDTH - 2, 7.2);
  const photoHeight = 45;
  const descriptionH = textHeight(descriptionLines, 7.2, 1.22);
  const observationH = textHeight(observationLines, 7.2, 1.22);
  const estimated = 15 + descriptionH + 16 + observationH + photoHeight + 13;
  // Dos fichas en una página cuando ambas caben. Si no, nueva página.
  if (state.y + estimated > BOTTOM && state.y > TOP + 1) {
    state.y = addPage(pdf, state.heading);
  }
  if (state.y + 15 > BOTTOM) state.y = addPage(pdf, state.heading);
  pdf.setFillColor(...LIGHT);
  pdf.rect(LEFT - 1, state.y - 4, WIDTH + 2, 11, 'F');
  title(pdf, `${grupo} | ${ref}`, LEFT + 2, state.y + 2, 8.4);
  text(pdf, textLines(pdf, criterio, 128, 8.1).slice(0, 1), LEFT + 48, state.y + 2, 8.1, DARK, true);
  state.y += 12;
  writeFlow(pdf, description, state, { size: 7.2, leading: 1.22 });
  const status = `Implantación: ${record.implantada || 'Sin evaluar'}     Mantenimiento: ${record.mantenimiento || 'Sin evaluar'}     Estado: ${record.estado || 'Pendiente'}`;
  writeFlow(pdf, status, state, { size: 7.4, leading: 1.2 });
  writeFlow(pdf, observations, state, { size: 7.2, leading: 1.22, label: 'OBSERVACIONES / ACCIONES' });
  // Si el texto se extiende a una página nueva, las fotos van después del texto,
  // nunca encima ni cortadas por un salto de página.
  if (state.y + photoHeight + 11 > BOTTOM) state.y = addPage(pdf, state.heading);
  const photos = record.fotos || [];
  const caption = n => {
    const p = photos[n];
    const date = p?.fechaOriginal ? ` · ${p.fechaOriginal}` : '';
    return `${ref} · FOTO ${n + 1}${date}`;
  };
  photoBox(pdf, photos[0], LEFT, state.y, 87, photoHeight, caption(0));
  photoBox(pdf, photos[1], 107, state.y, 87, photoHeight, caption(1));
  state.y += photoHeight + 13;
}

export async function generarInformePDF({ meta = {}, registros = {}, criterios = [] }) {
  if (criterios.length !== 45) throw new Error(`Se esperaban 45 criterios; se recibieron ${criterios.length}.`);
  const pdf = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4', compress: true });
  const stats = { conformes: 0, observaciones: 0, noConformes: 0, noAplica: 0, pendientes: 0, fotos: 0, revisados: 0 };
  for (const c of criterios) {
    const r = registros[c.ref] || {};
    const e = str(r.estado).toUpperCase();
    if (e === 'CONFORME') stats.conformes++;
    else if (e === 'OBSERVACIÓN') stats.observaciones++;
    else if (e === 'NO CONFORME') stats.noConformes++;
    else if (e === 'N/A') stats.noAplica++;
    else stats.pendientes++;
    if (r.revisado === true) stats.revisados++;
    stats.fotos += (r.fotos || []).length;
  }
  const completo = stats.revisados === 45 && stats.pendientes === 0 && Boolean(meta.obra && meta.fecha && meta.informe);
  pageHeader(pdf, 'INFORME DE SEGUIMIENTO AMBIENTAL EN OBRA');
  title(pdf, 'BREEAM ES Vivienda · GST 03 / RSD 01 / USE 02', LEFT, 31, 12);
  title(pdf, completo ? 'INFORME COMPLETO' : 'BORRADOR · REVISIÓN PENDIENTE', LEFT, 42, 9);
  let y = 59;
  for (const [k, v] of [['Obra', meta.obra], ['Fecha', meta.fecha], ['Nº de informe', meta.informe], ['Constructora', meta.constructora], ['Responsable', meta.responsable], ['Fase', meta.fase]]) {
    title(pdf, k, LEFT, y, 8);
    text(pdf, textLines(pdf, v || 'Pendiente', 116, 9), 71, y, 9);
    y += 14;
  }
  y = addPage(pdf, 'RESUMEN EJECUTIVO');
  title(pdf, 'Resultados de los 45 criterios', LEFT, y + 9, 12);
  y += 26;
  for (const [k, v] of [['Conformes', stats.conformes], ['Con observaciones', stats.observaciones], ['No conformes', stats.noConformes], ['No aplica', stats.noAplica], ['Pendientes / sin evaluar', stats.pendientes], ['Revisados este mes', stats.revisados], ['Fotografías incorporadas', stats.fotos]]) {
    title(pdf, k, LEFT, y, 8);
    text(pdf, [String(v)], 162, y, 9);
    pdf.setDrawColor(218, 230, 225);
    pdf.line(LEFT, y + 4, RIGHT, y + 4);
    y += 14;
  }
  y += 5;
  title(pdf, 'INCIDENCIAS Y ACCIONES CORRECTIVAS', LEFT, y, 9);
  const incidents = criterios.filter(c => ['NO CONFORME', 'OBSERVACIÓN', 'PENDIENTE FOTO'].includes(str(registros[c.ref]?.estado).toUpperCase()));
  const summary = { y: y + 8, heading: 'RESUMEN DE INCIDENCIAS' };
  if (!incidents.length) writeFlow(pdf, 'No hay incidencias registradas.', summary);
  for (const c of incidents) {
    const r = registros[c.ref] || {};
    writeFlow(pdf, `${c.ref} · ${r.estado}: ${r.comentario || 'Sin comentario'}`, summary, { size: 7.2 });
  }
  const state = { y: TOP, heading: 'FICHAS DE INSPECCIÓN · 45 CRITERIOS' };
  addPage(pdf, state.heading);
  for (let i = 0; i < criterios.length; i++) {
    ficha(pdf, criterios[i], registros[criterios[i].ref] || {}, state, i);
  }
  const closeY = addPage(pdf, 'CIERRE Y VALIDACIÓN');
  title(pdf, 'CONCLUSIONES', LEFT, closeY + 9, 12);
  const conclusion = completo
    ? 'Los 45 criterios se han revisado. Comprobar las acciones correctivas y validar el documento antes de emitirlo.'
    : `Borrador: ${45 - stats.revisados} criterios sin confirmar en esta visita y ${stats.pendientes} sin valoración de estado.`;
  text(pdf, textLines(pdf, conclusion, WIDTH, 9), LEFT, closeY + 23, 9);
  title(pdf, 'Responsable de validación:', LEFT, 83);
  title(pdf, 'Fecha de emisión:', LEFT, 106);
  finishPages(pdf);
  const obra = str(meta.obra || 'OBRA').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-zA-Z0-9_-]/g, '_');
  const nombre = `GST03-RSD01-USE02_${obra}_${meta.fecha || 'sin_fecha'}_${completo ? 'INFORME' : 'BORRADOR'}.pdf`;
  pdf.save(nombre);
  return { nombre, paginas: pdf.getNumberOfPages(), ...stats, completo };
}
