<script setup lang="ts">
import { usePriorityStore, appStore } from '@/stores/priority'
//Instancia el store de prioridades, pasndo la app explicitamente
const store = usePriorityStore(appStore)
</script>

<template>
      <!--Renderiza un campo por cada nivel de prioridad definido en el strore-->
      <div class="col-span-full" v-for="(priority, index) in store.prioritys" :key="index">
            <!--Label vacio: no tiene texto visible, solo asocia el `for ` con el input-->
            <label :for="index"></label>
            <span class="font-bold">Prioridad: </span>
            {{ priority.priority }}
            <!--Campo de texto para el valor de esta prioridad-->
            <input
                  :id="index"
                  :name="index"
                  :value="priority.priority"
                  type="text"
                  class="w-full rounded-md bg-white px-3 py-1.5 text-base text-gray-900 outline-1 -outline-offset-1 outline-gray-300 placeholder:text-gray-400 focus:outline-2 focus:-outline-offset-2 focus:outline-orange-600 sm:text-sm/6"
                  :placeholder="`Prioridad del Tamaño: ${priority.priority}`"
            />
      </div>
</template>