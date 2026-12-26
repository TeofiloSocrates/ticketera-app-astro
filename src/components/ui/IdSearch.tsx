import { useState } from "react"

type Props = {
    value: string
    onChange: (value: string) => void
    placeholder?: string
}
export default function IdSearch({
    value,
    onChange,
    placeholder = "Buscar por ID..."
}: Props) {
    const [inputValue, setInputValue] = useState(value)
    const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const newValue = e.target.value
        //Solo permite numeros
        if (!/^\d*$/.test(newValue)) {
            return
        }
        setInputValue(newValue)
        onChange(newValue)
    }
    const handleClear = () => {
        setInputValue("")
        onChange("")
    }
    return (
        <div className="mb-5 w-full">
            <div className="relative">
                <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3">
                    <svg
                        xmlns="http://www.w3.org/2000/svg"
                        fill="none"
                        viewBox="0 0 24 24"
                        strokeWidth={2}
                        stroke="currentColor"
                        className="h-5 w-5 text-gray-400"
                    >
                        <path
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            d="m21 21-5.197-5.197m0 0A7.5 7.5 0 1 0 5.197 5.197a7.5 7.5 0 0 0 10.606 10.606Z"
                        />
                    </svg>
                </div>
                <input
                    type="text"
                    inputMode="numeric"
                    value={inputValue}
                    onChange={handleChange}
                    placeholder={placeholder}
                    className="w-full rounded-lg border border-gray-300 bg-white py-3 pl-10 pr-10 text-sm text-gray-800 shadow-sm outline-none transition placeholder:text-gray-400 focus:border-blue-500 focus:ring-2 focus:ring-blue-200"
                />
                {inputValue && (
                    <button
                        type="button"
                        onClick={handleClear}
                        className="absolute inset-y-0 right-0 flex items-center pr-3 text-gray-400 transition hover:text-gray-700"
                        title="limpiar búsqueda"
                    >
                        <svg
                            xmlns="http://www.w3.org/2000/svg"
                            fill="none"
                            viewBox="0 0 24 24"
                            strokeWidth={2}
                            stroke="CurrentColor"
                            className="h-5 w-5"
                        >
                            <path
                                strokeLinecap="round"
                                strokeLinejoin="round"
                                d="M6 18 18 6M6 6l12 12"
                            />
                        </svg>
                    </button>
                )}
            </div>
            <p className="mt-1 text-xs text-gray-500">
                Puedes buscar por ID de item o ID de order
            </p>
        </div>
    )
}