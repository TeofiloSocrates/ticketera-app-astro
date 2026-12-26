import {jsPDF} from "jspdf";
import autoTable from "jspdf-autotable";

import type {AttentionTimeRow, GeneralRow, GroupBy, PDFChartImage, PeriodRow, ReportOptions, ReportResponse, ReportType, ServiceRow} from "@/types/reports";
import {groupLabels, reportTitles, statusColors} from "./reportConstants";
import {escapeXML, formatDuration, truncateLabel} from "./reportHelpers";

//SVG -> PNG
async function svgToPng(svg: string, width: number, height: number): Promise<PDFChartImage> {
    return new Promise((resolve, reject) => {
        const blob = new Blob([svg], {type: "image/svg+xml;charset=utf-8",});
        const url = URL.createObjectURL(blob);
        const image = new Image();

        image.onload = () => {
            try {
                const scale = 2;
                const canvas = document.createElement("canvas");
                canvas.width = width * scale;
                canvas.height = height * scale;
                const context = canvas.getContext("2d");
                if (!context) {
                    URL.revokeObjectURL(url);
                    reject(new Error("No se pudo crear el contexto del canvas"));
                    return;
                }
                context.fillStyle = "#ffffff";
                context.fillRect(0, 0, canvas.width, canvas.height);
                context.drawImage(image, 0, 0, canvas.width, canvas.height);
                const dataUrl = canvas.toDataURL("image/png", 1);
                URL.revokeObjectURL(url);
                resolve({dataUrl, width: canvas.width, height: canvas.height,});
            } catch (error) {
                URL.revokeObjectURL(url);
                reject(error);
            }
        };
        image.onerror = () => {URL.revokeObjectURL(url); reject(new Error("NO se pudo cargar el svg del gráfico"));};
        image.src = url;
    });
}
//Generador principal de gráficos PDF
async function generatePDFChartImage(report: ReportResponse): Promise<PDFChartImage | null> {
    switch (report.type) {
        case "general": return  generateGeneralPDFChart(report.data as GeneralRow[]);
        case "service": return generateServicePDFChart(report.data as ServiceRow[]);
        case "attention_time": return generateAttentionTimePDFChart(report.data as AttentionTimeRow[]);
        case "period": return generatePeriodPDFChart(report.data as PeriodRow[], report.group_by);
        default: return null;
    }
}
//Grafico general PDF
async function generateGeneralPDFChart(data: GeneralRow[]): Promise<PDFChartImage> {
    const width = 900;
    const height = 520;
    const total = data.reduce((sum, item) => sum + item.count, 0);
    const maxCount = Math.max(...data.map((item) => item.count), 1);
    //barras
    const barStartX = 70;
    const barWidth = 440;
    const barStartY = 80;
    const rowHeight = 55;
    let bars = "";

    data.forEach((item, index) => {
        const y = barStartY + index * rowHeight;
        const percentage = (item.count / maxCount) * barWidth;
        const color = statusColors[item.status] ?? "#f54900";
        bars += `
            <text x="${barStartX}" y="${y}" font-family="Arial" font-size="16" fill="#374151">${escapeXML(item.label)}</text>
            <text x="${barStartX + barWidth + 15}" y="${y}" font-family="Arial" font-size="16" font-weight="bold" fill="#111827">${item.count}</text>
            <rect x="${barStartX}" y="${y + 10}" width="${barWidth}" height="22" rx="5" fill="#e5e7eb"/>
            <rect x="${barStartX}" y="${y + 10}" width="${percentage}" height="22" rx="5" fill="${color}"/>
        `;
    });
    //donut
    const centerX = 700;
    const centerY = 230;
    const radius = 100;
    const circumference = 2 * Math.PI * radius;
    let accumulated = 0;
    //Fondo de la donut
    let donut = `<circle cx="${centerX}" cy="${centerY}" r="${radius}" fill="none" stroke="#e5e7eb" stroke-width="42"/>`;
    //segmentos
    data.filter((item) => item.count > 0).forEach((item) => {
        const percentage = total > 0 ? (item.count / total) * 100 : 0;
        const dash = (percentage / 100) * circumference;
        //El offset negativo evita que los segmentos se superpongan
        const offset = -(accumulated / 100) * circumference;
        const color = statusColors[item.status] ?? "#f54900";

        donut += `<circle cx="${centerX}" cy="${centerY}" r="${radius}" fill="none" stroke="${color}" stroke-width="42" stroke-dasharray="${dash} ${circumference - dash}" stroke-dashoffset="${offset}" transform="rotate(-90 ${centerX} ${centerY})"/>`;
        accumulated += percentage;
    });
    //Centro blanco
    donut += `
        <circle cx="${centerX}" cy="${centerY}" r="76" fill="#ffffff"/>
        <text x="${centerX}" y="${centerY - 4}" text-anchor="middle" font-family="Arial" font-size="30" font-weight="bold" fill="#111827">${total}</text>
        <text x="${centerX}" y="${centerY + 22}" text-anchor="middle" font-family="Arial" font-size="14" fill="#6b7280">items</text>
    `;
    //Leyenda de donut
    let legend = "";
    const legendX = 610;
    const legendY = 365;
    const legendRowHeight = 25;
    data.filter((item) => item.count > 0).forEach((item, index) => {
        const percentage = total > 0 ? (item.count / total) * 100 : 0;
        const color = statusColors[item.status] ?? "#f54900";
        const y = legendY + index * legendRowHeight;
        legend += `
            <rect x="${legendX}" y="${y - 12}" width="14" height="14" rx="3" fill="${color}"/>
            <text x="${legendX + 24}" y="${y}" font-family="Arial" font-size="13" fill="#374151">${escapeXML(item.label)}</text>
            <text x="${legendX + 170}" y="${y}" font-family="Arial" font-size="13" font-weight="bold" fill="#111827">${percentage.toFixed(1)}</text>
        `;
    });
    //SVG final
    const svg = `
        <svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
            <rect width="100%" height="100%" fill="#ffffff"/>
            <!--Título-->
            <text x="40" y="40" font-family="Arial" font-size="20" font-weight="bold" fill="#111827">Items por estado</text>
            <!--Barras-->
            ${bars}
            <!--Título donut-->
            <text x="${centerX}" y="60" text-anchor="middle" font-family="Arial" font-size="20" font-weight="bold" fill="#111827">Distribución Porcentual</text>
            <!--Donut-->
            ${donut}
            <!--Legenda-->
            ${legend}
        </svg>
    `;
    return svgToPng(svg, width, height);
}
//Gráfico por servicio PDF
async function generateServicePDFChart(data: ServiceRow[]): Promise<PDFChartImage> {
    const width = 900;
    const rowHeight = 65;
    const headerHeight = 90;
    const height = Math.max(300, headerHeight + data.length * rowHeight + 50);
    const total = data.reduce((sum, item) => sum + item.count, 0);
    const maxCount = Math.max(...data.map((item) => item.count), 1);
    const barX = 280;
    const barWidth = 500;

    let content = "";
    data.forEach((item, index) => {
        const y = headerHeight + index * rowHeight;
        const widthValue = (item.count / maxCount) * barWidth;
        const percentage = total > 0 ? (item.count / total) * 100 : 0;
        content += `
            <text x="40" y="${y}" font-family="Arial" font-size="15" fill="#374151">${escapeXML(truncateLabel(item.service_name, 32))}</text>
            <text x="240" y="${y}" text-anchor="end" font-family="Arial" font-size="14" fill="#6b7280">${percentage.toFixed(1)}%</text>
            <rect x="${barX}" y="${y - 18}" width="${barWidth}" height="28" rx="5" fill="#e5e7eb"/>
            <rect x="${barX}" y="${y - 18}" width="${widthValue}" height="28" rx="5" fill="#f54900"/>
            <text x="${barX + widthValue + 10}" y="${y + 3}" font-family="Arial" font-size="14" fill="#111827">${item.count}</text>
        `;
    });
    const svg = `
        <svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
            <rect width="100%" height="100%" fill="#ffffff"/>
            <text x="40" y="35" font-family="Arial" font-size="20" font-weight="bold" fill="#111827">Items por servicio</text>
            <text x="40" y="60" font-family="Arial" font-size="14" fill="#f6b728">Distribución de los items según el servicio solicitado</text>
            ${content}
            <line x1="40" y1="${height - 40}" x2="${width - 40}" y2="${height - 40}" stroke="#e5e7eb"/>
            <text x="40" y="${height - 15}" font-family="Arial" font-size="14" fill="#6b7280">Total de items</text>
            <text x="${width - 40}" y="${height - 15}" text-anchor="end" font-family="Arial" font-size="16" font-weight="bold" fill="#c2410c">${total}</text>
        </svg>
    `;
    return svgToPng(svg, width, height);
}
//Gráfico de tiempos de atención PDF
async function generateAttentionTimePDFChart(data: AttentionTimeRow[]): Promise<PDFChartImage> {
    const width = 900;
    const rowHeight = 70;
    const headerHeight = 70;
    const height = Math.max(300, headerHeight + data.length * rowHeight + 40);
    const maxDuration = Math.max(...data.map((item) => item.duration_minutes), 1);
    const barX = 320;
    const barWidth = 470;

    let content = "";
    data.forEach((item, index) => {
        const y = headerHeight + index * rowHeight;
        const widthValue = item.duration_minutes > 0 ? Math.max((item.duration_minutes / maxDuration) * barWidth, 3) : 0;
        content += `
            <text x="40" y="${y}" font-family="Arial" font-size="15" fill="#374151">${escapeXML(truncateLabel(item.item_name, 38))}</text>
            <rect x="${barX}" y="${y - 18}" width="${barWidth}" height="26" rx="5" fill="#e5e7eb"/>
            <rect x="${barX}" y="${y - 18}" width="${widthValue}" height="26" rx="5" fill="#f54900"/>
            <text x="${barX + barWidth + 15}" y="${y + 2}" font-family="Arial" font-size="14" font-weight="bold" fill="#111827">${escapeXML(formatDuration(item.duration_minutes))}</text>
        `;
    });

    const svg = `
        <svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
            <rect width="100%" height="100%" fill="#ffffff"/>
            <text x="40" y="35" font-family="Arial" font-size="20" font-weight="bold" fill="#111827">Tiempo de atención por item</text>
            ${content}
        </svg>
    `;
    return svgToPng(svg, width, height);
}
//Gráfico por período PDF
async function generatePeriodPDFChart(data: PeriodRow[], groupBy?: GroupBy): Promise<PDFChartImage> {
    const width = 900;
    const height = 450;
    const paddingLeft = 70;
    const paddingRight = 40;
    const paddingTop = 70;
    const paddingBottom = 90;
    const chartWidth = width - paddingLeft - paddingRight;
    const chartHeight = height - paddingTop - paddingBottom;
    const maxCount = Math.max(...data.map((item) => item.count), 1);
    const points = data.map((item, index) => {
        const x = data.length === 1 ? paddingLeft + chartWidth / 2 : paddingLeft + (index / (data.length - 1)) * chartWidth;
        const y = paddingTop + chartHeight - (item.count / maxCount) * chartHeight;
        return {...item, x, y};
    });
    const linePoints = points.map((point) => `${point.x},${point.y}`).join(" ");
    const groupLabel = groupBy ? groupLabels[groupBy] : "Periodo";

    let grid = "";
    [0, 25, 50, 75, 100].forEach((percentage) => {
        const y = paddingTop + chartHeight - (percentage / 100) * chartHeight;
        const value = Math.round((percentage / 100) * maxCount);
        grid += `
            <line x1="${paddingLeft}" y1="${y}" x2="${width - paddingRight}" y2="${y}" stroke="#e5e7eb" stroke-width="1"/>
            <text x="${paddingLeft - 10}" y="${y + 4}" text-anchor="end" font-family="Arial" font-size="11" fill="#6b7280">${value}</text>
        `;
    });

    let pointsSvg = "";
    points.forEach((point) => {
        pointsSvg += `
            <circle cx="${point.x}" cy="${point.y}" r="5" fill="#f54900"/>
            <text x="${point.x}" y="${point.y - 12}" text-anchor="middle" font-family="Arial" font-size="11" font-weight="bold" fill="#6b7280">${point.count}</text>
            <text x="${point.x}" y="${height - paddingBottom + 25}" text-anchor="middle" font-family="Arial" font-size="10" fill="#6b7280">${escapeXML(truncateLabel(point.label, 16))}</text>
        `;
    });

    const svg = `
        <svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
            <rect width="100%" height="100%" fill="#ffffff"/>
            <text x="40" y="35" font-family="Arial" font-weight="bold" fill="#111827">Evolución de items por ${escapeXML(groupLabel.toLowerCase())}</text>
            <text x="40" y="55" font-family="Arial" font-size="13" fill="#6b7280">Cantidad de items creados en cada periodo</text>
            ${grid}
            ${points.length > 1 ? `<polyline points="${linePoints}" fill="none" stroke="#f54900" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>`: ""}
            ${pointsSvg}
            <line x1="${paddingLeft}" y1="${paddingTop + chartHeight}" x2="${width - paddingRight}" y2="${paddingTop + chartHeight}" stroke="#9ca3af" stroke-width="1"/>
        </svg>
    `;
    return svgToPng(svg, width, height);
}
//Generacion de PDF
export async function generateReportPDF(report: ReportResponse, from: string, to: string, category: string, service: string, priority: string, options: ReportOptions | null) {
    const pdf = new jsPDF({orientation: "portrait", unit: "mm", format: "a4",});
    const pageWidth = pdf.internal.pageSize.getWidth();
    const pageHeight = pdf.internal.pageSize.getHeight();
    const generatedAt = new Date();
    //Titulo
    pdf.setFontSize(18);
    pdf.setFont("helvetica", "bold");
    pdf.setTextColor(0, 0, 0);
    pdf.text("Reporte del RCU", 14, 18);

    const reportTitles: Record<ReportType, string> = {general: "Reporte General", service: "Reporte por Servicio", attention_time: "Reporte por Tiempos de Atención", period: "Reporte de Items por Periodo",};
    pdf.setFontSize(11);
    pdf.setFont("helvetica", "normal");
    pdf.text(reportTitles[report.type], 14, 26);
    
    const generatedDate = generatedAt.toLocaleDateString("es-PE", {day: "2-digit", month: "2-digit", year: "numeric",});
    const generatedTime = generatedAt.toLocaleTimeString("es-PE", {hour: "2-digit", minute: "2-digit",});
    pdf.setFontSize(9);
    pdf.setTextColor(100);

    pdf.text(`Generado el ${generatedDate} a las ${generatedTime}`, pageWidth - 14, 18, {align: "right",});
    pdf.setTextColor(0);
    //Filtros
    let currentY = 36;
    pdf.setFontSize(11);
    pdf.setFont("helvetica", "bold");
    pdf.text("Filtros aplicados", 14, currentY);

    currentY += 7;

    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(9);

    const categoryName = options?.categories.find((item) => item.slug === category)?.name || "Todas las áreas";
    const serviceName = options?.services.find((item) => String(item.id) === service)?.name || "Todos los Servicios";
    const priorityName = priority || "Todas las prioridades";
    const fromText = from || "Sin fecha inicial";
    const toText = to || "Sin fecha final";
    const filters = [
        `Desde: ${fromText}`,
        `Hasta: ${toText}`,
        `Área: ${categoryName}`,
        `Servicio: ${serviceName}`,
        `Prioridad: ${priorityName}`,
    ];
    filters.forEach((filter) => {
        pdf.text(filter, 14, currentY);
        currentY += 5;
    });
    //Total
    currentY += 4;
    pdf.setFillColor(225, 247, 237);
    pdf.roundedRect(14, currentY, pageWidth - 28, 18, 2, 2, "F");
    pdf.setFontSize(9);
    pdf.setTextColor(194, 65, 12);
    pdf.setFont("helvetica", "normal");
    pdf.text("Total de items", 20, currentY + 7);
    pdf.setFontSize(16);
    pdf.setFont("helvetica", "bold");
    pdf.text(String(report.total), 20, currentY + 14);
    pdf.setTextColor(0);
    currentY += 27;
    //Gráfico para pdf
    try {
        const chartImage = await generatePDFChartImage(report);
        if (chartImage) {
            const maxImageWidth = pageWidth - 28;
            const maxImageHeight = 90;
            let imageWidth = maxImageWidth;
            let imageHeight = (chartImage.height * imageWidth) / chartImage.width;

            if (imageHeight > maxImageHeight) {
                imageHeight = maxImageHeight;
                imageWidth = (chartImage.width * imageHeight) / chartImage.height;
            }
            const imageX = (pageWidth - imageWidth) / 2;
            //Si el gráfico no entra, empieza una nueva página
            if (currentY + imageHeight + 15 > pageHeight - 20) {
                pdf.addPage();
                currentY = 20;
            }
            pdf.setFontSize(11);
            pdf.setFont("helvetica", "bold");
            pdf.setTextColor(0, 0, 0);
            pdf.text("Gráfico", 14, currentY);
            currentY += 6;
            pdf.addImage(chartImage.dataUrl, "PNG", imageX, currentY, imageWidth, imageHeight);
            currentY += imageHeight + 10;
        }
    } catch (error) {
        console.error("Error al generar el gráfico del PDF:", error);
        pdf.setFontSize(9);
        pdf.setTextColor(180, 0, 0);
        pdf.text("No se pudo generar la imagen del gráfico", 14, currentY);
        pdf.setTextColor(0, 0, 0);
        currentY += 10;
    }
    //Reporte general
    if (report.type === "general") {
        const rows = report.data as GeneralRow[];
        autoTable(pdf, {
            startY: currentY,
            margin: {top: 20, bottom: 20, left: 14, right: 14},
            head: [["Estado", "Cantidad", "Porcentaje"],],
            body: rows.map((row) => [row.label, String(row.count), `${row.percentage}%`,]),
            theme: "grid",
            headStyles: {fillColor: [249, 115, 22], textColor: 255, fontStyle: "bold",},
            styles: {fontSize: 9, cellPadding: 3, overflow: "linebreak",},
            columnStyles: {0: {cellWidth: 100,}, 1: {cellWidth: 35, halign: "right",}, 2: {cellWidth: 35, halign: "right",},},
            showHead: "everyPage",
        });
    }
    //Reporte por servicio
    if (report.type === "service") {
        const rows = report.data as ServiceRow[];
        autoTable(pdf, {
            startY: currentY,
            margin: {top: 20, bottom: 20, left: 14, right: 14},
            head: [["Servicio", "Cantidad", "Porcentaje"],],
            body: rows.map((row) => {
                const percentage = report.total > 0 ? ((row.count / report.total) * 100).toFixed(1) : "0.0";
                return [row.service_name, String(row.count), `${percentage}%`];
            }),
            theme: "grid",
            headStyles: {fillColor: [249, 115, 22], textColor: 255, fontStyle: "bold",},
            styles: {fontSize: 9, cellPadding: 3, overflow: "linebreak",},
            columnStyles: {0: {cellWidth: 100,}, 1: {cellWidth: 35, halign: "right",}, 2: {cellWidth: 35, halign: "right",},},
            showHead: "everyPage",
        });
    }
    //Reporte por tiempo de atención
    if (report.type === "attention_time") {
        const rows = report.data as AttentionTimeRow[];
        pdf.setFontSize(10);
        pdf.setFont("helvetica", "bold");
        pdf.text(`Tiempo promedio de atención: ${formatDuration(report.average_minutes ?? 0)}`, 14, currentY);
        currentY += 6;
        autoTable(pdf, {
            startY: currentY,
            margin: {top: 20, bottom: 20, left: 14, right: 14},
            head: [["Item", "Asignado", "Resuelto", "Tiempo",],],
            body: rows.map((row) => [
                row.item_name,
                row.assigned_at,
                row.resolved_at,
                formatDuration(row.duration_minutes),
            ]),
            theme: "grid",
            headStyles: { fillColor: [249, 115, 22], textColor: 255, fontStyle: "bold",},
            styles: {fontSize: 8, cellPadding: 3, overflow: "linebreak"},
            columnStyles: {0: {cellWidth: 65,}, 1:{cellWidth: 40,}, 2:{cellWidth: 40,}, 3: {cellWidth: 35, halign: "right",},},
            showHead: "everyPage",
        });
    }
    //Reporte por período
    if (report.type === "period") {
        const rows = report.data as PeriodRow[];
        const groupLabel = report.group_by ? groupLabels[report.group_by] : "Periodo";

        pdf.setFontSize(10);
        pdf.setFont("helvetica", "bold");
        pdf.text(`Agrupación: ${groupLabel}`, 14, currentY);
        currentY += 6;
        autoTable(pdf, {
            startY: currentY,
            margin: {top: 20, bottom: 20, left: 14, right: 14},
            head: [["Periodo", "Cantidad"],],
            body: rows.map((row) => [row.label, String(row.count),]),
            theme: "grid",
            headStyles: { fillColor: [249, 115, 22], textColor: 255, fontStyle: "bold",},
            styles: {fontSize: 9, cellPadding: 3,},
            columnStyles: {0:{cellWidth: 130,}, 1: {cellWidth: 40, halign: "right",},},
            showHead: "everyPage",
        });
    }
    //Pie de pagina
    const totalPages = pdf.getNumberOfPages();
    for (let page = 1; page <= totalPages; page++) {
        pdf.setPage(page);
        pdf.setFontSize(8);
        pdf.setTextColor(120);
        pdf.text(`Sistema de soporte - Página ${page} de ${totalPages}`, pageWidth / 2, pageHeight - 8, {align: "center",});
    }
    //Nombre del archivo
    const dateFile = generatedAt.toISOString().slice(0, 10);
    const fileName = `reporte-${report.type}-${dateFile}.pdf`;
    pdf.save(fileName);
}