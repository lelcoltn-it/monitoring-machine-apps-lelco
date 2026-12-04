import { useState } from 'react';
import { MACHINE_CONDITIONS, type MachineCondition } from '@/lib/machine-condition';

interface PickerProps {
    value: MachineCondition | null;
    onChange: (value: MachineCondition) => void;
    error?: string | null;
    disabled?: boolean;
}

/** Empat pilihan kondisi mesin (Running / Overhaul / Standby / Rusak). */
export function MachineConditionPicker({ value, onChange, error, disabled }: PickerProps) {
    return (
        <div>
            <p className="text-xs font-bold text-slate-700 mb-2">
                Kondisi mesin saat ini <span className="text-rose-600">*</span>
            </p>
            <div className="grid grid-cols-2 gap-2">
                {MACHINE_CONDITIONS.map((c) => {
                    const selected = value === c.value;
                    return (
                        <button
                            key={c.value}
                            type="button"
                            disabled={disabled}
                            onClick={() => onChange(c.value)}
                            aria-pressed={selected}
                            className={`text-left rounded-xl border-2 p-3 transition cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
                                selected ? `${c.card} ring-2 ring-offset-1 ring-slate-400` : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                            }`}
                        >
                            <span className="flex items-center gap-2 text-sm font-black">
                                <span className={`w-2 h-2 rounded-full ${c.dot}`} />
                                {c.label}
                            </span>
                            <span className="block text-[11px] mt-1 opacity-80 leading-snug">{c.description}</span>
                        </button>
                    );
                })}
            </div>
            {error && <p className="mt-2 text-xs font-semibold text-rose-600">{error}</p>}
        </div>
    );
}

interface DialogProps {
    title: string;
    description?: string;
    confirmLabel?: string;
    submitting?: boolean;
    error?: string | null;
    onConfirm: (condition: MachineCondition) => void;
    onClose: () => void;
}

/** Dialog konfirmasi: pilih kondisi mesin dulu sebelum aksi dijalankan. */
export function MachineConditionDialog({
    title,
    description,
    confirmLabel = 'Simpan',
    submitting = false,
    error,
    onConfirm,
    onClose,
}: DialogProps) {
    const [value, setValue] = useState<MachineCondition | null>(null);
    const [localError, setLocalError] = useState<string | null>(null);

    const confirm = () => {
        if (!value) {
            setLocalError('Pilih kondisi mesin terlebih dahulu.');
            return;
        }
        onConfirm(value);
    };

    return (
        <div className="fixed inset-0 z-[70] bg-slate-900/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4">
            <div className="bg-white w-full sm:max-w-md sm:rounded-2xl rounded-t-2xl shadow-2xl border border-slate-200 p-5">
                <h3 className="text-base font-extrabold text-slate-900">{title}</h3>
                {description && <p className="text-xs text-slate-500 mt-1">{description}</p>}

                <div className="mt-4">
                    <MachineConditionPicker
                        value={value}
                        onChange={(v) => {
                            setValue(v);
                            setLocalError(null);
                        }}
                        error={localError ?? error}
                        disabled={submitting}
                    />
                </div>

                <div className="flex justify-end gap-2 mt-5">
                    <button
                        type="button"
                        onClick={onClose}
                        disabled={submitting}
                        className="px-4 py-2.5 text-xs font-bold text-slate-600 bg-white hover:bg-slate-100 border border-slate-200 rounded-xl cursor-pointer disabled:opacity-40"
                    >
                        Batal
                    </button>
                    <button
                        type="button"
                        onClick={confirm}
                        disabled={submitting}
                        className="px-4 py-2.5 text-xs font-bold text-white bg-slate-900 hover:bg-slate-800 rounded-xl cursor-pointer disabled:opacity-50"
                    >
                        {submitting ? 'Menyimpan...' : confirmLabel}
                    </button>
                </div>
            </div>
        </div>
    );
}
