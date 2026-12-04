// Kondisi operasional mesin (sinkron dengan App\Enums\MachineStatus).
export type MachineCondition = 'RUNNING' | 'OVERHAUL' | 'STANDBY' | 'RUSAK';

export const MACHINE_CONDITIONS: {
    value: MachineCondition;
    label: string;
    description: string;
    card: string;
    badge: string;
    dot: string;
}[] = [
    {
        value: 'RUNNING',
        label: 'Running',
        description: 'Mesin beroperasi normal.',
        card: 'border-emerald-300 bg-emerald-50 text-emerald-900',
        badge: 'bg-emerald-100 text-emerald-800 border-emerald-200',
        dot: 'bg-emerald-500',
    },
    {
        value: 'OVERHAUL',
        label: 'Overhaul',
        description: 'Sedang overhaul. Tidak dijadwalkan inspeksi.',
        card: 'border-indigo-300 bg-indigo-50 text-indigo-900',
        badge: 'bg-indigo-100 text-indigo-800 border-indigo-200',
        dot: 'bg-indigo-500',
    },
    {
        value: 'STANDBY',
        label: 'Standby',
        description: 'Mesin siap tapi tidak sedang beroperasi.',
        card: 'border-yellow-300 bg-yellow-50 text-yellow-900',
        badge: 'bg-yellow-100 text-yellow-800 border-yellow-200',
        dot: 'bg-yellow-500',
    },
    {
        value: 'RUSAK',
        label: 'Rusak',
        description: 'Mesin tidak bisa dipakai. Tidak dijadwalkan inspeksi.',
        card: 'border-rose-300 bg-rose-50 text-rose-900',
        badge: 'bg-rose-100 text-rose-800 border-rose-200',
        dot: 'bg-rose-500',
    },
];

export const machineConditionMeta = (status?: string | null) =>
    MACHINE_CONDITIONS.find((c) => c.value === status?.toUpperCase());

export const machineConditionLabel = (status?: string | null) =>
    machineConditionMeta(status)?.label ?? (status ? status.replace(/_/g, ' ') : '-');
