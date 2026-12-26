import { useState } from 'react';

type Props = {
  purpose?: 'create_order' | 'tracking';
};

export default function CustomerOtpTest({
  purpose = 'create_order',
}: Props) {
  const [dni, setDni] = useState('');

  return (
    <section className="mx-auto w-full max-w-xl rounded-2xl bg-white p-6 shadow-lg">
      <h1 className="text-2xl font-bold text-gray-900">
        PRUEBA DE REACT
      </h1>

      <p className="mt-3 text-gray-600">
        Propósito: {purpose}
      </p>

      <label className="mt-5 block font-semibold">
        DNI
      </label>

      <input
        type="text"
        value={dni}
        maxLength={8}
        onChange={(event) =>
          setDni(event.target.value.replace(/\D/g, '').slice(0, 8))
        }
        className="mt-2 w-full rounded-lg border border-gray-300 p-3"
        placeholder="Ingresa tu DNI"
      />

      <p className="mt-3 text-sm text-gray-600">
        DNI ingresado: {dni || 'Ninguno'}
      </p>
    </section>
  );
}