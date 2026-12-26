import type {AttentionTimeRow, GeneralRow, GroupBy, PeriodRow, ServiceRow,} from "@/types/reports";
import {groupLabels, statusColors} from "@/utils/reports/reportConstants";
import {formatDuration, truncateLabel} from "@/utils/reports/reportHelpers";
//Gráfico general
export function GeneralChart({data, total,} : {data: GeneralRow[]; total: number;}) {
    const maxCount = Math.max(...data.map((item) => item.count), 1);
    return (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            {/*Barras*/}
            <div className="rounded-lg bg-gray-50 p-5 ring-1 ring-gray-200">
                <h4 className="mb-5 text-sm font-semibold text-gray-900">Items por estado</h4>
                <div className="space-y-4">
                    {data.map((item) => {
                        const width = item.count > 0 ? Math.max((item.count / maxCount) * 100, 3) : 0;
                        const color = statusColors[item.status] ?? "#f54900";
                        return(
                            <div key={item.status}>
                                <div className="mb-1 flex items-center justify-between gap-3">
                                    <span className="truncate text-sm">{item.label}</span>
                                    <span className="text-sm font-semibold text-gray-900">{item.count}</span>
                                </div>
                                <div className="h-4 overflow-hidden rounded bg-gray-200">
                                    <div className="h-full rounded transition-all" style={{width: `${width}%`, background: color,}}/>
                                </div>
                            </div>
                        );
                    })}
                </div>
            </div>
            {/*Circular*/}
            <div className="rounded-lg bg-gray-50 p-5 ring-1 ring-gray-200">
                <h4 className="mb-5 text-sm font-semibold text-gray-900">Distribución porcentual</h4>
                <div className="flex flex-col items-center justify-center gap-5 sm:flex-row">
                    <StatusDonut data={data} total={total}/>
                    <div className="space-y-2">
                        {data.map((item) => {
                            const color = statusColors[item.status] ?? "#f54900";
                            return (
                                <div key={item.status} className="flex items-center gap-2 text-sm">
                                    <span className="h-3 w-3 shrink-0 rounded-full" style={{backgroundColor: color,}}/>
                                    <span className="text-gray-700">{item.label}</span>
                                    <span className="font-semibold text-gray-900">{item.percentage}%</span>
                                </div>
                            );
                        })}
                    </div>
                </div>
            </div>
        </div>
    );
}
//donut
function StatusDonut({data, total,} : {data: GeneralRow[]; total: number; }) {
    if (total === 0) {
        return (
            <div className="flex h-48 w-48 shrink-0 items-center justify-center rounded-full border-28 border-gray-200">
                <span className="text-sm text-gray-500">Sin Datos</span>
            </div>
        );
    }
    let accumulated = 0;
    const segments = data.filter((item) => item.count > 0).map((item) => {
        const percentage = (item.count / total) * 100;
        const start = accumulated;
        accumulated += percentage;
        return {...item, start, end: accumulated,};
    });
    const gradient = segments.map((item) => {
        const color = statusColors[item.status] ?? "#f54900";
        return `${color} ${item.start}% ${item.end}%`;
    }).join(", ");

    return (
        <div className="relative h-48 w-48 shrink-0 rounded-full" style={{background: `conic-gradient(${gradient})`,}} role="img" aria-label={`Distribución de ${total} ítems por estado`}>
            <div className="absolute inset-8 flex items-center justify-center rounded-full bg-white">
                <div className="text-center">
                    <p className="text-2xl font-bold text-gray-900">{total}</p>
                    <p className="text-xs text-gray-500">items</p>
                </div>
            </div>
        </div>
    );
}
//Gráfico por servicio
export function ServiceChart({ data, total, } : { data: ServiceRow[]; total: number; }) {
    const maxCount = Math.max(...data.map((item) => item.count), 1);
    return (
        <div className="rounded-lg bg-gray-50 p-5 ring-1 ring-gray-200">
            <div className="mb-6">
                <h4 className="mb-5 text-sm font-semibold text-gray-900">Items por servicio</h4>
                <p className="mt-1 text-sm text-gray-500">Distribución de los tickets según el servicio solicitado</p>
            </div>
            {total === 0 ? (
                <div className="flex min-h-40 items-center justify-center">
                    <p className="text-sm text-gray-500">No hay datos para mostrar.</p>
                </div>
            ) : (
                <div className="space-y-5">
                    {data.map((item) => {
                        const percentage = (item.count / total) * 100;
                        const width = item.count > 0 ? Math.max((item.count / maxCount) * 100, 3) : 0;
                        return (
                            <div key={item.service_id}>
                                {/*Encabezado*/}
                                <div className="mb-2 flex items-center justify-between gap-4">
                                    <div className="min-w-0">
                                        <p className="truncate text-sm font-medium text-gray-800" title={item.service_name}>{item.service_name}</p>
                                    </div>
                                    <div className="flex shrink-0 items-center">
                                        <span className="text-xs text-gray-500">{percentage.toFixed(1)}%</span>
                                        <span className="min-w-8 text-right text-sm font-bold text-gray-900">{item.count}</span>
                                    </div>
                                </div>
                                {/*Barras*/}
                                <div className="h-7 overflow-hidden rounded bg-gray-200">
                                    <div className="h-full items-center rounded-md bg-orange-600 transition-all duration-500" style={{width: `${width}%`,}}>
                                        {width >= 15 && (<span className="ml-3.5 text-xs font-semibold text-white">{item.count}</span>)}
                                    </div>
                                </div>
                            </div>
                        );
                    })}
                </div>
            )}
            {/*Resumen*/}
            {total > 0 && (
                <div className="mt-6 flex items-center justify-between border-t border-gray-200 pt-4">
                    <span className="text-sm text-gray-500">Total de items</span>
                    <span className="text-lg font-bold text-orange-700">{total}</span>
                </div>
            )}
        </div>
    );
}
//Gráfico de tiempo de atención
export function AttentionTimeChart({data,} : {data: AttentionTimeRow[];}) {
    const maxDuration = Math.max(...data.map((item) => item.duration_minutes), 1);
    return (
        <div className="rounded-lg bg-gray-50 p-5 ring-1 ring-gray-200">
            <h4 className="mb-5 text-sm font-semibold text-gray-900">Tiempo de atención por item</h4>
            <div className="space-y-5">
                {data.map((item) => {
                    const width = item.duration_minutes > 0 ? Math.max((item.duration_minutes / maxDuration) * 100, 2) : 0;
                    return (
                        <div key={item.item_id}>
                            <div className="mb-1 flex items-center justify-between gap-4">
                                <span className="max-w-[75%] truncate text-sm text-gray-700" title={item.item_name}>{item.item_name}</span>
                                <span className="whitespace-nowrap text-sm font-semibold text-gray-900">{formatDuration(item.duration_minutes)}</span>
                            </div>
                            <div className="h-6 overflow-hidden rounded bg-gray-200">
                                <div className="h-full rounded bg-orange-600 transition-all" style={{width: `${width}%`,}}/>
                            </div>
                        </div>
                    );
                })}
            </div>
        </div>
    );
}
//Gráfico por período
export function PeriodChart({data, groupBy,} : {data: PeriodRow[]; groupBy?: GroupBy;}) {
    const width = 900;
    const height = 360;
    const paddingLeft = 60;
    const paddingRight = 30;
    const paddingTop = 30;
    const paddingBottom = 70;
    const chartWidth = width - paddingLeft - paddingRight;
    const chartHeight = height - paddingTop - paddingBottom;
    const maxCount = Math.max(...data.map((item) => item.count), 1);
    const points = data.map((item, index) => {
        const x = data.length === 1 ? paddingLeft + chartWidth / 2 : paddingLeft + (index / (data.length - 1)) * chartWidth;
        const y = paddingTop + chartHeight - (item.count / maxCount) * chartHeight;
        return {...item, x, y,};
    });
    const linePoints = points.map((point) => `${point.x},${point.y}`).join(" ");
    const groupLabel = groupBy ? groupLabels[groupBy] : "Periodo";
    return (
        <div className="rounded-lg bg-gray-50 p-5 ring-1 ring-gray-200">
            <div className="mb-4">
                <h4 className="text-sm font-semibold text-gray-900">Evolución de items por {groupLabel.toLowerCase()}</h4>
                <p className="mt-1 text-sm font-semibold text-gray-500">Cantidad de items creados en cada periodo</p>
            </div>
            <div className="w-full overflow-x-auto">
                <svg viewBox={`0 0 ${width} ${height}`} width={width} height={height} className="h-auto min-w-162.5 w-full" role="img" aria-label={`Evolución de items por ${groupLabel}`}>
                    {/*Líneas horizontales*/}
                    {[0, 25, 50, 75, 100].map((percentage) => {
                        const y = paddingTop + chartHeight - (percentage / 100) * chartHeight;
                        const value = Math.round((percentage / 100) * maxCount);
                        return (
                            <g key={percentage}>
                                <line x1={paddingLeft} y1={y} x2={width - paddingRight} y2={y} stroke="#e5e7eb" strokeWidth="1"/>
                                <text x={paddingLeft - 10} y={y + 4} textAnchor="end" fontSize="11" fill="#6b7280">{value}</text>
                            </g> 
                        );
                    })}
                    {/*Línea principal*/}
                    {points.length > 1 && (<polyline points={linePoints} fill="none" stroke="#f54900" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"/>)}
                    {/*Puntos*/}
                    {points.map((point) => (
                        <g key={point.period}>
                            <circle cx={point.x} cy={point.y} r="5" fill="#f54900"/>
                            <title>{point.label}: {point.count}</title>
                            <text x={point.x} y={point.y - 12} textAnchor="middle" fontSize="11" fontWeight="600" fill="#374151">{point.count}</text>
                            <text x={point.x} y={height - paddingBottom + 22} textAnchor="middle" fontSize="10" fill="#6b7280">{truncateLabel(point.label, 16)}</text>
                        </g>
                    ))}
                    {/*Eje X*/}
                    <line x1={paddingLeft} y1={paddingTop + chartHeight} x2={width - paddingRight} y2={paddingTop + chartHeight} stroke="#9ca3af" strokeWidth="1"/>
                </svg>
            </div>
        </div>
    );
}