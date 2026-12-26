import { useModalStore } from '@/stores/modal'
import { Dialog, DialogBackdrop, DialogPanel, DialogTitle } from '@headlessui/react'
import { XMarkIcon } from '@heroicons/react/24/outline'
import { actions } from 'astro:actions'
import { navigate } from 'astro:transitions/client'
import { toast } from 'react-toastify'
//Modal de confirmación para eliminar un servicio
export default function DeleteProductModal() {
    //Extrae del store global si el modal esta abierto, el ID del servicio a eliminar, y la funcion para cambiar el estado de apertura
    const { open, serviceId, setOpen } = useModalStore()
    //Maneja el click en "Eliminar"
    const handleClick = async () => {
        //Llama a la server action para eliminar el servicio
        const { data, error} = await actions.products.deleteProduct({id: serviceId! })
        if(data?.message && !error) {
            toast.success(data.message)
            //Cierra el modal si la eliminacion fue exitosa
            setOpen(false)
        }
        //Redirige a la lista de productos despues de 3 segundos, tanto si hibo exito o no
        setTimeout(() => {
            navigate(`${import.meta.env.BASE_URL}admin/products`)
        }, 3000);
    }
  
  return (
    <div>
      {/*Dialog de Headless UI: modal accesible con manejo de foco y overlay*/}
      <Dialog open={open} onClose={() => setOpen(false)} className="relative z-10">
        {/*Fondo oscuro semitransparente detras del modal, con transicion de opacidad*/}
        <DialogBackdrop
          transition
          className="fixed inset-0 bg-gray-800/75 transition-opacity data-closed:opacity-0 data-enter:duration-300 data-enter:ease-out data-leave:duration-200 data-leave:ease-in"
        />
        <div className="fixed inset-0 z-10 w-screen overflow-y-auto">
          <div className="flex min-h-full items-end justify-center p-4 text-center sm:items-center sm:p-0">
            {/*Panel del modal, con animacion de entrada/salida*/}
            <DialogPanel
              transition
              className="relative transform overflow-hidden rounded-lg bg-white px-4 pt-5 pb-4 text-left shadow-xl transition-all data-closed:translate-y-4 data-closed:opacity-0 data-enter:duration-300 data-enter:ease-out data-leave:duration-200 data-leave:ease-in sm:my-8 sm:w-full sm:max-w-lg sm:p-6 data-closed:sm:translate-y-0 data-closed:sm:scale-95"
            >
              <div>
                {/*Ícono de advertencia*/}
                <div className="mx-auto flex size-12 items-center justify-center rounded-full bg-red-100">
                  <XMarkIcon aria-hidden="true" className="size-8 text-red-600" />
                </div>
                {/*Titulo del modal*/}
                <div className="mt-3 text-center sm:mt-5">
                  <DialogTitle as="h3" className="text-base font-semibold text-gray-900">
                    ¿Eliminar Servicio?
                  </DialogTitle>
                  {/*Mensaje del modal*/}
                  <div className="mt-2">
                    <p className="text-sm text-gray-500">
                      ¿Confirmas que deseas eliminar este servicio? Un Servicio eliminado no se puede recuperar.
                    </p>
                  </div>
                </div>
              </div>
              {/*Botones de acción: eliminar y cancelar*/}
              <div className="mt-5 sm:mt-6 sm:grid sm:grid-flow-row-dense sm:grid-cols-2 sm:gap-3">
                <button
                  type="button"
                  onClick={handleClick}
                  className="inline-flex w-full justify-center rounded-md bg-orange-400 px-3 py-2 text-sm font-semibold  shadow-xs hover:bg-orange-500 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-400 sm:col-start-2 text-black"
                >
                  Eliminar
                </button>
                {/*data-autofocus: headless UI: enfoca este botón automaticamente al abrir el modal*/}
                <button
                  type="button"
                  data-autofocus
                  onClick={() => setOpen(false)}
                  className="mt-3 inline-flex w-full justify-center rounded-md bg-white px-3 py-2 text-sm font-semibold text-gray-900 shadow-xs ring-1 ring-gray-300 ring-inset hover:bg-gray-50 sm:col-start-1 sm:mt-0"
                >
                  Cancelar
                </button>
              </div>
            </DialogPanel>
          </div>
        </div>
      </Dialog>
    </div>
  )
}