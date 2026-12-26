//src/components/cliente/CustomerOtpForm.tsx
import { useState, type FormEvent } from 'react';
import { actions } from 'astro:actions';
import { navigate } from "astro:transitions/client";

type Purpose = 'create_order' | 'tracking';
type CustomerData = {
  first_name: string;
  last_name: string;
  email: string;
  phone: string;
  job_title: string;
  user_function: string;
  school: string;
  office: string;
  dependency: string;
};

type Props = { purpose?: Purpose };

export default function CustomerOtpForm({ purpose = 'create_order' }: Props) {
  const [dni, setDni] = useState('');
  const [challengeId, setChallengeId] = useState<number | null>(null);
  const [code, setCode] = useState('');
  const [customer, setCustomer] = useState<CustomerData | null>(null);
  const [verified, setVerified] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const requestCode = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError('');
    setMessage('');
    setCustomer(null);
    setVerified(false);
    setChallengeId(null);
    setCode('');
    setBusy(true);

    const result = await actions.customer.requestOtp({ dni, purpose });
    setBusy(false);

    if (result.error) {
      setError(result.error.message);
      return;
    }

    setChallengeId(result.data.challengeId);
    setMessage(result.data.message);
  };

  const verifyCode = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!challengeId) return;

    setError('');
    setMessage('');
    setBusy(true);

    const result = await actions.customer.verifyOtp({
      challengeId,
      code,
      purpose,
    });
    setBusy(false);

    if (result.error) {
      setError(result.error.message);
      return;
    }

    setCustomer(result.data.customer as CustomerData | null);
    setVerified(true);
    setMessage(result.data.message);
  };

  return (
    <section className="mx-auto w-full max-w-xl rounded-2xl bg-white p-6 shadow-lg">
      <h1 className="mb-2 text-2xl font-bold text-gray-900">
        {purpose === 'create_order' ? 'Verificar identidad' : 'Verificar acceso al seguimiento'}
      </h1>
      <p className="mb-6 text-sm text-gray-600">
        Ingresa tu DNI. Enviaremos un código de seis dígitos al correo registrado.
      </p>

      {!challengeId && (
        <form onSubmit={requestCode} className="space-y-4">
          <label className="block font-semibold" htmlFor="customer-dni">DNI</label>
          <input
            id="customer-dni"
            type="text"
            inputMode="numeric"
            autoComplete="off"
            maxLength={8}
            pattern="[0-9]{8}"
            value={dni}
            onChange={(event) => setDni(event.target.value.replace(/\D/g, '').slice(0, 8))}
            required
            className="w-full rounded-lg border border-gray-300 p-3"
            placeholder="Ingresa los 8 dígitos"
          />
          <button disabled={busy || dni.length !== 8} className="w-full rounded-lg bg-orange-600 p-3 font-bold text-white disabled:opacity-50">
            {busy ? 'Enviando...' : 'Enviar código OTP'}
          </button>
        </form>
      )}

      {challengeId !== null && !verified && purpose === 'create_order' && (
        <form onSubmit={verifyCode} className="space-y-4">
          <label className="block font-semibold" htmlFor="customer-otp">Código de verificación</label>
          <input
            id="customer-otp"
            type="text"
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={6}
            pattern="[0-9]{6}"
            value={code}
            onChange={(event) => setCode(event.target.value.replace(/\D/g, '').slice(0, 6))}
            required
            className="w-full rounded-lg border border-gray-300 p-3 tracking-[0.4em]"
            placeholder="000000"
          />
          <button disabled={busy || code.length !== 6} className="w-full rounded-lg bg-orange-600 p-3 font-bold text-white disabled:opacity-50">
            {busy ? 'Verificando...' : 'Verificar código'}
          </button>
        </form>
      )}

      {challengeId !== null && !verified && purpose === 'tracking' && (
        <form onSubmit={verifyCode} className="space-y-4">
          <label className="block font-semibold" htmlFor="customer-otp-tracking">Código de verificación</label>
          <input
            id="customer-otp-tracking"
            type="text"
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={6}
            pattern="[0-9]{6}"
            value={code}
            onChange={(event) => setCode(event.target.value.replace(/\D/g, '').slice(0, 6))}
            required
            className="w-full rounded-lg border border-gray-300 p-3 tracking-[0.4em]"
            placeholder="000000"
          />
          <button disabled={busy || code.length !== 6} className="w-full rounded-lg bg-orange-600 p-3 font-bold text-white disabled:opacity-50">
            {busy ? 'Verificando...' : 'Verificar código'}
          </button>
        </form>
      )}

      {challengeId !== null && !verified && (
        <button
          type="button"
          onClick={() => { setChallengeId(null); setCode(''); setMessage(''); setError(''); }}
          className="mt-3 w-full text-sm font-semibold text-orange-700 underline"
        >
          Solicitar un nuevo código
        </button>
      )}

      {message && <p role="status" className="mt-4 rounded-lg bg-green-50 p-3 text-sm text-green-800">{message}</p>}
      {error && <p role="alert" className="mt-4 rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}

      {customer && (
        <div className="mt-5 rounded-xl border border-green-200 bg-green-50 p-4">
          <h2 className="mb-3 font-bold text-green-900">Datos verificados</h2>
          <dl className="grid grid-cols-1 gap-2 text-sm sm:grid-cols-2">
            <Field label="Nombres" value={customer.first_name} />
            <Field label="Apellidos" value={customer.last_name} />
            <Field label="Correo" value={customer.email} />
            <Field label="Teléfono" value={customer.phone} />
            <Field label="Cargo" value={customer.job_title} />
            <Field label="Función" value={customer.user_function} />
            <Field label="Escuela" value={customer.school} />
            <Field label="Oficina" value={customer.office} />
            <Field label="Dependencia" value={customer.dependency} />
          </dl>
        </div>
      )}

      {verified && purpose === 'create_order' && (
        <div className="mt-6 flex justify-center">
          <button
            type="button"
            onClick={() =>
              navigate(`${import.meta.env.BASE_URL}order/redes`)
            }
            className="rounded-lg bg-orange-600 px-6 py-3 font-bold text-white transition hover:bg-orange-700"
          >
            Continuar a crear orden
          </button>
        </div>
      )}

      {verified && purpose === 'tracking' && (
        <div className="mt-6 flex justify-center">
          <button
            type="button"
            onClick={() =>
              navigate(`${import.meta.env.BASE_URL}cliente/seguimiento`)
            }
            className="rounded-lg bg-orange-600 px-6 py-3 font-bold text-white transition hover:bg-orange-700"
          >
            Consultar mis órdenes
          </button>
        </div>
      )}
    </section>
  );
}

function Field({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="font-semibold text-gray-700">{label}</dt>
      <dd className="wrap-break-word text-gray-900">{value || 'No registrado'}</dd>
    </div>
  );
}
