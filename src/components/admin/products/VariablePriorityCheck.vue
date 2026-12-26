<script setup lang="ts">
import { onMounted } from 'vue'
import { usePriorityStore, appStore } from '@/stores/priority.ts'
import ProductPriorityField from './ProductPriorityField.vue';
import VariablePriorityFields from './VariablePriorityFields.vue';
import type { Service } from '@/types/index.ts';
//Instancia el store deprioridades, usando la app explicita
const store = usePriorityStore(appStore)
interface Props {
  currentService?: Service['acf']
}
const props = defineProps<Props>()
//Al montar el componente, si viene un servicio existente edita, 
// precarga los datos en el store para que los campos hijos los reflejen
onMounted(() => {
  if(props.currentService) {
    store.setSelectedService(props.currentService)
  }
})
</script>
<template>
  <div class="grid max-w-2xl grid-cols-1 gap-x-6 gap-y-8 sm:grid-cols-6 md:col-span-2">
    <div class="col-span-full">
      <div class="mt-6 space-y-6">
        <!--Checkbox para activar/descativar el modo de prioridad varaible-->
        <div class="flex gap-3">
          <div class="flex h-6 shrink-0 items-center">
            <div class="group grid size-4 grid-cols-1">
              <input 
                id="variable_priority" type="checkbox" aria-describedby="priority_value_description"
                class="col-start-1 row-start-1 appearance-none rounded-sm border border-gray-300 bg-white checked:border-green-600 checked:bg-green-600 indeterminate:border-green-600 indeterminate:bg-green-600 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-green-600 disabled:border-gray-300 disabled:bg-gray-100 disabled:checked:bg-gray-100 forced-colors:appearance-auto"
                v-model="store.isVariablePriority"
              />
              <!--Ícono SVG del checkbox-->
              <svg fill="none" viewBox="0 0 14 14"
                class="pointer-events-none col-start-1 row-start-1 size-3.5 self-center justify-self-center stroke-white group-has-disabled:stroke-gray-950/25">
                <path d="M3 8L6 11L11 3.5" stroke-width={2} stroke-linecap="round" stroke-linejoin="round"
                  class="opacity-0 group-has-checked:opacity-100"></path>
                <path d="M3 7H11" stroke-width={2} stroke-linecap="round" stroke-linejoin="round"
                  class="opacity-0 group-has-indeterminate:opacity-100"></path>
              </svg>
            </div>
          </div>
          <div class="text-sm/6">
            <label for="variable_priority" class="font-medium text-gray-900">
              Habilitar Prioridad Variable
            </label>
            <p id="priority_value_description" class="text-gray-500">
              Habilitar si este servicio tiene prioridad variable por importancia: Baja, Mediana, Alta y Critica.
            </p>
          </div>
        </div>
        <!--Renderiza condicionalmente los campos según el modo elegido:-->
        <VariablePriorityFields v-if="store.isVariablePriority"/>
        <ProductPriorityField v-else/>
      </div>
    </div>
  </div>
</template>