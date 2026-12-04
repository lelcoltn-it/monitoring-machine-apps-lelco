import AppLayout from '@/layouts/app-layout';
import { Head, Link, router } from '@inertiajs/react';
import { useState } from 'react';
import { MACHINE_CONDITIONS, machineConditionLabel, type MachineCondition } from '@/lib/machine-condition';

type Props = {
    task: { id: number; task_code: string; formTitle?: string | null };
    machine: {
        machine_code: string;
        machine_name: string;
        location?: string | null;
        machine_status?: string | null;
    } | null;
};

// Langkah wajib setelah scan QR: operator memilih kondisi mesin sebelum form inspeksi dibuka.
// Hanya Running yang lanjut ke form; pilihan lain hanya mengubah status mesin.
export default function MachineCondition({ task, machine }: Props) {
    const [submitting, setSubmitting] = useState<MachineCondition | null>(null);

    const choose = (condition: MachineCondition) => {
        if (submitting) return;
        setSubmitting(condition);
        router.post(
            `/inspection-form/${task.id}/machine-condition`,
            { condition },
            { onFinish: () => setSubmitting(null) },
        );
    };

    return (
        <AppLayout>
            <Head title="Kondisi Mesin" />

            <div className="max-w-xl mx-auto py-6">
                <div className="bg-white border border-slate-200 rounded-2xl shadow-sm p-6">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Sebelum mulai inspeksi</p>
                    <h1 className="text-xl font-black text-slate-900 mt-1">Bagaimana kondisi mesin saat ini?</h1>

                    {machine && (
                        <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50 p-4">
                            <p className="font-mono text-xs font-bold text-slate-500">{machine.machine_code}</p>
                            <p className="text-base font-bold text-slate-900">{machine.machine_name}</p>
                            {machine.location && <p className="text-xs text-slate-500 mt-0.5">{machine.location}</p>}
                            <p className="text-xs text-slate-500 mt-2">
                                Status tercatat: <span className="font-bold text-slate-700">{machineConditionLabel(machine.machine_status)}</span>
                            </p>
                            {task.formTitle && (
                                <p className="text-xs text-slate-500">
                                    Form: <span className="font-semibold text-slate-700">{task.formTitle}</span> ({task.task_code})
                                </p>
                            )}
                        </div>
                    )}

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-5">
                        {MACHINE_CONDITIONS.map((c) => (
                            <button
                                key={c.value}
                                type="button"
                                onClick={() => choose(c.value)}
                                disabled={submitting !== null}
                                className={`text-left rounded-2xl border-2 p-4 transition hover:brightness-95 disabled:opacity-50 disabled:cursor-not-allowed ${c.card}`}
                            >
                                <span className="block text-lg font-black">
                                    {submitting === c.value ? 'Menyimpan...' : c.label}
                                </span>
                                <span className="block text-xs opacity-80 mt-1">
                                    {c.value === 'RUNNING' ? 'Mesin beroperasi. Lanjut mengisi form inspeksi.' : `${c.description} Form tidak diisi.`}
                                </span>
                            </button>
                        ))}
                    </div>

                    <div className="mt-5 text-center">
                        <Link href="/inspection-calender" className="text-xs font-bold text-slate-500 hover:text-slate-700">
                            Batal
                        </Link>
                    </div>
                </div>
            </div>
        </AppLayout>
    );
}
