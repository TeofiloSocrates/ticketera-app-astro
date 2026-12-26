import { create } from "zustand"
//Verificacion del modal -DeleteProductModal si esta abierto o cerrado
type Store = {
    open: boolean
    setOpen: (open: boolean) => void
}
//Store para el modal de cancelacion para crear/editar un servicio
export const useCancelModalStore = create<Store>((set) => ({
    open: false,
    setOpen: (open) => {
        set({open})
    }
}))