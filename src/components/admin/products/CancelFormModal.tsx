import { useCancelModalStore } from "@/stores/cancelModal";
import { Dialog, DialogBackdrop, DialogPanel, DialogTitle } from "@headlessui/react";
import { ExclamationTriangleIcon } from "@heroicons/react/24/outline";
import { navigate } from "astro:transitions/client";
//Modal de confirmacion al cancelar la creacion/edicion de un servicio
export default function CancelFormModal() {
    //Extrae del store global si el modal esta abierto y la funcion para cambiar el estado de apertura
    const { open, setOpen } = useCancelModalStore()
    //Maneja el click en "Cancelar" de editar y crear servicio
    const handleConfirm = () => {
        //Cierra el modal si se confirma la cancelacion y redirige
        setOpen(false)
        navigate(`${import.meta.env.BASE_URL}admin/products`)
    }

    return (
        <div>
            {/*Dialog de Headles UI: modal accesible con manejo de foco y orverlay*/}
            <Dialog open={open} onClose={() => setOpen(false)} className="relative z-10">
                {/*Fondo oscuro semitransparente detras del modal, con trtansicion de opacidad*/}
                <DialogBackdrop 
                    transition 
                    className="fixed inset-0 bg-gray-800/75 transition-opacity data-closed:opacity-0 data-enter:ease-out data-leave:duration-200 data-leave:ease-in"
                />
                <div className="fixed inset-0 z-10 w-screen overflow-y-auto">
                    <div className="flex min-h-full items-end justify-center p-4 text-center sm:items-center sm:p-0">
                        {/*Panel del modal, con animacion de entrada/salida*/}
                        <DialogPanel
                            transition
                            className="relative transform overflow-hidden rounded-lg bg-white px-4 pt-5 pb-4 text-left shadow-left shadow-xl transition-all data-closed:opacity-0 data-enter:duration-300 data-enter:ease-out data-leave:ease-in sm:my-8 sm:w-full sm:max-w-lg sm:p-6 data-closed:sm:translate-y-0 data-closed:sm:scale-95"
                        >
                            <div>
                                {/*Icono de advertencia*/}
                                <div className="mx-auto flex size-12 items-center justify-center rounded-full bg-amber-100">
                                    <ExclamationTriangleIcon aria-hidden="true" className="size-8 text-amber-600"/>
                                </div>
                                {/*Titulo del modal*/}
                                <div className="mt-3 text-center sm:mt-5">
                                    <DialogTitle as="h3" className="text-base font-semibold text-gray-900">
                                        ¿Cancerlar sin guardar?
                                    </DialogTitle>
                                    {/*Mensaje del modal*/}
                                    <div className="mt-2">
                                        <p className="text-sm text-gray-500">
                                            Los cambios que hiciste no se han guardado. Si continúas, se perderán.
                                        </p>
                                    </div>
                                </div>
                            </div>
                            {/*Botones de accion: cancelar y continuar edicion/creacion*/}
                            <div className="mt-5 sm:mt-6 sm:grid sm:grid-flow-dense sm:grid-cols-2 sm:gap-3">
                                <button
                                    type="button"
                                    onClick={handleConfirm}
                                    className="inline-flex w-full justify-center rounded-md bg-red-600 px-3 py-2 text-sm font-semibold shadow-xs hover:bg-red-500 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-600 sm:col-start-2 text-white"
                                >
                                    Si, cancelar
                                </button>
                                {/*data-autofocus: headless UI: enfoca este boton automaticamente al abrir el modal*/}
                                <button
                                    type="button"
                                    data-autofocus
                                    onClick={() => setOpen(false)}
                                    className="mt-3 inline-flex w-full justify-center rounded-md bg-white px-3 py-2 text-sm font-semibold text-gray-900 shadow-xs ring-1 ring-gray-300 ring-inset hover:bg-gray-50 sm:col-start-1 sm:mt-0"
                                >
                                    Continuar editando
                                </button>
                            </div>
                        </DialogPanel>
                    </div>
                </div>
            </Dialog>
        </div>
    )
}