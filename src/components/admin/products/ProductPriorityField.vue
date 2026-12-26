<script setup lang="ts">
  //Importa el store de Pinia y la instancia de la app
  import {  usePriorityStore, appStore } from '@/stores/priority'
  //Instancia el store, pasandole directamente la app
  const store = usePriorityStore(appStore)
  //Mismas opciones que se usa en prioridad variable
  const options =['Baja', 'Mediana', 'Alta', 'Critica']
</script>

<template>
      <!--Campo de texto para mostrar/editar la prioirdad del servico-->
      <div class="col-span-full">
        <label for="priority" class="block text-sm/6 font-medium text-gray-900">
          Prioridad del Servicio:
        </label>
        <!--v-model - Muestra el valor de la prioridad variable del servicio seleccionado en el store, o una cadena vacia si hay servicio-->
        <div class="mt-2">
          <select
            id="priority"
            name="priority"
            v-model="store.priority"
            class="w-full rounded-md bg-white px-3 py-1.5 text-base text-gray-900 outline-1 -outline-offset-1 outline-gray-300 placeholder:text-gray-400 focus:outline-2 focus:-outline-offset-2 focus:outline-orange-600 sm:text-sm/6"
          >
            <option value="" disabled>Selecciona una prioridad</option>
            <option v-for="opt in options" :key="opt" :value="opt">{{ opt }}</option>
          </select>
        </div>    
      </div>
</template>