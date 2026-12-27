import { exportMultiSheetExcel, buildTimestamp } from "./exportUtils";
import { escapeCsvField } from "./csvSafety";
import {
  formatMinutesToHours,
  minutesToDecimalHours,
  type EmployeeLaborSummary,
  type LaborAttendanceRecord,
} from "./laborEngineAr";
import { format } from "date-fns";
import { DEFAULT_TIMEZONE, toOrgDateKey } from "./attendanceTime";

export interface NamedLaborSummary {
  summary: EmployeeLaborSummary;
  fullName: string;
  email?: string;
}

export const KIT_EQUIPO_WHATSAPP_TEMPLATE = `Hola equipo, ¿cómo están? A partir de [FECHA] dejamos la planilla de papel y empezamos a registrar entrada y salida con Nomia (una app en el celu).

3 cosas importantes para que se queden tranquilos:
1. NO los rastrea: no pide micrófono ni ubicación en segundo plano. Si el local usa cartel QR, solo valida el punto 1 segundo en el momento exacto que fichás.
2. Es súper rápido: abrir, escanear y listo en 3 segundos. Si un día no tenés datos o batería, fichás desde la tablet del local o queda guardado hasta que vuelva la señal.
3. Les sirve a ustedes: desde la misma app ven sus horas y extras del mes al día, bajan sus recibos de sueldo, piden vacaciones y suben certificados médicos sin andar con papeles.

Hoy en el cambio de turno lo probamos juntos en 2 minutos. Cualquier duda me avisan.`;

function escapeHtml(text: string): string {
  return text.replace(/[&<>"']/g, (char) => {
    const map: Record<string, string> = {
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#039;",
    };
    return map[char] ?? char;
  });
}

