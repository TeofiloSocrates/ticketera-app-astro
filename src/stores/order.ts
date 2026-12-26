import type { OrderItem, SelectedService } from '@/types'
import { create } from 'zustand'

type Store = {
    isOrderDrawerOpen: boolean
    toggleOrderDrawer: () => void
    order: OrderItem[]
    addItem: (service: SelectedService) => void
    deleteItem: (service: OrderItem) => void
}

// Cada incorporación crea un ticket independiente, incluso si el servicio
// ya aparece en la orden. La prioridad inicial la establece WordPress.
export const useOrderStore = create<Store>()((set, get) => ({
    isOrderDrawerOpen: false,
    toggleOrderDrawer: () => {
        set((state) => ({ isOrderDrawerOpen: !state.isOrderDrawerOpen }))
    },
    order: [],
    addItem: (service) => {
        const newItem: OrderItem = {
            ...service,
            quantity: 1,
            key: crypto.randomUUID(),
        }
        set({ order: [...get().order, newItem] })
    },
    deleteItem: (service) => {
        set({ order: get().order.filter(item => item.key !== service.key) })
    },
}))
