//src/utils/constants.ts
//Estado de las ordenes
export const orderStatusOptions = [
  {  label: 'Pendiente', value: 'pending' },
  {  label: 'Asignado', value: 'assigned' },
  {  label: 'En Proceso', value: 'in_progress' },
  {  label: 'Resuelto', value: 'resolved' },
  {  label: 'Cerrado', value: 'closed' },
  {  label: 'Cancelado', value: 'cancelled' },
  {  label: 'Completado', value: 'completed' },
];
//Color del estado de las ordenes
export const orderStatusColors: Record<string, { bg: string; border: string; accent: string; text: string }> = {
  pending:     { bg: 'bg-yellow-50', border: 'border-yellow-200', accent: 'bg-yellow-400', text: 'text-yellow-900' },
  assigned:    { bg: 'bg-purple-50', border: 'border-purple-200', accent: 'bg-purple-400', text: 'text-purple-900' },
  in_progress: { bg: 'bg-blue-50',   border: 'border-blue-200',   accent: 'bg-blue-400',   text: 'text-blue-900' },
  resolved:    { bg: 'bg-green-50',  border: 'border-green-200',  accent: 'bg-green-400',  text: 'text-green-900' },
  closed:      { bg: 'bg-gray-100',  border: 'border-gray-300',   accent: 'bg-gray-400',   text: 'text-gray-900' },
  cancelled:   { bg: 'bg-red-50',    border: 'border-red-200',    accent: 'bg-red-400',    text: 'text-red-900' },
  completed:   { bg: 'bg-teal-50',    border: 'border-teal-200',    accent: 'bg-teal-400',    text: 'text-teal-900' },
};