//src/components/order/OrderDrawer.tsx
import { Dialog, DialogBackdrop, DialogPanel, DialogTitle } from '@headlessui/react'
import { XMarkIcon } from '@heroicons/react/24/outline'
import { useOrderStore  } from '@/stores/order'
import OrderContents from './OrderContents'
//Panel lateral que se desliza desde la derecha que muestra el resumen del ticket actual
export default function OrderDrawer() {
    //Estado global: si el panel esta abierto, y funcion para ocultar el panel
    const { isOrderDrawerOpen, toggleOrderDrawer } = useOrderStore()
  return (
    <div>
      <Dialog open={isOrderDrawerOpen} onClose={toggleOrderDrawer} className="relative z-10">
        {/*Fondo oscuro detras del panel, con transicion de opacidad*/}
        <DialogBackdrop
          transition
          className="fixed inset-0 bg-gray-800/80 transition-opacity duration-500 ease-in-out data-closed:opacity-0"
        />
        <div className="fixed inset-0 overflow-hidden">
          <div className="absolute inset-0 overflow-hidden">
            {/*Contenedor que ancla el panel al borde derecho*/}
            <div className="pointer-events-none fixed inset-y-0 right-0 flex max-w-full pl-10 sm:pl-16">
              {/*Panel deslizante con traslacion horizontal*/}
              <DialogPanel
                transition
                className="pointer-events-auto w-screen max-w-md transform transition duration-500 ease-in-out data-closed:translate-x-full sm:duration-700"
              >
                <div className="flex h-full flex-col overflow-y-auto bg-white py-6 shadow-xl">
                  <div className="px-4 sm:px-6">
                    <div className="flex items-start justify-between">
                      <DialogTitle className="text-4xl font-bold text-gray-900">Resumen de la Orden</DialogTitle>
                      {/*Boton para cerrar el panel*/}
                      <div className="ml-3 flex h-7 items-center">
                        <button
                          type="button"
                          onClick={toggleOrderDrawer}
                          className="relative rounded-md bg-white text-gray-400 hover:text-gray-500 focus-visible:ring-2 focus-visible:ring-orange-500 focus-visible:ring-offset-2 focus-visible:outline-hidden"
                        >
                          {/*Area tactil invisible para facilitar el click*/}
                          <span className="absolute -inset-2.5" />
                          <span className="sr-only">Cerrar Panel</span>
                          <XMarkIcon aria-hidden="true" className="size-6" />
                        </button>
                      </div>
                    </div>
                  </div>
                  {/*Cuerpo del panel*/}
                  <div className="relative mt-6 flex-1 px-4 sm:px-6">
                    <OrderContents />
                  </div>
                </div>
              </DialogPanel>
            </div>
          </div>
        </div>
      </Dialog>
    </div>
  )
}