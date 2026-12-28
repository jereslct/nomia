// Textos en español para los valores que vienen de la base. Solo presentación.
const STATUS: Record<string, string> = {
  pending: "Pendiente",
  approved: "Aprobada",
  rejected: "Rechazada",
  cancelled: "Cancelada",
  verified: "Verificada",
  flagged: "Con alerta",
};

const ABSENCE_TYPE: Record<string, string> = {
  unjustified: "Sin justificar",
  justified: "Justificada",
  medical_certificate: "Certificado médico",
  birth_leave: "Licencia por nacimiento",
  other_leave: "Otra licencia",
};

const AUDIT_ACTION: Record<string, string> = {
  approve_flagged: "Alerta aprobada",
  reject_flagged: "Fichada rechazada",
  close_forgotten_exit: "Salida olvidada cerrada",
  manual_insert: "Fichada cargada a mano",
  edit_record: "Fichada corregida",
};

const FLAG_REASON: Record<string, string> = {
  sin_senal_gps: "Sin señal de GPS",
  precision_gps_baja: "GPS poco preciso",
  fuera_de_geocerca: "Fuera de la zona del local",
  sin_selfie_auditoria: "Sin selfie",
  offline_delayed_sync: "Se envió sin conexión, más tarde",
};

const MONTHS = [
  "enero", "febrero", "marzo", "abril", "mayo", "junio",
  "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre",
];

export const statusLabel = (status: string) => STATUS[status] ?? status;
export const absenceTypeLabel = (type: string) => ABSENCE_TYPE[type] ?? type;
export const auditLabel = (action: string) => AUDIT_ACTION[action] ?? action;
export const flagReasonLabel = (reason: string) => FLAG_REASON[reason] ?? reason;

/** "2027-01-04" -> "04/01/2027". Sin pasar por Date para no correr el día por huso horario. */
export function formatDate(isoDate: string): string {
  const [y, m, d] = isoDate.slice(0, 10).split("-");
  return d ? `${d}/${m}/${y}` : isoDate;
}

/** "2026-12" -> "diciembre 2026". */
export function formatMonth(yearMonth: string): string {
  const [y, m] = yearMonth.split("-");
  return `${MONTHS[Number(m) - 1] ?? m} ${y}`;
}
