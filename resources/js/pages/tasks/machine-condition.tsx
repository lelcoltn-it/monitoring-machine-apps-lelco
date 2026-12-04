import AppLayout from '@/layouts/app-layout';
import { Head, Link, router } from '@inertiajs/react';
import { useState } from 'react';

type Props = {
    task: { id: number; task_code: string; formTitle?: string | null };
    machine: {
        machine_code: string;
        machine_name: string;
        location?: string | null;
        machine_status?: string | null;
    } | null;
    canStandby: boolean;
};

type Condition = 'STANDBY' | 'RUNNING';

// Langkah wajib setelah scan QR: operator memilih kondisi mesin sebelum form inspeksi dibuka.
export default function MachineCondition({ task, machine, canStandby }: Props) {
    const [submitting, setSubmitting] = useState<Condition | null>(null);

    const choose = (condition: Condition) => {
        if (submitting) return;
        setSubmitting(condition);
        router.post(
            `/inspection-form/${task.id}/machine-condition`,
            { condition },
            { onFinish: () => setSubmitting(null) },
        );
    };

    const status = machine?.machine_status ?? '-';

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
                                Status tercatat: <span className="font-bold text-slate-700">{status.replace(/_/g, ' ')}</span>
                            </p>
                            {task.formTitle && (
                                <p className="text-xs text-slate-500">
                                    Form: <span className="font-semibold text-slate-700">{task.formTitle}</span> ({task.task_code})
                                </p>
                            )}
                        </div>
                    )}

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-5">
                        <button
                            type="button"
                            onClick={() => choose('STANDBY')}
                            disabled={!canStandby || submitting !== null}
                            className="text-left rounded-2xl border-2 border-amber-300 bg-amber-50 p-4 transition hover:bg-amber-100 disabled:opacity-50 disabled:cursor-not-allowed"
                        >
                            <span className="block text-lg font-black text-amber-800">
                                {submitting === 'STANDBY' ? 'Menyimpan...' : 'Standby'}
                            </span>
                            <span className="block text-xs text-amber-900/80 mt-1">
                                Mesin tidak beroperasi. Status mesin diubah ke STANDBY, form tidak diisi.
                            </span>
                        </button>

                        <button
                            type="button"
                            onClick={() => choose('RUNNING')}
                            disabled={submitting !== null}
                            className="text-left rounded-2xl border-2 border-emerald-300 bg-emerald-50 p-4 transition hover:bg-emerald-100 disabled:opacity-50 disabled:cursor-not-allowed"
                        >
                            <span className="block text-lg font-black text-emerald-800">
                                {submitting === 'RUNNING' ? 'Membuka form...' : 'Running'}
                            </span>
                            <span className="block text-xs text-emerald-900/80 mt-1">
                                Mesin beroperasi. Lanjut mengisi form inspeksi.
                            </span>
                        </button>
                    </div>

                    {!canStandby && (
                        <p className="mt-3 text-xs text-rose-700">
                            Mesin sedang dalam penanganan breakdown ({status.replace(/_/g, ' ')}), jadi tidak bisa ditandai Standby.
                        </p>
                    )}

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
