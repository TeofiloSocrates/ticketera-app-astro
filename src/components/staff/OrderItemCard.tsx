//src/components/staff/OrderItemCard.tsx
import type { OrderContent, OrderItemFromApi } from "@/types"
import { orderStatusColors, orderStatusOptions } from '@/utils/constants'
import ImageGalleryModal from "../ui/ImageGalleryModal"
import type React from "react"
import { actions } from "astro:actions"
import type { KeyedMutator } from "swr"
import { toast } from "react-toastify"
import {useEffect, useState } from "react"
import { formatDateTime } from "@/utils/date"
import {mutate as globalMutate} from "swr";

type Props = {
    item: OrderItemFromApi
    mutate: KeyedMutator<OrderItemFromApi[]>
}
//Tarjeta de un item individual para la vista de staff con selector de estado
export default function OrderItemCard({item, mutate}: Props) {
    //Item cuyas imagenes se estan mostrando en el modal
    const [selectedItem, setSelectedItem] = useState<OrderContent["items"][number] | null>(null)
    const [currentImageIndex, setCurrentImageIndex] = useState(0)
    //Estado para evitar multiples asignaciones simultaneas
    const [isAssigning, setIsAssigning] = useState(false)
    // Operación de asignación que se está ejecutando
    const [assignmentAction, setAssignmentAction] = useState<string | null>(null)
    //Solución aplicada al item
    const [solution, setSolution] = useState(item.solution ?? '')
    useEffect(() => {setSolution(item.solution ?? '')}, [item.solution])
    //Abrir el modal reseteado
    const openGallery = (item: OrderContent["items"][number]) => {
        setSelectedItem(item)
        setCurrentImageIndex(0)
    }
    // Asignaciones registradas en RCU Core
    const assignments = item.assignments ?? []

    // Asignaciones propias del usuario autenticado
    const ownActiveAssignment = assignments.find(
        assignment =>
            assignment.is_assigned_to_current_user &&
            assignment.assignment_status === "active"
    )

    const ownAcceptedAssignment = assignments.find(
        assignment =>
            assignment.is_assigned_to_current_user &&
            assignment.assignment_status === "accepted"
    )

    const hasOwnActiveAssignment = Boolean(ownActiveAssignment)
    const hasOwnAcceptedAssignment = Boolean(ownAcceptedAssignment)
    const hasOwnActiveOrAcceptedAssignment =
        hasOwnActiveAssignment || hasOwnAcceptedAssignment

    // Información legacy de asignación
    const isAssigned =
        item.assigned_staff !== null &&
        item.assigned_staff !== undefined

    const isAssignedToCurrentUser =
        item.is_assigned_to_current_user === true

    const isAssignedToAnotherStaff =
        isAssigned && !isAssignedToCurrentUser

    // Se permite modificar el estado si existe una asignación
    // propia activa/aceptada, o si no hay otro técnico asignado.
    const canChangeStatus =
        hasOwnActiveOrAcceptedAssignment ||
        (!isAssignedToAnotherStaff && assignments.length === 0)

    // Comprobar si existen asignaciones actualmente activas o aceptadas
    const hasCurrentAssignments = assignments.some(
        assignment =>
            assignment.assignment_status === "active" ||
            assignment.assignment_status === "accepted"
    )

    // Determinar si se puede asignar
    const canAssign =
        item.status === "pending" &&
        !isAssigned &&
        !hasCurrentAssignments &&
        !isAssigning
    //Asignar item al staff actual
    const handleAssign = async () => {
        if (!canAssign) {
            return
        }
        setIsAssigning(true)
        try {
            const { data, error} = await actions.orders.assignItem({id: item.id})
            if (data && !error) {
                toast.success(data.message || "item asignado correctamente")
                //revalidar la lista
                globalMutate(key => typeof key === "string" && key.includes(`${import.meta.env.BASE_URL}api/`))
                mutate()
            } else {
                toast.error(
                    error?.message || "No se pudo asignar el item"
                )
            }
        } catch (error) {
            console.log("Error al asignar item:", error)
            toast.error("Ocurrio un error al asignar el item")
        } finally {
            setIsAssigning(false)
        }
    }

    // Ejecutar una operación sobre una asignación RCU Core
    const handleAssignmentAction = async (
        assignmentId: number,
        operation: "accept" | "complete" | "withdraw"
    ) => {
        if (assignmentAction !== null) return

        setAssignmentAction(`${operation}-${assignmentId}`)

        try {
            let result

            switch (operation) {
                case "accept":
                    result = await actions.orders.acceptAssignment({
                        assignmentId
                    })
                    break

                case "complete":
                    result = await actions.orders.completeAssignment({
                        assignmentId
                    })
                    break

                case "withdraw":
                    result = await actions.orders.withdrawAssignment({
                        assignmentId
                    })
                    break
            }

            if (result.data && !result.error) {
                toast.success(result.data.message)

                globalMutate(
                    key =>
                        typeof key === "string" &&
                        key.includes(`${import.meta.env.BASE_URL}api/`)
                )

                await mutate()
            } else {
                toast.error(
                    result.error?.message ??
                    "No se pudo actualizar la asignación"
                )
            }
        } catch (error) {
            console.error("Error al gestionar asignación:", error)
            toast.error("Ocurrió un error al gestionar la asignación")
        } finally {
            setAssignmentAction(null)
        }
    }

    //Actualiza el estado del item vía server action al cambiar el select
    const handleChange = async (e: React.ChangeEvent<HTMLSelectElement>) => {
        //Protección adicional del fronted
        if (!canChangeStatus) {
            toast.warning("Este item está asignado a otro staff")
            return
        }
        const status = e.target.value
        const  { id } = item
        //Si se intenta cerra, validar solución
        if (status === "closed") {
            if (!solution.trim()) {
                toast.warning("Debes ingresar la solución aplicada antes de cerrar el item")
                //Restaurar visualmente el estado actual
                e.target.value = item.status
                return
            }
        }
        const { data, error } = await actions.orders.updateItemStatus({status, id, solution: status === "closed" ? solution.trim() : undefined})

        if (data && !error) {
            toast.success(data.message)
            //Revalida la lista para reflejar el nuevo estado
            globalMutate(key => typeof key === "string" && key.includes(`${import.meta.env.BASE_URL}api/`))
            mutate()
        } else {
            toast.error(error?.message ?? 'No se pudo actualizar el estado')
            //Restaurar visualmente el select
            e.target.value = item.status
        }
    }
    //Estilo visual segun el estado actual del item, con un estilo por defecto
    const statusStyle = orderStatusColors[item.status] ?? {bg: 'border-yellow-50', border: 'border-yellow-200', accent: 'bg-yellow-300'}
    const statusLabel = orderStatusOptions.find(s => s.value === item.status)?.label ?? item.status
    //render
    return (
        <>
            <div className="relative h-full">
                {/*Cinta adhesiva*/}
                <div className="absolute -top-3 left-1/2 -translate-x-1/2 z-10 w-20 h-6 bg-yellow-100/80 border border-yellow-200/60 shadow-sm -rotate-3" />
                <div
                    className={`relative shadow-md ${statusStyle.bg} border ${statusStyle.border}`}
                    style={{
                        backgroundImage: 'repeating-linear-gradient(transparent, transparent 27px, rgba(0,0,0,0) 28px)',
                        backgroundPosition: '0 8px',
                        clipPath: 'polygon(0 0, calc(100% - 22px) 0, 100% 22px, 100% 100%, 0 100%)'
                    }}
                >
                    {/*Referencia a la orden y usuario*/}
                    <div className="px-6 pt-8 pb-3 flex justify-between items-start text-sm">
                        <p className="text-xs uppercase tracking-wide text-gray-700">
                            ID #{item.id} - Usuario: {' '}
                            <span className="font-semibold">
                                {item.order.client_name} - {item.order.client_office}
                            </span>
                        </p>
                        {/*Contacto del cliente (solo si la orden lo tiene)*/}
                        {(item.order.client_email || item.order.client_phone) && (
                            <p className="text-xs text-gray-700 text-right normal-case">
                                {item.order.client_email && <span className="block break-all">Correo: {item.order.client_email}</span>}
                                {item.order.client_phone && <span className="block">Teléfono: {item.order.client_phone}</span>}
                            </p>
                        )}
                    </div>
                    {/*Contenido principal*/}
                    <div className="px-6 py-2">
                        {/*Nombre del servicio*/}
                        <h3 className="text-lg font-bold mb-3">
                            {item.name}
                        </h3>
                        {/*Detalles mas descripcion*/}
                        <div className="grid grid-cols-1 md:grid-cols-[2fr_3fr] gap-5">
                            {/*Detalles del item*/}
                            <div className="space-y-2">
                                <div className="flex items-center gap-2">
                                    <span className="text-sm font-semibold text-gray-600">
                                        Prioridad:
                                    </span>
                                    <span className="text-sm font-bold text-gray-900">
                                        {item.priority}
                                    </span>
                                </div>
                                <div className="flex items-center gap-2">
                                    <span className="text-sm font-semibold text-gray-600">
                                        Cantidad de Equipos:
                                    </span>
                                    <span className="text-sm font-bold text-gray-900">
                                        {item.quantity}
                                    </span>
                                </div>
                            </div>
                            {/*Descricion*/}
                            <div className="border-l border-gray-300 pl-5">
                                <p className="text-xs font-semibold uppercase tracking-wide text-gray-500 mb-1">
                                    Descripción
                                </p>
                                {item.description ? (
                                    <p className="text-sm text-gray-800 italic whitespace-pre-line">
                                        "{item.description.replace(/<br\s*\/?>/gi, '\n')}"
                                    </p>
                                ) : (
                                    <p className="text-sm text-gray-400 italic">
                                        Sin descripción
                                    </p>
                                )}
                            </div>
                            {/*Boton para ver imagenes*/}
                            {item.images && item.images.length > 0 && (
                                <button
                                    type="button"
                                    onClick={() => openGallery(item)}
                                    className="shrink-0 px-3 py-1.5 rounded-md bg-gray-500 text-xs font-semibold hover:bg-gray-300 transition cursor-pointer"
                                >
                                    Ver imágenes ({item.images.length})
                                </button>
                            )}
                        </div>
                        {/*Solución aplicada*/}
                        {item.status === "resolved" && isAssignedToCurrentUser && (
                            <div className="mt-4 rounded-md border border-blue-200 bg-blue-50/50 px-4 py-3">
                                <label 
                                    htmlFor={`solution-${item.id}`}
                                    className="mb-2 block text-sm font-semibold text-gray-700"
                                >
                                    Solución aplicada:
                                </label>
                                <textarea
                                    id={`solution-${item.id}`}
                                    value={solution}
                                    onChange={(e) => setSolution(e.target.value)}
                                    placeholder="Describe la solucion aplicada al problema..."
                                    rows={4}
                                    className="w-full resize-y rounded-md border border-gray-300 bg-white p-3 text-sm text-gray-800 outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-200"
                                />
                            </div>
                        )}
                        {/*Solución guardada*/}
                        {item.status === 'closed' && item.solution && (
                            <div className="mt-4 rounded-md border border-green-200 bg-green-50/50 px-4 py-3">
                                <span className="mb-2 block text-sm font-semibold text-gray-700">
                                    Solución aplicada: 
                                </span>
                                <div className="rounded-md border border-gray-200 bg-white p-3 text-sm text-gray-800 whitespace-pre-wrap">
                                    {item.solution}
                                </div>
                            </div>
                        )}
                        {/*Información de asignaciones RCU Core*/}
                        {(isAssigned || assignments.length > 0) && (
                            <div className="mt-4 rounded-md border border-black/10 bg-white/40 px-4 py-3">

                                {/* Información legacy */}
                                {isAssigned && (
                                    <>
                                        <div className="flex items-center gap-2">
                                            <span className="text-xs font-semibold uppercase tracking-wide text-gray-600">
                                                Asignado a:
                                            </span>
                                            <span className="text-sm font-bold text-gray-900">
                                                {item.assigned_staff_name || "Staff"}
                                            </span>
                                        </div>

                                        {item.assigned_at && (
                                            <div className="mt-2 flex items-center gap-2">
                                                <span className="text-xs font-semibold uppercase tracking-wide text-gray-600">
                                                    Fecha de asignación:
                                                </span>
                                                <span className="text-sm text-gray-800">
                                                    {formatDateTime(item.assigned_at)}
                                                </span>
                                            </div>
                                        )}
                                    </>
                                )}

                                {/* Lista de técnicos RCU Core */}
                                {assignments.length > 0 && (
                                    <div className="mt-3 border-t border-black/10 pt-3">
                                        <h4 className="mb-3 text-xs font-bold uppercase tracking-wide text-gray-700">
                                            Técnicos participantes ({assignments.length})
                                        </h4>

                                        <div className="space-y-3">
                                            {assignments.map(assignment => {
                                                const isOwn = assignment.is_assigned_to_current_user
                                                const isActive = assignment.assignment_status === "active"
                                                const isAccepted = assignment.assignment_status === "accepted"
                                                const isCompleted = assignment.assignment_status === "completed"
                                                const isRemoved = assignment.assignment_status === "removed"

                                                const statusLabel =
                                                    isActive ? "Pendiente de aceptación" :
                                                    isAccepted ? "Aceptada" :
                                                    isCompleted ? "Participación completada" :
                                                    isRemoved ? "Retirada" :
                                                    assignment.assignment_status

                                                return (
                                                    <div
                                                        key={assignment.id}
                                                        className="rounded-md border border-gray-200 bg-white p-3"
                                                    >
                                                        <div className="flex flex-wrap items-center justify-between gap-2">
                                                            <div>
                                                                <p className="text-sm font-semibold text-gray-900">
                                                                    {assignment.staff_name}
                                                                    {isOwn && (
                                                                        <span className="ml-2 text-xs text-blue-600">
                                                                            (Tú)
                                                                        </span>
                                                                    )}
                                                                </p>

                                                                <p className="mt-1 text-xs text-gray-600">
                                                                    Estado: {statusLabel}
                                                                </p>
                                                            </div>
                                                        </div>

                                                        {assignment.assigned_at && (
                                                            <p className="mt-2 text-xs text-gray-500">
                                                                Asignado: {formatDateTime(assignment.assigned_at)}
                                                            </p>
                                                        )}

                                                        {assignment.accepted_at && (
                                                            <p className="mt-1 text-xs text-gray-500">
                                                                Aceptado: {formatDateTime(assignment.accepted_at)}
                                                            </p>
                                                        )}

                                                        {assignment.ended_at && (
                                                            <p className="mt-1 text-xs text-gray-500">
                                                                Finalizado: {formatDateTime(assignment.ended_at)}
                                                            </p>
                                                        )}

                                                        {/* Acciones exclusivas del técnico propietario */}
                                                        {isOwn && (isActive || isAccepted) && (
                                                            <div className="mt-3 flex flex-wrap gap-2">

                                                                {isActive && (
                                                                    <>
                                                                        <button
                                                                            type="button"
                                                                            disabled={assignmentAction !== null}
                                                                            onClick={() =>
                                                                                handleAssignmentAction(
                                                                                    assignment.id,
                                                                                    "accept"
                                                                                )
                                                                            }
                                                                            className="rounded-md bg-blue-600 px-3 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
                                                                        >
                                                                            {assignmentAction === `accept-${assignment.id}`
                                                                                ? "Aceptando..."
                                                                                : "Aceptar asignación"}
                                                                        </button>

                                                                        <button
                                                                            type="button"
                                                                            disabled={assignmentAction !== null}
                                                                            onClick={() =>
                                                                                handleAssignmentAction(
                                                                                    assignment.id,
                                                                                    "withdraw"
                                                                                )
                                                                            }
                                                                            className="rounded-md bg-gray-500 px-3 py-2 text-xs font-semibold text-white hover:bg-gray-600 disabled:opacity-50"
                                                                        >
                                                                            {assignmentAction === `withdraw-${assignment.id}`
                                                                                ? "Retirando..."
                                                                                : "Retirar asignación"}
                                                                        </button>
                                                                    </>
                                                                )}

                                                                {isAccepted && (
                                                                    <button
                                                                        type="button"
                                                                        disabled={assignmentAction !== null}
                                                                        onClick={() =>
                                                                            handleAssignmentAction(
                                                                                assignment.id,
                                                                                "complete"
                                                                            )
                                                                        }
                                                                        className="rounded-md bg-green-600 px-3 py-2 text-xs font-semibold text-white hover:bg-green-700 disabled:opacity-50"
                                                                    >
                                                                        {assignmentAction === `complete-${assignment.id}`
                                                                            ? "Completando..."
                                                                            : "Completar participación"}
                                                                    </button>
                                                                )}
                                                            </div>
                                                        )}
                                                    </div>
                                                )
                                            })}
                                        </div>
                                    </div>
                                )}

                                {/* Fecha de resolución global */}
                                {item.resolved_at && (
                                    <div className="mt-3 flex items-center gap-2">
                                        <span className="text-xs font-semibold uppercase tracking-wide text-gray-600">
                                            Resuelto:
                                        </span>
                                        <span className="text-sm text-gray-800">
                                            {formatDateTime(item.resolved_at)}
                                        </span>
                                    </div>
                                )}

                                {/* Fecha de cancelación global */}
                                {item.status === "cancelled" && item.cancelled_at && (
                                    <div className="mt-2 flex items-center gap-2">
                                        <span className="text-xs font-semibold uppercase tracking-wide text-gray-600">
                                            Hora de cancelación:
                                        </span>
                                        <span className="text-sm text-gray-800">
                                            {formatDateTime(item.cancelled_at)}
                                        </span>
                                    </div>
                                )}

                                {isAssignedToAnotherStaff && !hasOwnActiveOrAcceptedAssignment && (
                                    <p className="mt-2 text-xs italic text-gray-500">
                                        Este Item tiene una asignación legacy a otro técnico.
                                    </p>
                                )}
                            </div>
                        )}
                    </div>
                    {/*Area inferior*/}
                    {/*Selector para cambiar el estado del item*/}
                    <div className="px-6 pt-3 pb-6 flex border-t border-black/10 mt-3">
                        {/*Item pendiente sin asignar*/}
                        {item.status === "pending" && !isAssigned && (
                            <div className="flex items-center gap-4">
                                <button
                                    type="button"
                                    onClick={handleAssign}
                                    disabled={!canAssign}
                                    className="rounded-lg border border-green-600 bg-green-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-green-700 disabled:cursor-not-allowed disabled:opacity-50"
                                >
                                    {isAssigning
                                        ? "Asignando..."
                                        : "Asignarme"
                                    }
                                </button>
                            </div>
                        )}
                        {/*Item asignado o con otro estado*/}
                        {(item.status !== "pending" || isAssigned || assignments.length > 0) && (
                            <div className="flex items-center">
                                <div className="flex flex-col gap-2">
                                    <label 
                                        htmlFor={`status-${item.id}`}
                                        className="text-xs py-2.5 px-2 font-semibold uppercase tracking-wide"
                                    >
                                        Estado:
                                    </label>
                                </div>

                                <select
                                    id={`status-${item.id}`}
                                    onChange={handleChange}
                                    value={item.status}
                                    disabled={!canChangeStatus} 
                                    title={isAssignedToAnotherStaff
                                        ? `Asignado a ${item.assigned_staff_name || "otro staff"}`
                                        : `Estado actual: ${statusLabel}`
                                    } 
                                    className={`w-max rounded-lg border px-3 py-2 text-sm font-semibold cursor-pointer outline-none transition
                                        ${statusStyle.border}
                                        ${statusStyle.bg}
                                        ${
                                            canChangeStatus
                                                ? "cursor-pointer"
                                                : "cursor-not-allowed opacity-60"
                                        }
                                    `}
                                >
                                    {orderStatusOptions.map(s => <option key={s.value} value={s.value}>{s.label}</option>)}
                                </select>
                            </div>
                        )}
                    </div>
                </div>
            </div>
            {/*Modal de imágenes*/}
            {selectedItem && (
                <ImageGalleryModal
                    item={selectedItem}
                    currentImageIndex={currentImageIndex}
                    setCurrentImageIndex={setCurrentImageIndex}
                    onClose={() => setSelectedItem(null)}
                />
            )}
        </>
    )
}