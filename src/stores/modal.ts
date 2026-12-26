import { create } from 'zustand'
//ID del servicio que esta selecionado para eliminar o null
// y verificacion del modal -DeleteProductModal si esta abierto o cerrado
type Store = {
    serviceId: number | null
    open: boolean
    setServiceId: (serviceId: number) => void
    setOpen: (open: boolean) => void
}
//Store Global para controlar el modal de confirmacion compartido entre quien lo abre ProductMenu y 
// quien lo rendariza DeleteProductModal
export const useModalStore = create<Store>((set) => ({
    serviceId: null,
    open: false,
    setServiceId: (serviceId) => {
        set({serviceId})
    },
    setOpen: (open) => {
        set({open})
    }
}))