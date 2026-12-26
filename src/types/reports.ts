//src/types/reports.ts
export type ReportType = 
    | "general"
    | "service"
    | "attention_time"
    | "period";
export type GroupBy =
    | "day"
    | "week"
    | "month"
    | "year";
export type GeneralRow = {
    status: string;
    label: string;
    count: number;
    percentage: number;
};
export type ServiceRow = {
    service_id: number;
    service_name: string;
    count: number;
};
export type AttentionTimeRow = {
    item_id: number;
    item_name: string;
    assigned_at: string;
    resolved_at: string;
    cancelled_at?: string | null;
    duration_minutes: number;
};
export type PeriodRow = {
    period: string;
    label: string;
    count: number;
};
export type ReportResponse = {
    type: ReportType;
    total: number;
    data:
        | GeneralRow[]
        | ServiceRow[]
        | AttentionTimeRow[]
        | PeriodRow[];
    average_minutes?: number;
    group_by?: GroupBy;
};
export type ReportCategory = {
    id: number;
    name: string;
    slug: string;
};
export type ReportService = {
    id: number;
    name: string;
    categories: string[];
};
export type ReportOptions = {
    categories: ReportCategory[];
    services: ReportService[];
};
export type PDFChartImage = {
    dataUrl: string;
    width: number;
    height: number;
};