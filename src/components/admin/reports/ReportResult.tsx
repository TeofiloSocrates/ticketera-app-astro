//src/componentes/admin/reports/ReportResult.tsx
import { useState } from "react";
import type {AttentionTimeRow, GeneralRow, PeriodRow, ReportOptions, ReportResponse, ServiceRow} from "@/types/reports"
import {generateReportPDF} from "@/utils/reports/reportPDF";
import {formatDuration} from "@/utils/reports/reportHelpers";
import { AttentionTimeChart, GeneralChart, PeriodChart, ServiceChart } from "./ReportCharts";
import { DocumentArrowDownIcon } from "@heroicons/react/24/outline";
type ReportResultProps = {
    report: ReportResponse;
    showChart: boolean;
    from: string;
    to: string;
    category: string;
    service: string;
    priority: string;
    options: ReportOptions | null;
};
//Resultado del reporte
export default function ReportResult({report, showChart, from, to, category, service, priority, options,}: ReportResultProps) {
    const [generatingPDF, setGeneratingPDF] = useState(false);
    const [pdfError, setPdfError] = useState("");
    const hasData = report.data.length > 0;
    const handleGeneratePDF = async () => {
        if (!hasData || generatingPDF) {
            return;
        }
        setPdfError("");
        setGeneratingPDF(true);
        try {
            await generateReportPDF(report, from, to, category, service, priority, options);
        } catch (err) {
            console.error("Error al generar PDF:", err);
            setPdfError(err instanceof Error ? err.message : "No se pudo generar el PDF");
        } finally {
            setGeneratingPDF(false);
        }
    };
    return (
        <div className="mt-6 space-y-6">
            {/*Resumen y PDF - Total*/}
            <div className="flex flex-col gap-4 rounded-lg bg-orange-50 p-5 ring-1 ring-orange-100 sm:items-center sm:justify-between">
                <div>
                    <p className="text-sm font-medium text-orange-700">Total de items</p>
                    <p className="mt-1 text-3xl font-bold text-orange-900">{report.total}</p>
                </div>
                <button
                    type="button"
                    disabled={!hasData || generatingPDF}
                    onClick={handleGeneratePDF}
                    className="inline-flex items-center justify-center gap-2 rounded-md bg-red-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-red-500 focus:outline-none focus:ring-2 focus:ring-red-500 focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
                >
                    <DocumentArrowDownIcon
                        className="h-5 w-5"
                        aria-hidden="true"
                    />
                    {generatingPDF ? "Generando PDF..." : "Generar PDF"}
                </button>
            </div>
            {/*Error PDF*/}
            {pdfError && (
                <div className="rounded-md bg-red-50 p-4 ring-1 ring-red-200">
                    <p className="text-sm text-red-700">{pdfError}</p>
                </div>
            )}
            {/*Sin Datos*/}
            {!hasData && (
                <div className="rounded-lg bg-gray-50 p-8 text-center ring-1 ring-gray-200">
                    <p className="text-sm text-gray-500">No se encontraron datos para los filtros seleccionados.</p>
                </div>
            )}
            {/*Contenido*/}
            <div>
                {/*Reporte General*/}
                {report.type === "general" && (
                    <div className="space-y-6">
                        {showChart && hasData && (
                            <GeneralChart data={report.data as GeneralRow[]} total={report.total}/>
                        )}
                        <div className="overflow-x-auto">
                            <table className="min-w-full divide-y divide-gray-200">
                                <thead className="bg-gray-50">
                                    <tr>
                                        <th className="px-4 py-3 text-left text-sm font-semibold text-gray-900">Estado</th>
                                        <th className="px-4 py-3 text-right text-sm font-semibold text-gray-900">Cantidad</th>
                                        <th className="px-4 py-3 text-right text-sm font-semibold text-gray-900">%</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-gray-200">
                                    {(report.data as GeneralRow[]).map((row) => (
                                        <tr key={row.status}>
                                            <td className="px-4 py-3 text-sm text-gray-700">{row.label}</td>
                                            <td className="px-4 py-3 text-right text-sm text-gray-700">{row.count}</td>
                                            <td className="px-4 py-3 text-right text-sm text-gray-700">{row.percentage}%</td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    </div>
                )}
                {/*Reporte por servicio*/}
                {report.type === "service" && (
                    <div className="space-y-6">
                        {showChart && hasData && (
                            <ServiceChart data={report.data as ServiceRow[]} total={report.total}/>
                        )}
                        <div className="overflow-x-auto">
                            <table className="min-w-full divide-y divide-gray-200">
                                <thead className="bg-gray-50">
                                    <tr>
                                        <th className="px-4 py-3 text-left text-sm font-semibold text-gray-900">Servicio</th>
                                        <th className="px-4 py-3 text-right text-sm font-semibold text-gray-900">Cantidad</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-gray-200">
                                    {(report.data as ServiceRow[]).map((row) => (
                                        <tr key={row.service_id}>
                                            <td className="px-4 py-3 text-gray-700">{row.service_name}</td>
                                            <td className="px-4 py-3 text-right text-sm text-gray-700">{row.count}</td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    </div>
                )}
                {/*Reporte Tiempos de Atención*/}
                {report.type === "attention_time" && (
                    <div className="space-y-6">
                        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                            <div className="rounded-lg bg-gray-50 p-5 ring-1">
                                <p className="text-sm text-gray-500">Items con tiempo calculable</p>
                                <p className="mt-1 text-2xl font-bold text-gray-900">{report.total}</p>
                            </div>
                            <div className="rounded-lg bg-orange-50 p-5 ring-1 ring-orange-100">
                                <p className="text-sm text-orange-700">Tiempo promedio de atención</p>
                                <p className="mt-1 text-2xl font-bold text-orange-900">{formatDuration(report.average_minutes ?? 0)}</p>
                            </div>
                        </div>
                        {showChart && hasData && (
                            <div className="w-full">
                                <AttentionTimeChart data={report.data as AttentionTimeRow[]}/>
                            </div>
                        )}
                        <div className="overflow-x-auto">
                            <table className="min-w-full divide-y divide-gray-200">
                                <thead className="bg-gray-50">
                                    <tr>
                                        <th className="px-4 py-3 text-left text-sm font-semibold text-gray-900">Item</th>
                                        <th className="px-4 py-3 text-left text-sm font-semibold text-gray-900">Asignado</th>
                                        <th className="px-4 py-3 text-left text-sm font-semibold text-gray-900">Resuelto</th>
                                        <th className="px-4 py-3 text-left text-sm font-semibold text-gray-900">Tiempo</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-gray-200">
                                    {(report.data as AttentionTimeRow[]).map((row) => (
                                        <tr key={row.item_id}>
                                            <td className="px-4 py-3 text-sm text-gray-700">{row.item_name}</td>
                                            <td className="px-4 py-3 text-sm text-gray-700">{row.assigned_at}</td>
                                            <td className="px-4 py-3 text-sm text-gray-700">{row.resolved_at}</td>
                                            <td className="px-4 py-3 text-right text-sm text-gray-700">{formatDuration(row.duration_minutes)}</td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    </div>
                )}
                {/*Reporte por período*/}
                {report.type === "period" && (
                    <div className="space-y-6">
                        {showChart && hasData && (
                            <PeriodChart data={report.data as PeriodRow[]} groupBy={report.group_by}/>
                        )}
                        <div className="overflow-x-auto">
                            <table className="min-w-full divide-y divide-gray-200">
                                <thead className="bg-gray-50">
                                    <tr>
                                        <th className="px-4 py-3 text-left text-sm font-semibold text-gray-900">Período</th>
                                        <th className="px-4 py-3 text-right text-sm font-semibold text-gray-900">Cantidad</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-gray-200">
                                    {(report.data as PeriodRow[]).map((row) => (
                                        <tr key={row.period}>
                                            <td className="px-4 py-3 text-sm text-gray-700">{row.label}</td>
                                            <td className="px-4 py-3 text-right text-sm text-gray-700">{row.count}</td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div> 
                    </div>
                )}
            </div>
        </div>
    );
}