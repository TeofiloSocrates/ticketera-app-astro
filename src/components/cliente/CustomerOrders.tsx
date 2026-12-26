//src/components/cliente/CustomerOrders.tsx
import { useCallback, useEffect, useState } from 'react';
import { actions } from 'astro:actions';

type OrderItem = {
  id: number;
  title: string;
  service_id: number;
  status: string;
  priority: string;
  quantity: number;
  description: string;
  created_at: string;
  resolved_at: string;
  cancelled_at: string;
  solution: string;
  has_images: boolean;
  image_ids: number[];
};

type CustomerOrder = {
  id: number;
  created_at: string;
  status: string;
  description: string;
  total: number;
  items_count: number;
  items: OrderItem[];
};

const STATUS_LABELS: Record<string, string> = {
  pending: 'Pendiente',
  assigned: 'Asignado',
  in_progress: 'En atención',
  resolved: 'Resuelto',
  closed: 'Cerrado',
  cancelled: 'Cancelado',
  completed: 'Completado',
};

function formatStatus(status: string) {
  return STATUS_LABELS[status] ?? status;
}

function formatDate(value: string) {
  if (!value) return 'No disponible';

  const date = new Date(value.replace(' ', 'T'));

  if (Number.isNaN(date.getTime())) return value;

  return new Intl.DateTimeFormat('es-PE', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(date);
}
function getPrivateImageUrl(
  orderId: number,
  itemId: number,
  imageId: number
) {
  const baseUrl = import.meta.env.BASE_URL.endsWith('/')
    ? import.meta.env.BASE_URL
    : `${import.meta.env.BASE_URL}/`;

  return `${baseUrl}api/customer/orders/${orderId}/items/${itemId}/images/${imageId}`;
}

function statusStyle(status: string) {
  switch (status) {
    case 'closed':
    case 'completed':
      return 'bg-green-100 text-green-800';
    case 'cancelled':
      return 'bg-red-100 text-red-800';
    case 'in_progress':
    case 'assigned':
      return 'bg-blue-100 text-blue-800';
    case 'resolved':
      return 'bg-purple-100 text-purple-800';
    default:
      return 'bg-yellow-100 text-yellow-800';
  }
}

function StatusBadge({ status }: { status: string }) {
  return (
    <span className={`inline-block rounded-full px-3 py-1 text-sm font-semibold ${statusStyle(status)}`}>
      {formatStatus(status)}
    </span>
  );
}

function Info({
  label,
  value,
}: {
  label: string;
  value: string | number;
}) {
  return (
    <div>
      <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">
        {label}
      </p>
      <p className="mt-1 whitespace-pre-wrap wrap-break-word text-sm text-gray-900">
        {value === '' || value === null ? 'No disponible' : value}
      </p>
    </div>
  );
}

export default function CustomerOrders() {
  const [orders, setOrders] = useState<CustomerOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [selectedOrderId, setSelectedOrderId] = useState<number | null>(null);
  const [selectedTicketId, setSelectedTicketId] = useState<number | null>(null);

  const loadOrders = useCallback(async () => {
    setLoading(true);
    setError('');

    try {
      const result = await actions.customer.getOrders({});

      if (result.error) {
        setError(result.error.message || 'No se pudieron consultar tus órdenes.');
        return;
      }

      setOrders(result.data.orders);
    } catch {
      setError('Ocurrió un error al conectar con el servicio de seguimiento.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadOrders();
  }, [loadOrders]);

  const selectedOrder = orders.find(
    (order) => order.id === selectedOrderId
  );

  const selectedTicket = selectedOrder?.items.find(
    (item) => item.id === selectedTicketId
  );

  const goToOrder = (orderId: number) => {
    setSelectedOrderId(orderId);
    setSelectedTicketId(null);
  };

  const goToTicket = (ticketId: number) => {
    setSelectedTicketId(ticketId);
  };

  const goToOrders = () => {
    setSelectedOrderId(null);
    setSelectedTicketId(null);
  };

  const goToOrderDetail = () => {
    setSelectedTicketId(null);
  };

  if (loading) {
    return (
      <section className="mx-auto max-w-5xl p-6 text-center">
        <p className="text-gray-600">Consultando tus órdenes...</p>
      </section>
    );
  }

  if (error) {
    return (
      <section className="mx-auto max-w-5xl p-6">
        <div role="alert" className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          {error}
          <button
            type="button"
            onClick={() => void loadOrders()}
            className="ml-2 font-bold underline"
          >
            Reintentar
          </button>
        </div>
      </section>
    );
  }

  // DETALLE INDIVIDUAL DEL TICKET
  if (selectedOrder && selectedTicket) {
    return (
      <section className="mx-auto max-w-5xl space-y-6 p-4 sm:p-6">
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={goToOrderDetail}
            className="font-semibold text-orange-700 hover:text-orange-800"
          >
            ← Volver a la orden #{selectedOrder.id}
          </button>
        </div>

        <article className="overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm">
          <header className="flex flex-wrap items-center justify-between gap-3 border-b border-gray-200 bg-gray-50 p-5">
            <div>
              <p className="text-sm text-gray-500">
                Orden #{selectedOrder.id}
              </p>
              <h1 className="text-2xl font-bold text-gray-900">
                Ticket #{selectedTicket.id}
              </h1>
            </div>
            <StatusBadge status={selectedTicket.status} />
          </header>

          <div className="space-y-6 p-5">
            <section>
              <h2 className="mb-4 text-lg font-bold text-gray-900">
                Información del ticket
              </h2>

              <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
                <Info label="Número de ticket" value={selectedTicket.id} />
                <Info label="Servicio (ID)" value={selectedTicket.service_id} />
                <Info label="Estado" value={formatStatus(selectedTicket.status)} />
                <Info label="Prioridad" value={selectedTicket.priority || 'No especificada'} />
                <Info label="Cantidad" value={selectedTicket.quantity} />
                <Info label="Fecha de creación" value={formatDate(selectedTicket.created_at)} />
              </div>
            </section>

            <section className="border-t border-gray-200 pt-5">
              <h2 className="mb-3 text-lg font-bold text-gray-900">
                Descripción del problema
              </h2>
              <p className="whitespace-pre-wrap rounded-lg bg-gray-50 p-4 text-sm leading-relaxed text-gray-700">
                {selectedTicket.description || 'Sin descripción registrada.'}
              </p>
            </section>

            {selectedTicket.status === 'resolved' && (
              <section className="rounded-lg border border-purple-200 bg-purple-50 p-4">
                <h2 className="font-bold text-purple-900">
                  Solución registrada
                </h2>
                <p className="mt-2 whitespace-pre-wrap text-sm text-purple-900">
                  {selectedTicket.solution || 'No se ha registrado una solución.'}
                </p>
                <p className="mt-3 text-xs text-purple-700">
                  Fecha de resolución: {formatDate(selectedTicket.resolved_at)}
                </p>
              </section>
            )}

            {selectedTicket.status === 'closed' && (
              <section className="rounded-lg border border-green-200 bg-green-50 p-4">
                <h2 className="font-bold text-green-900">
                  Ticket cerrado
                </h2>
                <p className="mt-2 whitespace-pre-wrap text-sm text-green-900">
                  {selectedTicket.solution || 'No se ha registrado una solución.'}
                </p>
                <p className="mt-3 text-xs text-green-700">
                  Fecha de resolución: {formatDate(selectedTicket.resolved_at)}
                </p>
              </section>
            )}

            {selectedTicket.status === 'cancelled' && (
              <section className="rounded-lg border border-red-200 bg-red-50 p-4">
                <h2 className="font-bold text-red-900">
                  Ticket cancelado
                </h2>
                <p className="mt-2 whitespace-pre-wrap text-sm text-red-900">
                  {selectedTicket.solution || 'Sin información adicional.'}
                </p>
                <p className="mt-3 text-xs text-red-700">
                  Fecha de cancelación: {formatDate(selectedTicket.cancelled_at)}
                </p>
              </section>
            )}

            {selectedTicket.has_images && (
              <section className="rounded-lg border border-gray-200 p-4">
                <h2 className="font-bold text-gray-900">
                  Archivos adjuntos
                </h2>

                {selectedTicket.image_ids?.length ? (
                  <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                    {selectedTicket.image_ids.map((imageId, index) => (
                      <figure
                        key={imageId}
                        className="overflow-hidden rounded-lg border border-gray-200 bg-gray-50"
                      >
                        <a
                          href={getPrivateImageUrl(
                            selectedOrder.id,
                            selectedTicket.id,
                            imageId
                          )}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="block"
                        >
                          <img
                            src={getPrivateImageUrl(
                              selectedOrder.id,
                              selectedTicket.id,
                              imageId
                            )}
                            alt={`Imagen adjunta ${index + 1} del ticket ${selectedTicket.id}`}
                            loading="lazy"
                            className="h-56 w-full object-contain"
                          />
                        </a>

                        <figcaption className="border-t border-gray-200 px-3 py-2 text-xs text-gray-500">
                          Imagen {index + 1}
                        </figcaption>
                      </figure>
                    ))}
                  </div>
                ) : (
                  <p className="mt-2 text-sm text-gray-600">
                    No se encontraron imágenes disponibles para este ticket.
                  </p>
                )}
              </section>
            )}
          </div>
        </article>
      </section>
    );
  }

  // DETALLE DE LA ORDEN
  if (selectedOrder) {
    return (
      <section className="mx-auto max-w-5xl space-y-6 p-4 sm:p-6">
        <button
          type="button"
          onClick={goToOrders}
          className="font-semibold text-orange-700 hover:text-orange-800"
        >
          ← Volver a mis órdenes
        </button>

        <article className="overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm">
          <header className="flex flex-wrap items-center justify-between gap-3 border-b border-gray-200 bg-gray-50 p-5">
            <div>
              <p className="text-sm text-gray-500">Detalle de seguimiento</p>
              <h1 className="text-2xl font-bold text-gray-900">
                Orden #{selectedOrder.id}
              </h1>
            </div>
            <StatusBadge status={selectedOrder.status} />
          </header>

          <div className="space-y-6 p-5">
            <section>
              <h2 className="mb-4 text-lg font-bold text-gray-900">
                Información de la orden
              </h2>

              <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
                <Info label="Número de orden" value={selectedOrder.id} />
                <Info label="Estado" value={formatStatus(selectedOrder.status)} />
                <Info label="Fecha de creación" value={formatDate(selectedOrder.created_at)} />
                <Info label="Cantidad de tickets" value={selectedOrder.items_count} />
                <Info label="Total" value={selectedOrder.total} />
              </div>

              <div className="mt-5">
                <Info
                  label="Descripción de la orden"
                  value={selectedOrder.description || 'Sin descripción registrada.'}
                />
              </div>
            </section>

            <section className="border-t border-gray-200 pt-5">
              <h2 className="mb-4 text-lg font-bold text-gray-900">
                Tickets de esta orden
              </h2>

              {selectedOrder.items.length === 0 ? (
                <p className="text-sm text-gray-500">
                  No hay tickets disponibles.
                </p>
              ) : (
                <div className="space-y-3">
                  {selectedOrder.items.map((item) => (
                    <div
                      key={item.id}
                      className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-gray-200 p-4"
                    >
                      <div className="min-w-0 flex-1">
                        <h3 className="font-bold text-gray-900">
                          Ticket #{item.id}
                        </h3>
                        <p className="mt-1 line-clamp-2 text-sm text-gray-600">
                          {item.description || item.title}
                        </p>
                        <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-gray-500">
                          <span>Prioridad: {item.priority || 'No especificada'}</span>
                          <span>·</span>
                          <span>Cantidad: {item.quantity}</span>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-3">
                        <StatusBadge status={item.status} />
                        <button
                          type="button"
                          onClick={() => goToTicket(item.id)}
                          className="rounded-lg bg-orange-600 px-4 py-2 text-sm font-semibold text-white hover:bg-orange-700"
                        >
                          Ver detalle
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        </article>
      </section>
    );
  }

  // LISTADO DE ÓRDENES
  return (
    <section className="mx-auto max-w-5xl space-y-6 p-4 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">
            Seguimiento de mis órdenes
          </h1>
          <p className="mt-1 text-sm text-gray-600">
            Consulta el estado de tus órdenes y tickets.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void loadOrders()}
          className="rounded-lg bg-orange-600 px-4 py-2 font-semibold text-white hover:bg-orange-700"
        >
          Actualizar
        </button>
      </div>

      {orders.length === 0 ? (
        <div className="rounded-xl border border-gray-200 bg-white p-8 text-center">
          <h2 className="text-lg font-bold text-gray-800">
            No tienes órdenes registradas
          </h2>
          <p className="mt-2 text-sm text-gray-600">
            Cuando registres una orden, aparecerá aquí.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {orders.map((order) => (
            <article
              key={order.id}
              className="overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm"
            >
              <header className="flex flex-wrap items-center justify-between gap-3 border-b border-gray-200 bg-gray-50 p-4">
                <div>
                  <h2 className="text-lg font-bold text-gray-900">
                    Orden #{order.id}
                  </h2>
                  <p className="text-sm text-gray-500">
                    Registrada: {formatDate(order.created_at)}
                  </p>
                </div>
                <StatusBadge status={order.status} />
              </header>

              <div className="flex flex-wrap items-center justify-between gap-4 p-4">
                <div className="grid grid-cols-2 gap-5 text-sm">
                  <Info label="Tickets" value={order.items_count} />
                  <Info label="Total" value={order.total} />
                </div>

                <button
                  type="button"
                  onClick={() => goToOrder(order.id)}
                  className="rounded-lg bg-orange-600 px-5 py-2.5 font-semibold text-white hover:bg-orange-700"
                >
                  Ver detalle de orden
                </button>
              </div>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}