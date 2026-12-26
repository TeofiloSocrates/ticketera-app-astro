//src/components/admin/reports/ReportsPanel.tsx
import {useEffect, useMemo, useState} from "react";
import type {GroupBy, ReportOptions, ReportResponse, ReportType} from "@/types/reports";
import ReportResult from "./ReportResult";

export default function ReportsPanel() {
    //Filtros
    const [from, setFrom] = useState("");
    const [to, setTo] = useState("");
    const [category, setCategory] = useState("");
    const [service, setService] = useState("");
    const [priority, setPriority] = useState("");
    const [reportType, setReportType] = useState<ReportType>("general");
    const [groupBy, setGroupBy] = useState<GroupBy>("day");
    const [showChart, setShowChart] = useState(false);
    //Estado del Reporte
    const [report, setReport] = useState<ReportResponse | null>(null);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState("");
    //Opciones
    const [options, setOptions] = useState<ReportOptions | null>(null);
    const [optionsLoading, setOptionsLoading] = useState(true);
    const [optionsError, setOptionsError] = useState("");
    //Servicios filtrados por Área
    const filteredServices = useMemo(() => {
        if (!options) {
            return[];
        }
        //Si no se selecciona un área, mostrar todos los servicios
        if (!category) {
            return options.services;
        }
        //Mostrar solamente los servicios pertenecientes al área seleccionada
        return options.services.filter((item) => item.categories.includes(category));
    }, [options, category]);
    //Cargar opciones
    useEffect(() => {
        const loadOptions = async () => {
            try {
                setOptionsLoading(true);
                setOptionsError("");
                const response = await fetch(`${import.meta.env.BASE_URL}api/reports/options`);
                const data = await response.json();
                if (!response.ok) {
                    throw new Error(
                        data?.message || "No se pudieron cargar las áreas y servicios."
                    );
                }
                setOptions(data);
            } catch (err) {
                setOptionsError(
                    err instanceof Error ? err.message : "No se pudieron cargar las opciones"
                );
            } finally {
                setOptionsLoading(false);
            }
        };
        loadOptions();
    }, []);
    //Validar servicio al cambiar área
    useEffect(() => {
        if (!service) {
            return;
        }
        const serviceStillAvailable = filteredServices.some((item) => String(item.id) === service);
        if (!serviceStillAvailable) {
            setService("");
        }
    }, [service, filteredServices]);
    //Generar reporte
    const generateReport = async () => {
        setError("");
        if (from && to && from > to) {
            setError("La fecha inicial no puede ser posterior a la fecha final.");
            return;
        }
        setLoading(true);
        setReport(null);
        try {
            const params = new URLSearchParams();
            if (from) {
                params.set("from", from);
            }
            if (to) {
                params.set("to", to);
            }
            if (category) {
                params.set("category", category);
            }
            if (service) {
                params.set("service", service);
            }
            if (priority) {
                params.set("priority", priority);
            }
            params.set("type", reportType);
            //El backend procesa group_by para todos los tipos de reporte
            params.set("group_by", groupBy);

            const response = await fetch(`${import.meta.env.BASE_URL}api/reports?${params.toString()}`);
            const data = await response.json();
            if (!response.ok) {
                throw new Error(data?.message || "No se pudo generar el reporte");
            }
            setReport(data);
        } catch (err) {
            setError(err instanceof Error ? err.message : "Ocurrió un error al generar el reporte.");
        } finally {
            setLoading(false);
        }
    };
    //Render
    return(
        <div className="space-y-6">
            {/*Filtros*/}
            <div className="rounded-lg bg-white p-6 shadow-sm ring-1 ring-gray-200">
                <h3 className="mb-6 text-lg font-semibold text-gray-900">Filtros del reporte</h3>
                {/*Fechas*/}
                <div className="grid grid-cols-1 gap-6 sm:grid-cols-2">
                    <div>
                        <label htmlFor="date-from" className="block text-sm font-medium text-gray-700">Desde</label>
                        <input
                            id="date-from"
                            type="date"
                            value={from}
                            onChange={(e) => setFrom(e.target.value)}
                            className="mt-2 block w-full rounded-md border-0 px-3 py-2 text-gray-900 shadow-sm ring-1 ring-inset ring-gray-300 focus:ring-2 focus:ring-inset focus:ring-orange-500"
                        />
                    </div>
                    <div>
                        <label htmlFor="date-to" className="block text-sm font-medium text-gray-700">Hasta</label>
                        <input
                            id="date-to"
                            type="date"
                            value={to}
                            onChange={(e) => setTo(e.target.value)}
                            className="mt-2 block w-full rounded-md border-0 px-3 py-2 text-gray-900 shadow-sm ring-1 ring-inset ring-gray-300 focus:ring-2 focus:ring-inset focus:ring-orange-500"
                        />
                    </div>
                </div>
                {/*Area/Servicio*/}
                <div className="mt-6 grid grid-cols-1 gap-6 sm:grid-cols-2">
                    <div>
                        <label htmlFor="category" className="block text-sm font-medium text-gray-700">Área</label>
                        <select
                            id="category"
                            name="category"
                            value={category}
                            onChange={(e) => setCategory(e.target.value)}
                            disabled={optionsLoading}
                            className="mt-2 block w-full rounded-md border-0 px-3 py-2 text-gray-900 shadow-sm ring-1 ring-inset ring-gray-300 focus:ring-2 focus:ring-inset focus:ring-orange-500 disabled:bg-gray-100 disabled:text-gray-500"
                        >
                            <option value="">{optionsLoading ? "Cargando áreas..." : "Todas las áreas"}</option>
                            {options?.categories.map((item) => (
                                <option key={item.id} value={item.slug}>{item.name}</option>
                            ))}
                        </select>
                    </div>
                    <div>
                        <label htmlFor="service" className="block text-sm font-medium text-gray-700">Servicio</label>
                        <select
                            id="service"
                            name="service"
                            value={service}
                            onChange={(e) => setService(e.target.value)}
                            disabled={optionsLoading}
                            className="mt-2 block w-full rounded-md border-0 px-3 py-2 text-gray-900 shadow-sm ring-1 ring-inset ring-gray-300 focus:ring-2 focus:ring-inset focus:ring-orange-500"
                        >
                            <option value="">{optionsLoading ? "Cargando servicios..." : "Todos los servicios"}</option>
                            {filteredServices.map((item) => (
                                <option key={item.id} value={item.id}>{item.name}</option>
                            ))}
                        </select>
                    </div>
                </div>
                {/*Prioridad / Tipo*/}
                <div className="mt-6 grid grid-cols-1 gap-6 sm:grid-cols-2">
                    <div>
                        <label htmlFor="priority"className="block text-sm font-medium text-gray-700">Prioridad</label>
                        <select
                            id="priority"
                            name="priority"
                            value={priority}
                            onChange={(e) => setPriority(e.target.value)}
                            className="mt-2 block w-full rounded-md border-0 px-3 py-2 text-gray-900 shadow-sm ring-1 ring-inset ring-gray-300 focus:ring-2 focus:ring-inset focus:ring-orange-500"
                        >
                            <option value="">Todas las prioridades</option>
                            <option value="Baja">Baja</option>
                            <option value="Mediana">Mediana</option>
                            <option value="Alta">Alta</option>
                            <option value="Critica">Crítica</option>
                        </select>
                    </div>
                    <div>
                        <label htmlFor="report-type" className="block text-sm font-medium text-gray-700">Tipo de reporte</label>
                        <select
                            id="report-type"
                            name="report-type"
                            value={reportType}
                            onChange={(e) => setReportType(e.target.value as ReportType)}
                            className="mt-2 block w-full rounded-md border-0 px-3 py-2 text-gray-900 shadow-sm ring-1 ring-inset ring-gray-300 focus:ring-2 focus:ring-inset focus:ring-orange-500"
                        >
                            <option value="general">Reporte general</option>
                            <option value="service">Reporte por servicio</option>
                            <option value="attention_time">Reporte por tiempos de atención</option>
                            <option value="period">Reporte de items por periodo</option>
                        </select>
                    </div>
                </div>
                {/*Agrupación*/}
                {reportType === "period" && (
                    <div className="mt-6">
                        <label htmlFor="group-by" className="block text-sm font-medium text-gray-700">Agrupar por</label>
                        <select
                            id="group-by"
                            name="group-by"
                            value={groupBy}
                            onChange={(e) => setGroupBy(e.target.value as GroupBy)}
                            className="mt-2 block w-full sm:w-1/2 rounded-md border-0 px-3 py-2 text-gray-900 shadow-sm ring-1 ring-inset ring-gray-300 focus:ring-2 focus:ring-inset focus:ring-orange-500"
                        >
                            <option value="day">Día</option>
                            <option value="week">Semana</option>
                            <option value="month">Mes</option>
                            <option value="year">Año</option>
                        </select>
                    </div>
                )}
                {/*Mostrar gráfico*/}
                <div className="mt-6">
                    <div className="flex items-center">
                        <input
                            id="show-chart"
                            type="checkbox"
                            checked={showChart}
                            onChange={(e) => setShowChart(e.target.checked)}
                            className="h-4 w-4 rounded border-gray-300 text-orange-600 focus:ring-orange-500"
                        />
                        <label htmlFor="show-chart" className="ml-3 text-sm font-medium text-gray-700" >Mostrar gráfico</label>
                    </div>
                </div>
                {/*Error opciones*/}
                {optionsError && (
                        <div className="mt-6 rounded-md bg-red-50 p-4 ring-1 ring-red-200">
                            <p className="text-sm text-red-700">{optionsError}</p>
                        </div>
                )}
                {/*Boton*/}
                <div className="mt-8 flex justify-end">
                    <button
                        type="button"
                        onClick={generateReport}
                        disabled={loading}
                        className="rounded-md bg-orange-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-orange-500 disabled:cursor-not-allowed disabled:opacity-60"
                    >
                        {loading ? "Generando..." : "Generar"}
                    </button>
                </div>
            </div>
            {/*Error*/}
            {error && (
                <div className="rounded-md bg-red-50 p-4 ring-1 ring-red-200">
                    <p className="text-sm text-red-700">{error}</p>
                </div>
            )}
            {/*Resultado*/}
            <div className="rounded-lg bg-white p-6 shadow-sm ring-1 ring-gray-200">
                <h3 className="text-lg font-semibold text-gray-900">Resultado del reporte</h3>
                {!report && !loading && !error && (
                    <div className="mt-6 rounded-md bg-gray-50 p-6 text-center">
                        <p className="text-sm text-gray-500">Selecciona los filtros y pulsa{" "} <strong>Generar</strong> para obtener el reporte.</p>
                    </div>
                )}
                {loading && (
                    <div className="mt-6 rounded-md bg-gray-50 p-6 text-center">
                        <p className="text-sm text-gray-500">Generando reporte...</p>
                    </div>
                )}
                {report && (
                    <ReportResult report={report} showChart={showChart} from={from} to={to} category={category} service={service} priority={priority} options={options}/>
                )}
            </div>
        </div>
    );
}