function formatArtTime(iso: string): string {
  return new Intl.DateTimeFormat("es-AR", {
    timeZone: DEFAULT_TIMEZONE,
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(new Date(iso));
}

function formatEventLabel(type: string): string {
  switch (type) {
    case "entrada":
      return "Entrada";
    case "pausa_inicio":
      return "Inicio Pausa";
    case "pausa_fin":
      return "Fin Pausa";
    case "salida":
      return "Salida";
    default:
      return type;
  }
}

export function exportBejermanExcel(
  items: NamedLaborSummary[],
  detailRecords: LaborAttendanceRecord[],
  profileNames: ReadonlyMap<string, string>,
  locationNames: ReadonlyMap<string, string>,
  periodLabel: string
): void {
  const safePeriod = periodLabel.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "");
  const bejermanHeaders = [
    "Legajo / Usuario",
    "Empleado",
    "Codigo Concepto",
    "Concepto",
    "Cantidad (Horas)",
    "Periodo",
  ];
  const bejermanRows: (string | number)[][] = [];

  for (const item of items) {
    const empName = escapeCsvField(item.fullName);
    const legajo = escapeCsvField(item.email || item.summary.userId.slice(0, 8));
    const concepts: { code: string; label: string; minutes: number }[] = [
      { code: "0100", label: "Horas Normales", minutes: item.summary.regularMinutes },
      { code: "0201", label: "Horas Extras 50%", minutes: item.summary.overtime50Minutes },
      { code: "0202", label: "Horas Extras 100%", minutes: item.summary.overtime100Minutes },
      { code: "0205", label: "Horas Nocturnas", minutes: item.summary.nightMinutes },
      { code: "0206", label: "Recargo Nocturno Art 200 LCT", minutes: item.summary.nightBonusMinutes },
    ];
    for (const c of concepts) {
      if (c.minutes > 0 || c.code === "0100") {
        bejermanRows.push([
          legajo,
          empName,
          c.code,
          c.label,
          minutesToDecimalHours(c.minutes),
          periodLabel,
        ]);
      }
    }
  }

  const summaryHeaders = [
    "Empleado",
    "Días trabajados",
    "Hs Normales",
    "Hs Extras 50%",
    "Hs Extras 100%",
    "Hs Nocturnas",
    "Recargo Nocturno (min)",
    "Pausas (min)",
    "Alertas Descanso <12h",
  ];
  const summaryRows: (string | number)[][] = items.map(({ fullName, summary }) => [
    escapeCsvField(fullName),
    summary.daysWorked,
    minutesToDecimalHours(summary.regularMinutes),
    minutesToDecimalHours(summary.overtime50Minutes),
    minutesToDecimalHours(summary.overtime100Minutes),
    minutesToDecimalHours(summary.nightMinutes),
    summary.nightBonusMinutes,
    summary.pauseMinutes,
    summary.restViolations.length,
  ]);

  const detailHeaders = ["Fecha (ART)", "Hora (ART)", "Empleado", "Evento", "Sucursal", "Verificación"];
  const sortedDetail = [...detailRecords].sort(
    (a, b) => new Date(a.recorded_at).getTime() - new Date(b.recorded_at).getTime()
  );
  const detailRows: (string | number)[][] = sortedDetail.map((r) => [
    toOrgDateKey(r.recorded_at, DEFAULT_TIMEZONE),
    formatArtTime(r.recorded_at),
    escapeCsvField(profileNames.get(r.user_id) || r.user_id.slice(0, 8)),
    formatEventLabel(r.record_type),
    escapeCsvField((r.location_id && locationNames.get(r.location_id)) || r.location_name || "—"),
    r.verification_status === "flagged"
      ? "Con alerta (pendiente)"
      : r.verification_status === "approved"
        ? "Aprobada"
        : r.verification_status === "rejected"
          ? "Rechazada"
          : "Verificada",
  ]);

  exportMultiSheetExcel(
    [
      { name: "Bejerman_Conceptos", headers: bejermanHeaders, rows: bejermanRows },
      { name: "Resumen_LCT", headers: summaryHeaders, rows: summaryRows },
      { name: "Detalle_Fichadas", headers: detailHeaders, rows: detailRows },
    ],
    `liquidacion_lct_bejerman_${safePeriod}_${buildTimestamp()}.xlsx`
  );
}

function openPrintWindow(title: string, bodyHtml: string): boolean {
  const popup = window.open("", "_blank", "width=900,height=700");
  if (!popup) return false;

  popup.document.write(`<!doctype html>
<html lang="es">
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(title)}</title>
  <style>
    body { font-family: Arial, Helvetica, sans-serif; color: #111827; margin: 24px; line-height: 1.4; }
    h1 { font-size: 20px; margin: 0 0 4px; }
    h2 { font-size: 15px; margin: 18px 0 8px; border-bottom: 1px solid #d1d5db; padding-bottom: 4px; }
    p, li { font-size: 12px; }
    .meta { font-size: 12px; color: #4b5563; margin-bottom: 16px; }
    table { width: 100%; border-collapse: collapse; margin-top: 8px; font-size: 11px; }
    th, td { border: 1px solid #d1d5db; padding: 6px 8px; text-align: left; }
    th { background: #f3f4f6; font-weight: 700; }
    .num { text-align: right; font-family: monospace; }
    .page-break { page-break-after: always; margin-bottom: 32px; }
    .signatures { display: flex; justify-content: space-between; gap: 32px; margin-top: 40px; }
    .sig-box { flex: 1; border-top: 1px solid #111827; padding-top: 6px; font-size: 11px; }
    .badge { display: inline-block; padding: 2px 6px; background: #fef3c7; border: 1px solid #f59e0b; border-radius: 4px; font-size: 10px; }
    @media print { .no-print { display: none; } body { margin: 12mm; } }
  </style>
</head>
<body>
  <div class="no-print" style="margin-bottom:16px;text-align:right;">
    <button onclick="window.print()" style="padding:8px 16px;font-weight:700;cursor:pointer;">Imprimir / Guardar PDF</button>
  </div>
  ${bodyHtml}
</body>
</html>`);
  popup.document.close();
  return true;
}

export function openPrintableMonthlySheet(params: {
  organizationName: string;
  cuit?: string;
  periodLabel: string;
  items: NamedLaborSummary[];
}): boolean {
  const org = escapeHtml(params.organizationName || "Organización");
  const cuit = escapeHtml(params.cuit?.trim() || "—");
  const period = escapeHtml(params.periodLabel);
  const generatedAt = format(new Date(), "dd/MM/yyyy HH:mm");

  const pages = params.items.map((item, idx) => {
    const rows = item.summary.daily
      .map(
        (d) => `<tr>
          <td>${escapeHtml(d.dateKey)}${d.isHolidayOrSunday ? ' <span class="badge">Fer/Dom</span>' : ""}</td>
          <td class="num">${d.firstEntryAt ? escapeHtml(formatArtTime(d.firstEntryAt)) : "—"}</td>
          <td class="num">${d.lastExitAt ? escapeHtml(formatArtTime(d.lastExitAt)) : "—"}</td>
          <td class="num">${d.pauseMinutes}m</td>
          <td class="num">${escapeHtml(formatMinutesToHours(d.regularMinutes))}</td>
          <td class="num">${escapeHtml(formatMinutesToHours(d.overtime50Minutes))}</td>
          <td class="num">${escapeHtml(formatMinutesToHours(d.overtime100Minutes))}</td>
          <td class="num">${escapeHtml(formatMinutesToHours(d.nightMinutes))}</td>
        </tr>`
      )
      .join("");

    const isLast = idx === params.items.length - 1;
    return `<section class="${isLast ? "" : "page-break"}">
      <h1>Planilla Mensual de Control Horario (LCT)</h1>
      <div class="meta">
        <strong>Empleador:</strong> ${org} · <strong>CUIT:</strong> ${cuit}<br/>
        <strong>Empleado:</strong> ${escapeHtml(item.fullName)} · <strong>Período:</strong> ${period}<br/>
        <strong>Generado:</strong> ${escapeHtml(generatedAt)} (Hora Argentina)
      </div>
      <table>
        <thead>
          <tr>
            <th>Fecha</th>
            <th class="num">Entrada</th>
            <th class="num">Salida</th>
            <th class="num">Pausa</th>
            <th class="num">Normales</th>
            <th class="num">Extras 50%</th>
            <th class="num">Extras 100%</th>
            <th class="num">Nocturnas</th>
          </tr>
        </thead>
        <tbody>
          ${rows || '<tr><td colspan="8">Sin registros en el período</td></tr>'}
        </tbody>
        <tfoot>
          <tr>
            <th colspan="4">TOTALES DEL PERÍODO (${item.summary.daysWorked} días)</th>
            <th class="num">${escapeHtml(formatMinutesToHours(item.summary.regularMinutes))}</th>
            <th class="num">${escapeHtml(formatMinutesToHours(item.summary.overtime50Minutes))}</th>
            <th class="num">${escapeHtml(formatMinutesToHours(item.summary.overtime100Minutes))}</th>
            <th class="num">${escapeHtml(formatMinutesToHours(item.summary.nightMinutes))}</th>
          </tr>
        </tfoot>
      </table>
      ${
        item.summary.restViolations.length > 0
          ? `<p><strong>Observaciones de descanso inter-jornada (&lt;12h):</strong> ${item.summary.restViolations.length} evento(s) registrado(s).</p>`
          : ""
      }
      <div class="signatures">
        <div class="sig-box">Firma del Empleado<br/>Aclaración / DNI:</div>
        <div class="sig-box">Firma del Empleador / Responsable<br/>Cargo:</div>
      </div>
    </section>`;
  });

  return openPrintWindow(`Planilla Horaria ${params.periodLabel}`, pages.join(""));
}

export function openPrintableCircularArt71(params: {
  organizationName: string;
  cuit?: string;
  address?: string;
  effectiveDate?: string;
}): boolean {
  const org = escapeHtml(params.organizationName || "[RAZÓN SOCIAL]");
  const cuit = escapeHtml(params.cuit?.trim() || "[XX-XXXXXXXX-X]");
  const address = escapeHtml(params.address?.trim() || "[DIRECCIÓN / SUCURSAL]");
  const effectiveDate = escapeHtml(params.effectiveDate?.trim() || format(new Date(), "dd/MM/yyyy"));

  const body = `
    <h1>COMUNICACIÓN INTERNA — SISTEMA DIGITAL DE CONTROL DE ASISTENCIA</h1>
    <div class="meta">
      <strong>Razón Social:</strong> ${org} · <strong>CUIT:</strong> ${cuit}<br/>
      <strong>Domicilio / Sucursal:</strong> ${address} · <strong>Vigencia:</strong> ${effectiveDate}
    </div>
    <h2>1. Objeto y Marco Legal (Art. 71 LCT)</h2>
    <p>Se informa al personal que, en el marco de las facultades de organización y control previstas en la <strong>Ley de Contrato de Trabajo (Arts. 64, 65 y 71)</strong> y la <strong>Ley 11.544</strong>, el registro diario de ingreso, pausas (en turnos partidos) y egreso se realizará mediante la plataforma digital <strong>Nomia</strong> (escaneo de código QR en sucursal y terminal de respaldo en el local ante falta de batería o conectividad).</p>
    <h2>2. Privacidad y Protección de Datos Personales (Ley 25.326)</h2>
    <p>Los datos recolectados (identificador de empleado, marca de tiempo, sucursal y —únicamente en sucursales configuradas en modo Cartel QR impreso— geolocalización puntual al momento exacto del escaneo y fotografía de verificación) se utilizarán exclusivamente para registración laboral, liquidación de haberes y auditoría interna.</p>
    <ul>
      <li>La aplicación <strong>NO realiza rastreo GPS continuo en segundo plano</strong>.</li>
      <li>La aplicación <strong>NO solicita ni utiliza el micrófono</strong> en ningún momento.</li>
      <li>Si el GPS o la señal fallan, la fichada <strong>no se bloquea</strong> y se registra para visado del encargado.</li>
      <li>El trabajador tiene acceso permanente a su propio historial de horas, recibos, ausencias y vacaciones.</li>
    </ul>
    <h2>3. Derechos de Acceso y Rectificación</h2>
    <p>Conforme la Ley 25.326, el trabajador podrá acceder a sus registros y solicitar correcciones ante errores de marcación. Toda modificación manual realizada por el empleador queda auditada con fecha, autor y motivo.</p>
    <p style="color:#6b7280;font-size:10px;"><em>Modelo informativo orientativo. Se recomienda validarlo con su contador o asesor legal antes de su distribución.</em></p>
    <div class="signatures">
      <div class="sig-box">Firma del Empleado<br/>Aclaración / DNI / Fecha:</div>
      <div class="sig-box">Firma del Empleador<br/>Cargo / Fecha:</div>
    </div>
  `;

  return openPrintWindow(`Circular Art 71 LCT - ${params.organizationName}`, body);
}
