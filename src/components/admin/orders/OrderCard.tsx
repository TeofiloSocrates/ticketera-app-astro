//src/components/admin/orders/OrderCard.tsx
import type { OrderContent } from "@/types"
import { orderStatusOptions, orderStatusColors } from '@/utils/constants'
import type { KeyedMutator } from "swr"
import { useEffect, useState } from "react"
import ImageGalleryModal from "@/components/ui/ImageGalleryModal"
import { formatDateTime } from "@/utils/date"
import { actions } from "astro:actions"

type Props = {
  order: OrderContent
  //funcion de SWR para revalidar/refrescar la lista de órdenes
  mutate: KeyedMutator<OrderContent[]>
}
//Tarjeta de las Ordenes con sus items
export default function OrderCard({order, mutate}: Props) {
  //Item cuyas imágenes se estan mostrando en el modal
  const [selectedItem, setSelectedItem] = useState<OrderContent["items"][number] | null>(null)
  const [currentImageIndex, setCurrentImageIndex] = useState(0)
  // Técnicos disponibles para asignar
  const [staffUsers, setStaffUsers] = useState<{ id: number; name: string }[]>([])
  const [staffLoading, setStaffLoading] = useState(false)
  // Técnico seleccionado por cada Item
  const [selectedStaff, setSelectedStaff] = useState<Record<number, number | "">>({})
  const [assigningItem, setAssigningItem] = useState<number | null>(null)
  const [removingAssignment, setRemovingAssignment] = useState<number | null>(null)
  const [savingPriority, setSavingPriority] = useState<number | null>(null)
  const [priorityMessage, setPriorityMessage] = useState("")
  // Mensajes de operación
  const [assignmentMessage, setAssignmentMessage] = useState("")
  // Cargar técnicos disponibles
  useEffect(() => {
    let active = true
    const loadStaff = async () => {
      setStaffLoading(true)
      const result = await actions.orders.getStaffUsers({})
      if (!active) return
      if (!result.error) {
        setStaffUsers(result.data as { id: number; name: string }[])
      } else {
        setAssignmentMessage(result.error.message)
      }
      setStaffLoading(false)
    }
    loadStaff()
    return () => {
      active = false
    }
  }, [])
  // Asignar un técnico al Item
  const handleAssignStaff = async (itemId: number) => {
    const staffId = selectedStaff[itemId]
    if (!staffId) {
      setAssignmentMessage("Selecciona un técnico.")
      return
    }
    setAssigningItem(itemId)
    setAssignmentMessage("")
    const result = await actions.orders.assignStaff({
      id: itemId,
      staff_user_id: staffId
    })
    if (result.error) {
      setAssignmentMessage(result.error.message)
    } else {
      setAssignmentMessage(result.data.message)
      setSelectedStaff(prev => ({ ...prev, [itemId]: "" }))
      await mutate()
    }
    setAssigningItem(null)
  }
  // Actualizar prioridad antes de que el ticket haya sido asignado alguna vez.
  const handlePriorityChange = async (itemId: number, priority: string) => {
    setSavingPriority(itemId)
    setPriorityMessage("")
    const result = await actions.orders.updateItemPriority({ id: itemId, priority: priority as "Baja" | "Normal" | "Alta" | "Crítica" })
    if (result.error) {
      setPriorityMessage(result.error.message)
    } else {
      setPriorityMessage(result.data.message)
      await mutate()
    }
    setSavingPriority(null)
  }
  // Retirar un técnico de un Item
  const handleRemoveAssignment = async (assignmentId: number) => {
    const confirmed = window.confirm(
      "¿Estás seguro de que deseas retirar esta asignación?"
    )
    if (!confirmed) return
    setRemovingAssignment(assignmentId)
    setAssignmentMessage("")
    const result = await actions.orders.removeAssignment({
      assignmentId,
      reason: "Retirada por administración"
    })
    if (result.error) {
      setAssignmentMessage(result.error.message)
    } else {
      setAssignmentMessage(result.data.message)
      await mutate()
    }
    setRemovingAssignment(null)
  }
  //Abrir el modal reseteado
  const openGallery =(item: OrderContent["items"][number]) => {
    setSelectedItem(item)
    setCurrentImageIndex(0)
  }

  //Estilos según el estado de la orden: usa un estilo por defecto si no coincide
  const statusStyle = orderStatusColors[order.status] ?? {bg: 'bg-yellow-50', border: 'border-yellow-200', accent: 'bg-yellow-300'}
  //Etiqueta legible del estado; si no se encuentra en las opciones,muestra un valor crudo
  const statusLabel = orderStatusOptions.find(s => s.value === order.status)?.label ?? order.status
  return (
    //Contenedor con ligera rotacion tipo "nota adhesiva" que se ebdereza al hacer hover
    <>
      {/*Tarjeta de la Orden*/}
      <div className="relative">
        {/*Cinta Adeshiva*/}
        <div className="absolute -top-3 left-1/2 -translate-x-1/2 z-10 w-20 h-6 bg-yellow-100/80 border border-yellow-200/60 shadow-sm -rotate-3" />
        <div
          className={`relative shadow-md ${statusStyle.bg} border ${statusStyle.border}`}
          style={{
            //Simula lineas horizontales tipo "papel rayado"
            backgroundImage: 'repeating-linear-gradient(transparent, transparent 27px, rgba(0,0,0,0.06) 28px)',
            backgroundPosition: '0 8px',
            //Recorta la esquina superior derecha simulando un doblez de papel
            clipPath: 'polygon(0 0, calc(100% - 22px) 0, 100% 22px, 100% 100%, 0 100%)'
          }}
        >
          {/*Encabezado: ID del ticket y nombre del usuario*/}
          <div className="px-6 pt-8 pb-3 flex justify-between items-start text-sm">
            <p className="text-xs uppercase tracking-wide text-gray-500">ID de la Orden:{' '} <span className='font-black'>{order.id}</span></p>
            <div className='text-rigth font-semibold text-gray-700'>
              <p>Usuario: {order.name} - {order.office}</p>
              {order.email && <p className='text-xs font-normal break-all'>Correo: {order.email}</p>}
              {order.phone && <p className='text-xs font-normal'>Teléfono: {order.phone}</p>}
            </div>
          </div>
          {/*Lista de Items de la orden*/}
          {order.items && order.items.length > 0 && (
            <div className="px-6 pb-4 space-y-2">
              {order.items.map(item => (
                <div key={item.id} className="flex items-center justify-between gap-3 text-sm bg-white/60 rounded-md p-2 border border-black/5">
                  {/*Información principal del item*/}
                  <div className="flex-1 min-w-0">
                    {/*Nombre del servicio*/}
                    <div className="flex justify-between font-medium text-gray-700 items-center">
                      <p>Servicio: {item.name}</p>
                      <p>Id item: {item.id}</p>
                    </div>
                    {/*Cantidad de Equipos*/}
                    <div className="mt-1 flex items-center gap-1">
                      <span className="text-xs font-semibold text-gray-600">Cantidad de Equipos: </span>
                      <span className="text-xs font-bold text-gray-900">{item.quantity}</span>
                    </div>
                    {/* Prioridad: editable únicamente antes de la primera asignación. */}
                    <div className="mt-2 flex flex-wrap items-center gap-2">
                      <label htmlFor={`priority-${item.id}`} className="text-xs font-semibold text-gray-600">
                        Prioridad:
                      </label>
                      <select
                        id={`priority-${item.id}`}
                        value={item.priority === "Mediana" ? "Normal" : item.priority === "Critica" ? "Crítica" : (item.priority || "Normal")}
                        onChange={event => handlePriorityChange(item.id, event.target.value)}
                        disabled={
                          savingPriority === item.id ||
                          (item.assignments?.length ?? 0) > 0 ||
                          item.assigned_staff !== null ||
                          Boolean(item.assigned_at) ||
                          item.status === "closed" ||
                          item.status === "cancelled"
                        }
                        title={(item.assignments?.length ?? 0) > 0 || item.assigned_staff !== null || Boolean(item.assigned_at)
                          ? "La prioridad queda bloqueada después de la primera asignación."
                          : "Selecciona la prioridad del ticket."}
                        className="rounded-md border border-gray-300 bg-white px-2 py-1 text-xs font-semibold disabled:cursor-not-allowed disabled:bg-gray-100 disabled:text-gray-500"
                      >
                        {["Baja", "Normal", "Alta", "Crítica"].map(option => (
                          <option key={option} value={option}>{option}</option>
                        ))}
                      </select>
                      {(item.assignments?.length ?? 0) > 0 || item.assigned_staff !== null || Boolean(item.assigned_at) ? (
                        <span className="text-xs text-gray-500">Bloqueada: ya fue asignado.</span>
                      ) : null}
                      {savingPriority === item.id && <span className="text-xs text-gray-500">Guardando...</span>}
                    </div>
                    {/*Descripcion del item*/}
                    <div>
                      {item.description && (
                        <p className="mt-1 text-xs text-black italic whitespace-pre-line">"{item.description.replace(/<br\s*\/?>/gi, '\n')}"</p>
                      )}
                    </div>
                    <div>
                      {/*Solución aplicada*/}
                      {item.status === 'closed' && item.solution && (
                        <div className="mt-3 rounded-md border border-green-200 bg-green-50/60 p-3">
                          <span className="block text-xs font-semibold uppercase tracking-wide text-gray-600">
                            Solución aplicada:
                          </span>
                          <p className="mt-1 text-xs text-gray-800 whitespace-pre-wrap">
                            {item.solution}
                          </p>
                        </div>
                      )}
                    </div>
                    {/*Información de asignación*/}
                    <div className="mt-3 border-t border-gray-200 pt-3">
                      <p className="text-xs font-bold uppercase tracking-wide text-gray-600 mb-2">
                        Técnicos asignados
                      </p>
                      {item.assignments?.length ? (
                        <div className="space-y-2">
                          {item.assignments.map(assignment => (
                            <div
                              key={assignment.id}
                              className="flex flex-wrap items-center justify-between gap-2 rounded-md bg-gray-50 border border-gray-200 p-2"
                            >
                              <div>
                                <p className="text-xs font-semibold text-gray-800">
                                  {assignment.staff_name}
                                </p>
                                <p className="text-xs text-gray-500">
                                  Estado: {assignment.assignment_status}
                                </p>

                                {assignment.assigned_at && (
                                  <p className="text-xs text-gray-500">
                                    Asignado: {formatDateTime(assignment.assigned_at)}
                                  </p>
                                )}
                              </div>
                              {(assignment.assignment_status === "active" ||
                                assignment.assignment_status === "accepted") && (
                                <button
                                  type="button"
                                  disabled={removingAssignment === assignment.id}
                                  onClick={() => handleRemoveAssignment(assignment.id)}
                                  className="rounded bg-red-100 px-2 py-1 text-xs font-semibold text-red-700 hover:bg-red-200 disabled:opacity-50"
                                >
                                  {removingAssignment === assignment.id
                                    ? "Retirando..."
                                    : "Retirar"}
                                </button>
                              )}
                            </div>
                          ))}
                        </div>
                      ) : (
                        <p className="text-xs italic text-gray-400">
                          No hay asignaciones registradas en RCU Core.
                        </p>
                      )}
                      {/* Asignar otro técnico */}
                      {item.status !== "closed" && item.status !== "cancelled" && (
                        <div className="mt-3 flex flex-wrap items-center gap-2">
                          <select
                            value={selectedStaff[item.id] ?? ""}
                            onChange={event =>
                              setSelectedStaff(prev => ({
                                ...prev,
                                [item.id]: event.target.value
                                  ? Number(event.target.value)
                                  : ""
                              }))
                            }
                            disabled={staffLoading || assigningItem === item.id}
                            className="min-w-0 flex-1 rounded-md border border-gray-300 bg-white px-2 py-2 text-xs"
                          >
                            <option value="">
                              {staffLoading ? "Cargando técnicos..." : "Seleccionar técnico"}
                            </option>
                            {staffUsers.map(staff => (
                              <option key={staff.id} value={staff.id}>
                                {staff.name}
                              </option>
                            ))}
                          </select>
                          <button
                            type="button"
                            disabled={
                              !selectedStaff[item.id] ||
                              assigningItem === item.id ||
                              staffLoading
                            }
                            onClick={() => handleAssignStaff(item.id)}
                            className="rounded-md bg-blue-600 px-3 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
                          >
                            {assigningItem === item.id ? "Asignando..." : "Asignar"}
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                  {/*Estado + imágenes*/}
                  <div className="grid grid-cols-1 gap-3">
                    {/*Bage con estado del item individual*/}
                    <span className={`inline-block px-2 py-1 rounded-md text-xs font-bold ${orderStatusColors[item.status]?.accent ?? 'bg-gray-200'} ${orderStatusColors[item.status]?.text ?? 'text-gray-700'}`}>
                      {orderStatusOptions.find(s => s.value === item.status)?.label ?? item.status}
                    </span>

                    {/*Boton para ver imágenes*/}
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
                </div>
              ))}
            </div>
          )}
          {(assignmentMessage || priorityMessage) && (
            <div className="mx-6 mb-3 rounded-md border border-blue-200 bg-blue-50 p-2 text-xs text-blue-800">
              {priorityMessage || assignmentMessage}
            </div>
          )}
          {/*Pie de la tarjeta*/}
          <div className="px-6 pt-3 pb-6 flex items-center justify-between gap-4 border-t border-black/10 mt-2">
            <div className="flex flex-col gap-1.5">
              {/*Estado de la orden*/}
              <span className={`inline-block w-fit px-2 py-0.5 rounded text-xs font-bold ${statusStyle.accent} ${statusStyle.text}`}>
                {statusLabel}
              </span>
            </div>
            {/*Total*/}
            <p className="text-right">
                <span className="block text-xs uppercase tracking-wide text-gray-500">Total de Equipos</span>
                <span className="text-xl font-black text-amber-600">
                  {order.total}
                </span>
            </p>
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