import type { Prioritys, Service } from '@/types'
import { defineStore, createPinia } from 'pinia'
import { ref } from 'vue'
//Sotore global Pinia para manejar el estado de prioridades de un servicio
export const usePriorityStore = defineStore('priority_values', () => {
    //Si el servicio actual usa prioridad variable
    const isVariablePriority = ref(false)
    //Servicio seleccionado, null si se crea un nuevo servicio
    const selectedService = ref<Service['acf'] | null>(null)
    //Valor de la prioridad fija
    const priority = ref('')
    //Valor por defecto de la prioridad variable
    const prioritys = ref<Prioritys>({
        baja: { priority: 'Baja'},
        mediana: { priority: 'Mediana'},
        alta: { priority: 'Alta'},
        critica: { priority: 'Critica'},
    })
    //Cargar un servicio existente
    const setSelectedService = (service: Service['acf']) => {
        isVariablePriority.value = service.variable_priority
        selectedService.value = service
        //Si el servicio es fijo, prevargar su prioridad; si es variable, vacio
        priority.value = service.variable_priority === false ? service.priority : ''
        syncSizesFromProps()
    }
    //Si el servicio tiene prioridad variable, sobreescribe 'prioritys' 
    //con los valores reales que trae el servicio API
    const syncSizesFromProps = () => {
        const service = selectedService.value
        if(!service || service.variable_priority !== true) return
        prioritys.value = {
            baja: service.baja,
            mediana: service.mediana,
            alta: service.alta,
            critica: service.critica,
        }
    }
    return {
        isVariablePriority,
        selectedService,
        prioritys,
        priority,
        setSelectedService
    }
})
//Instancia de Pinia usada para inicializar el store
//fuera del arbol de componentes normal
export const appStore = createPinia()