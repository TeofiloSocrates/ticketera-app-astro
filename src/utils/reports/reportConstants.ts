import type { GroupBy } from "@/types/reports";

export const statusColors: Record<string, string> = {
    pending: "#ede513",
    assigned: "#9810fa",
    in_progress: "#1b2efa",
    resolved: "#2efa1b",
    closed: "#8a8a8a",
    cancelled: "#e80e0e",
};
export const groupLabels: Record<GroupBy, string> = {
    day: "Día",
    week: "Semana",
    month: "Mes",
    year: "Año",
};

export const reportTitles = {
    general: "Reporte General",
    service: "Reporte por Servicio",
    attention_time: "Reporte por Tiempos de Atención",
    period: "Reporte de Items por Periodo",
} as const;