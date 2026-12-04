import React, { useState } from 'react';
import { Head, Link, router, usePage } from '@inertiajs/react';
import AppLayout from '../../layouts/app-layout';
import { triggerQrScanner } from '../../components/qr/FloatingQrButton';

// Type Definitions
export interface InspectionTask {
    taskId: number;
    taskCode: string;
    machineId: number;
    machineCode: string;
    machineName: string;
    activity: string;
    scheduledDate: string; // Format: YYYY-MM-DD
    endDate: string | null ;
    location: string;
    status: 'DUE' | 'OVERDUE' | 'UPCOMING' | 'COMPLETED' | 'IN_PROGRESS';
    inspectorName?: string;
    completedAt?: string;
    assignedUserId?: number | null;
    // Provenance: CONDITION = task lanjutan lvl 2 hasil kondisi trigger.
    formLevel?: number | null;
    originType?: 'SCHEDULE' | 'CONDITION';
    sourceTaskId?: number | null;
    sourceTaskCode?: string | null;
    sourceFormTitle?: string | null;
    conditionCode?: string | null;
    // Gate PIC: false = user login bukan penanggung jawab mesin pemilik task.
    canWork?: boolean;
    picNames?: string;
    // URL halaman record jawaban (hanya untuk task COMPLETED)
    recordUrl?: string | null;
}

type OriginFilter = 'ALL' | 'ROUTINE' | 'FOLLOW_UP';
type StatusFilter = 'ALL' | 'DUE' | 'OVERDUE' | 'IN_PROGRESS' | 'UPCOMING';

// Label status task dalam Bahasa Indonesia (nilai aslinya tetap dari backend).
const STATUS_LABEL: Record<InspectionTask['status'], string> = {
    DUE: 'Jatuh Tempo',
    OVERDUE: 'Terlambat',
    IN_PROGRESS: 'Sedang Dikerjakan',
    UPCOMING: 'Akan Datang',
    COMPLETED: 'Selesai',
};

const STATUS_FILTERS: [StatusFilter, string][] = [
    ['ALL', 'Semua Status'],
    ['DUE', STATUS_LABEL.DUE],
    ['OVERDUE', STATUS_LABEL.OVERDUE],
    ['IN_PROGRESS', STATUS_LABEL.IN_PROGRESS],
    ['UPCOMING', STATUS_LABEL.UPCOMING],
];

interface InspectionCalendarData {
    year: number;
    month: number;
    daysInMonth: number;
    daysInWeek: number; // 0: Senin, 6: Minggu
    today: string;
    tasks: InspectionTask[];
}

interface TodayCreateMachineOption {
    id: number;
    machine_code: string;
    machine_name: string;
    location: string | null;
    pics: { id: number; full_name: string; department: string | null }[];
}

interface TodayCreateFormOption {
    id: number;
    form_code: string;
    form_title: string;
}

interface TasksIndexProps {
    calendarData?: InspectionCalendarData;
    todayCreateOptions?: {
        machines: TodayCreateMachineOption[];
        forms: TodayCreateFormOption[];
    } | null;
}

export default function TasksIndex({ calendarData, todayCreateOptions }: TasksIndexProps) {
    const authUser = (usePage().props.auth as any)?.user;
    const currentUserId = authUser?.id;
    const isAdmin = String(authUser?.role || '').toUpperCase() === 'ADMIN';
    const todayStr = new Date().toISOString().split('T')[0];

    const currentCalendarData: InspectionCalendarData = calendarData || {
        year: new Date().getFullYear(),
        month: new Date().getMonth() + 1,
        daysInMonth: new Date().getDate(),
        daysInWeek: new Date().getDay(),
        today: todayStr,
        tasks: []
    }
    
    const [scannedInput, setScannedInput] = useState('');
    const [scanError, setScanError] = useState<string | null>(null);
    const [currentYear, setCurrentYear] = useState(currentCalendarData.year);
    const [currentMonth, setCurrentMonth] = useState(currentCalendarData.month);
    const [selectedDate, setSelectedDate] = useState<string>(currentCalendarData.today);
    const [selectedTaskForModal, setSelectedTaskForModal] = useState<InspectionTask | null>(null);
    const [originFilter, setOriginFilter] = useState<OriginFilter>('ALL');
    const [statusFilter, setStatusFilter] = useState<StatusFilter>('ALL');
    const [overdueExpanded, setOverdueExpanded] = useState(false);

    // State modal "Buat Task Hari Ini" khusus Admin
    const [showCreateTodayModal, setShowCreateTodayModal] = useState(false);
    const [todayMachineSearch, setTodayMachineSearch] = useState('');
    const [todayMachineId, setTodayMachineId] = useState<string>('');
    const [todayFormId, setTodayFormId] = useState<string>('');
    const [todayEndDate, setTodayEndDate] = useState<string>(currentCalendarData.today);
    const [todayAssignedIds, setTodayAssignedIds] = useState<number[]>([]);
    const [isCreatingToday, setIsCreatingToday] = useState(false);

    const filteredTodayMachines = (todayCreateOptions?.machines || []).filter((m) => {
        const q = todayMachineSearch.trim().toLowerCase();
        if (!q) return true;
        return (
            (m.machine_code || '').toLowerCase().includes(q) ||
            (m.machine_name || '').toLowerCase().includes(q) ||
            (m.location || '').toLowerCase().includes(q)
        );
    });

    const selectedTodayMachine = todayCreateOptions?.machines.find((m) => String(m.id) === todayMachineId);

    const handleCreateTodaySubmit = (e: React.FormEvent) => {
        e.preventDefault();
        if (!todayMachineId || !todayFormId) return;

        setIsCreatingToday(true);
        router.post(
            '/tasks/create-today',
            {
                machine_id: Number(todayMachineId),
                form_id: Number(todayFormId),
                end_date: todayEndDate || currentCalendarData.today,
                assigned_user_ids: todayAssignedIds,
            },
            {
                preserveScroll: true,
                onSuccess: () => {
                    setShowCreateTodayModal(false);
                    setTodayMachineId('');
                    setTodayFormId('');
                    setTodayEndDate(currentCalendarData.today);
                    setTodayAssignedIds([]);
                    setSelectedDate(currentCalendarData.today);
                },
                onFinish: () => setIsCreatingToday(false),
            }
        );
    };

    const isFollowUp = (task: InspectionTask) => task.originType === 'CONDITION';

    // Filter asal task dipakai bersama oleh kalender dan panel detail supaya jumlah
    // titik/counter di kalender tidak melebihi daftar yang tampil.
    const visibleTasks = currentCalendarData.tasks.filter((t) => {
        if (statusFilter !== 'ALL' && t.status !== statusFilter) return false;
        if (originFilter === 'ROUTINE') return !isFollowUp(t);
        if (originFilter === 'FOLLOW_UP') return isFollowUp(t);
        return true;
    });

    const followUpCount = currentCalendarData.tasks.filter(isFollowUp).length;


    const handleVerifyAndStart = (task: InspectionTask, scannedCode: string) => {
        // Validasi kecocokan QR code fisik dengan kode mesin di task
        if (scannedCode.trim().toUpperCase() !== task.machineCode.trim().toUpperCase()) {
            setScanError(`QR Code tidak valid! Anda menscan "${scannedCode}", tapi mesin yang benar adalah "${task.machineCode}".`);
            return;
        }

        // Jika cocok, bersihkan error dan arahkan ke halaman form inspeksi
        setScanError(null);
        setSelectedTaskForModal(null);
        router.visit(`/inspection-form/${task.taskId}`);
    };
    // Filter Task berdasarkan Tanggal Terpilih
   const isTaskOnDate = (task: InspectionTask, dateStr: string, todayStr: string) => {
    // COMPLETED: hanya di tanggal scheduledDate
    if (task.status === 'COMPLETED') {
        return task.scheduledDate === dateStr;
    }

    // Tanpa end_date: hanya di scheduledDate
    if (!task.endDate) {
        return task.scheduledDate === dateStr;
    }

    // OVERDUE: hanya muncul di hari ini saja (keterlambatan adalah kondisi SEKARANG)
    if (task.status === 'OVERDUE') {
        return dateStr === todayStr;
    }

    // DUE / IN_PROGRESS / UPCOMING: rentang normal
    return dateStr >= task.scheduledDate && dateStr <= task.endDate;
};

    const tasksForSelectedDate = visibleTasks.filter((t) => isTaskOnDate(t, selectedDate, currentCalendarData.today));

    // Task terlambat tidak bisa dikerjakan lagi, jadi digabung ke satu kartu ringkas
    // supaya tidak menenggelamkan task yang masih bisa dikerjakan.
    const overdueForSelectedDate = tasksForSelectedDate.filter((t) => t.status === 'OVERDUE');
    const otherTasksForSelectedDate = tasksForSelectedDate.filter((t) => t.status !== 'OVERDUE');

    // Navigasi Bulan Kalender
    const handlePrevMonth = () => {
        if (currentMonth === 1) {
            setCurrentMonth(12);
            setCurrentYear(currentYear - 1);
        } else {
            setCurrentMonth(currentMonth - 1);
        }
    };

    const handleNextMonth = () => {
        if (currentMonth === 12) {
            setCurrentMonth(1);
            setCurrentYear(currentYear + 1);
        } else {
            setCurrentMonth(currentMonth + 1);
        }
    };

    const getMonthLabel = (m: number, y: number) => {
        const date = new Date(y, m - 1, 1);
        return new Intl.DateTimeFormat('id-ID', { month: 'long', year: 'numeric' }).format(date);
    };

    const getBadgeClass = (status: InspectionTask['status'] | 'IN_PROGRESS') => {
        switch (status) {
            case 'DUE':
                return 'bg-amber-100 text-amber-800 border-amber-200';
            case 'OVERDUE':
                return 'bg-rose-100 text-rose-800 border-rose-200';
                case 'IN_PROGRESS':
                    return 'bg-indigo-100 text-indigo-800 border-indigo-200'; // 🚀 Badge khusus In Progress
                    case 'COMPLETED':
                        return 'bg-emerald-100 text-emerald-800 border-emerald-200';
            case 'UPCOMING':
                return 'bg-blue-100 text-blue-800 border-blue-200';
            default:
                return 'bg-slate-100 text-slate-700 border-slate-200';
        }
    };

    function daysLeft(endDate: string, fromDate?: string): number {
        const end = new Date(endDate);
        const ref = fromDate ? new Date(fromDate) : new Date();
        ref.setHours(0, 0, 0, 0);
        end.setHours(0, 0, 0, 0);
        return Math.ceil((end.getTime() - ref.getTime()) / (1000 * 60 * 60 * 24));
    }

    // Task lanjutan digambar sebagai diamond oranye supaya langsung beda dari task rutin.
    const getTaskDotClass = (task: InspectionTask) => {
        if (isFollowUp(task)) return 'rotate-45 rounded-[1px] bg-orange-500';

        const color =
            task.status === 'OVERDUE'
                ? 'bg-rose-500'
                : task.status === 'DUE'
                    ? 'bg-amber-500'
                    : task.status === 'IN_PROGRESS'
                        ? 'bg-indigo-500'
                        : task.status === 'COMPLETED'
                            ? 'bg-emerald-500'
                            : 'bg-blue-500';

        return `rounded-full ${color}`;
    };


    // Render Hari Kalender (31 Hari)
    const renderCalendarDays = () => {
        const days = [];
        const weekDaysHeader = ['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Ming'];

        // 1. Header Nama Hari
        const headers = weekDaysHeader.map((wd, i) => (
            <div key={i} className="text-center text-[10px] font-black uppercase text-slate-400 py-1.5">
                {wd}
            </div>
        ));

        // 2. Blank Days Sebelum Tanggal 1
        for (let i = 0; i < currentCalendarData.daysInWeek; i++) {
            days.push(<div key={`blank-${i}`} className="min-h-[50px] bg-transparent" />);
        }

        // 3. Tanggal-tanggal Bulan
        for (let day = 1; day <= currentCalendarData.daysInMonth; day++) {
            const dateStr = `${currentYear}-${String(currentMonth).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
            const dayTasks = visibleTasks.filter((t) => isTaskOnDate(t, dateStr, currentCalendarData.today));
            const isToday = dateStr === currentCalendarData.today;
            const isSelected = dateStr === selectedDate;

            days.push(
                <button
    type="button"
    onClick={() => setSelectedDate(dateStr)}
    className={`min-h-[52px] sm:min-h-[58px] p-1.5 sm:p-2 rounded-lg sm:rounded-xl border text-left flex flex-col justify-between transition-all relative ${
        isSelected
            ? 'bg-slate-900 text-white border-slate-900 shadow-md ring-2 ring-slate-900/20'
            : isToday
                ? 'bg-blue-50/60 border-blue-300 text-slate-900 font-bold'
                : 'bg-white border-slate-200 hover:border-slate-300 text-slate-800'
    }`}
>
    <span className="text-[11px] sm:text-xs font-extrabold">{day}</span>

    {dayTasks.length > 0 && (
        <div className="flex items-center justify-between w-full mt-0.5 sm:mt-1 gap-0.5">
            <div className="flex items-center gap-0.5 sm:gap-1">
                {dayTasks.slice(0, 3).map((t, idx) => (
                    <span
                        key={idx}
                        className={`w-1 h-1 sm:w-1.5 sm:h-1.5 ${getTaskDotClass(t)}`}
                    />
                ))}
            </div>
            <span
                className={`text-[8px] sm:text-[9px] font-black px-1 sm:px-1.5 py-0.5 rounded-full ${
                    isSelected ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-700'
                }`}
            >
                {dayTasks.length}
            </span>
        </div>
    )}
</button>
            );
        }

        return (
            <div>
                <div className="grid grid-cols-7 gap-1 mb-1">{headers}</div>
                <div className="grid grid-cols-7 gap-1">{days}</div>
            </div>
        );
    };

    return (
        <AppLayout>
            <Head title="Kalender Inspeksi" />

            {/* Header Halaman */}
            <div className="mb-4 sm:mb-6 flex flex-col md:flex-row md:items-center md:justify-between gap-3">
    <div className="min-w-0">
        <h1 className="text-xl sm:text-2xl md:text-3xl font-extrabold text-slate-900 tracking-tight">
            Kalender Pemeriksaan
        </h1>
        <p className="text-xs sm:text-sm text-slate-500 mt-1">
            Jadwal inspeksi preventif L1/L2. Pilih tanggal pada kalender untuk melihat tugas aktif.
        </p>
    </div>

                {/* Filter asal task & tombol Buat Task Hari Ini (Admin) */}
                <div className="flex items-center gap-2 flex-wrap shrink-0">
                    {isAdmin && todayCreateOptions && (
                        <button
                            type="button"
                            onClick={() => setShowCreateTodayModal(true)}
                            className="px-3.5 py-1.5 rounded-full text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white shadow-sm transition-colors cursor-pointer"
                        >
                            + Buat Tugas Hari Ini
                        </button>
                    )}
                    <span className="text-[10px] font-black uppercase tracking-wider text-slate-400">Tampilkan</span>
                    {([
                        ['ALL', 'Semua'],
                        ['ROUTINE', 'Rutin'],
                        ['FOLLOW_UP', `Lanjutan${followUpCount > 0 ? ` (${followUpCount})` : ''}`],
                    ] as [OriginFilter, string][]).map(([value, label]) => (
                        <button
                            key={value}
                            type="button"
                            onClick={() => setOriginFilter(value)}
                            className={`px-3 py-1.5 rounded-full text-[11px] font-bold border transition-colors cursor-pointer ${
                                originFilter === value
                                    ? 'bg-slate-900 text-white border-slate-900 shadow-sm'
                                    : 'bg-white text-slate-600 border-slate-200 hover:border-slate-300'
                            }`}
                        >
                            {label}
                        </button>
                    ))}
                </div>
            </div>

            {/* Filter status task */}
            <div className="mb-4 flex items-center gap-2 flex-wrap">
                <span className="text-[10px] font-black uppercase tracking-wider text-slate-400">Status</span>
                {STATUS_FILTERS.map(([value, label]) => {
                    const count = value === 'ALL'
                        ? null
                        : currentCalendarData.tasks.filter((t) => t.status === value).length;
                    return (
                        <button
                            key={value}
                            type="button"
                            onClick={() => setStatusFilter(value)}
                            className={`px-3 py-1.5 rounded-full text-[11px] font-bold border transition-colors cursor-pointer ${
                                statusFilter === value
                                    ? 'bg-slate-900 text-white border-slate-900 shadow-sm'
                                    : 'bg-white text-slate-600 border-slate-200 hover:border-slate-300'
                            }`}
                        >
                            {label}
                            {count !== null && count > 0 && <span className="ml-1 opacity-70">({count})</span>}
                        </button>
                    );
                })}
            </div>

            {/* Calendar & Task Detail Layout */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">

                {/* 1. Panel Kalender Bulanan (Left - 7 cols) */}
                <div className="lg:col-span-7 bg-white border border-slate-200 rounded-2xl p-5 shadow-sm">
                    {/* Toolbar Kalender */}
                    <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-3 mb-4">
    <button
        type="button"
        onClick={handlePrevMonth}
        className="w-8 h-8 sm:w-9 sm:h-9 shrink-0 border border-slate-200 rounded-xl flex items-center justify-center text-slate-700 hover:bg-slate-100 font-bold transition-colors"
        aria-label="Bulan sebelumnya"
    >
        &lsaquo;
    </button>

    <div className="flex flex-col sm:flex-row items-center gap-1 sm:gap-3 min-w-0 flex-1 justify-center">
        <h2 className="text-sm sm:text-base font-black text-slate-900 capitalize truncate text-center">
            {getMonthLabel(currentMonth, currentYear)}
        </h2>
        <button
            type="button"
            onClick={() => setSelectedDate(currentCalendarData.today)}
            className="text-[11px] sm:text-xs font-bold text-blue-600 hover:text-blue-800 whitespace-nowrap shrink-0"
        >
            Hari Ini
        </button>
    </div>

    <button
        type="button"
        onClick={handleNextMonth}
        className="w-8 h-8 sm:w-9 sm:h-9 shrink-0 border border-slate-200 rounded-xl flex items-center justify-center text-slate-700 hover:bg-slate-100 font-bold transition-colors"
        aria-label="Bulan berikutnya"
    >
        &rsaquo;
    </button>
</div>

                    {/* Render Kalender */}
                    {renderCalendarDays()}

                    <div className="flex items-center gap-4 text-[10px] text-slate-500 font-semibold mt-4 pt-3 border-t border-slate-100 flex-wrap">
                        <span className="flex items-center gap-1 sm:gap-1.5"><i className="w-1.5 h-1.5 sm:w-2 sm:h-2 rounded-full bg-amber-500 inline-block" /> {STATUS_LABEL.DUE}</span>
                        <span className="flex items-center gap-1 sm:gap-1.5"><i className="w-1.5 h-1.5 sm:w-2 sm:h-2 rounded-full bg-rose-500 inline-block" /> {STATUS_LABEL.OVERDUE}</span>
                        <span className="flex items-center gap-1 sm:gap-1.5"><i className="w-1.5 h-1.5 sm:w-2 sm:h-2 rounded-full bg-blue-500 inline-block" /> {STATUS_LABEL.UPCOMING}</span>
                        <span className="flex items-center gap-1 sm:gap-1.5"><i className="w-1.5 h-1.5 sm:w-2 sm:h-2 rounded-full bg-indigo-500 inline-block" /> {STATUS_LABEL.IN_PROGRESS}</span>
                        <span className="flex items-center gap-1 sm:gap-1.5"><i className="w-1.5 h-1.5 sm:w-2 sm:h-2 rounded-full bg-emerald-500 inline-block" /> {STATUS_LABEL.COMPLETED}</span>
                        <span className="flex items-center gap-1 sm:gap-1.5"><i className="w-1.5 h-1.5 sm:w-2 sm:h-2 rotate-45 rounded-[1px] bg-orange-500 inline-block" /> Lanjutan</span>
                    </div>
                </div>

                {/* 2. Panel Detail Task per Tanggal (Right - 5 cols) */}
                <div className="lg:col-span-5 bg-white border border-slate-200 rounded-2xl p-5 shadow-sm flex flex-col">
                    <div className="border-b border-slate-100 pb-3 mb-4">
                        <span className="text-[10px] font-black uppercase text-slate-400 block tracking-wider">DETAIL TUGAS</span>
                        <h3 className="text-base font-extrabold text-slate-900 mt-0.5">
                            {new Intl.DateTimeFormat('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).format(new Date(selectedDate))}
                        </h3>
                    </div>

                    {/* Task List */}
                    <div className="space-y-3 flex-1 overflow-y-auto max-h-[60vh] sm:max-h-[500px] pr-1">
                        {overdueForSelectedDate.length > 0 && (
                            <div className="border border-rose-200 border-l-4 border-l-rose-500 rounded-xl bg-rose-50/60">
                                <button
                                    type="button"
                                    onClick={() => setOverdueExpanded(!overdueExpanded)}
                                    className="w-full p-4 flex items-center justify-between gap-3 text-left cursor-pointer"
                                    aria-expanded={overdueExpanded}
                                >
                                    <div className="min-w-0">
                                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full border bg-rose-100 text-rose-800 border-rose-200">
                                            {STATUS_LABEL.OVERDUE}
                                        </span>
                                        <p className="mt-1.5 text-sm font-extrabold text-rose-900">
                                            {overdueForSelectedDate.length} mesin melewati batas waktu
                                        </p>
                                        <p className="text-[11px] text-rose-700">
                                            Tidak bisa dimulai lagi. Hubungi admin untuk membuat tugas baru.
                                        </p>
                                    </div>
                                    <div className="flex items-center gap-2 shrink-0">
                                        <span className="min-w-[28px] h-7 px-2 rounded-full bg-rose-600 text-white text-xs font-black inline-grid place-items-center">
                                            {overdueForSelectedDate.length}
                                        </span>
                                        <span className={`text-rose-700 text-xs transition-transform ${overdueExpanded ? 'rotate-180' : ''}`}>
                                            &#9662;
                                        </span>
                                    </div>
                                </button>

                                {overdueExpanded && (
                                    <ul className="border-t border-rose-200 divide-y divide-rose-100 px-4">
                                        {overdueForSelectedDate.map((t) => {
                                            const lateDays = t.endDate ? Math.abs(daysLeft(t.endDate, currentCalendarData.today)) : null;
                                            return (
                                                <li key={t.taskId} className="py-2 flex items-center justify-between gap-2">
                                                    <div className="min-w-0">
                                                        <p className="text-xs font-bold text-slate-900 truncate">{t.machineName}</p>
                                                        <p className="text-[10px] text-slate-500 truncate">
                                                            {t.machineCode} &bull; {t.activity}
                                                        </p>
                                                    </div>
                                                    {lateDays !== null && (
                                                        <span className="shrink-0 text-[10px] font-bold text-rose-700 bg-rose-100 px-1.5 py-0.5 rounded-full">
                                                            {lateDays} hari
                                                        </span>
                                                    )}
                                                </li>
                                            );
                                        })}
                                    </ul>
                                )}
                            </div>
                        )}

                        {otherTasksForSelectedDate.length > 0 ? (
                            otherTasksForSelectedDate.map((t) => (
                                <div
                                    key={t.taskId}
                                    className={`p-4 border border-slate-200 rounded-xl bg-slate-50/50 hover:bg-white transition-all border-l-4 ${
    t.status === 'OVERDUE'
        ? 'border-l-rose-500'
        : t.status === 'DUE'
            ? 'border-l-amber-500'
            : t.status === 'IN_PROGRESS'
                ? 'border-l-indigo-500'
                : t.status === 'COMPLETED'
                    ? 'border-l-emerald-500'
                    : 'border-l-blue-500'
}`}
                                >
                                    <div className="flex items-start justify-between gap-2 mb-2">
    <div className="flex items-center gap-2 min-w-0 flex-wrap">
        <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border shrink-0 ${getBadgeClass(t.status)}`}>
            {STATUS_LABEL[t.status] ?? t.status}
        </span>
        {isFollowUp(t) && (
            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full border shrink-0 bg-orange-100 text-orange-800 border-orange-200 tracking-wider">
                LANJUTAN
            </span>
        )}
    </div>
    <span className="text-[10px] font-mono text-slate-400 truncate shrink-0 max-w-[45%] text-right">{t.taskCode}</span>
</div>

                                    <h4 className="font-extrabold text-slate-900 text-sm leading-snug">{t.activity}</h4>

                                    {isFollowUp(t) && (
                                        <p className="mt-1 text-[11px] font-semibold text-orange-700 leading-snug">
                                            Lanjutan dari {t.sourceFormTitle || 'inspeksi sebelumnya'}
                                            <span className="block text-[10px] font-mono text-slate-500 mt-0.5">
                                                {t.sourceTaskCode || '-'}
                                                {t.conditionCode ? ` \u00b7 ${t.conditionCode}` : ''}
                                            </span>
                                        </p>
                                    )}

                                    <div className="mt-2 text-xs text-slate-600 font-bold">
                                            {t.machineName}
                                        <span className="block text-[11px] text-slate-400 mt-0.5">{t.machineCode} &bull; {t.location}</span>
                                    </div>

                                    {t.endDate && t.status !== 'COMPLETED' && (() => {
    const days = daysLeft(t.endDate, currentCalendarData.today);
    const isLate = t.status === 'OVERDUE' || days < 0;
    const lateDays = Math.abs(days);
    const showBadge = t.status !== 'UPCOMING';

    return (
        <div className="mt-2 text-[11px] font-semibold text-slate-600 flex items-center gap-1 flex-wrap">
            <span className="text-slate-400">Batas akhir:</span>
            <span className="text-slate-900">
                {new Intl.DateTimeFormat('id-ID', {
                    day: 'numeric', month: 'short', year: 'numeric'
                }).format(new Date(t.endDate))}
            </span>
            {showBadge && (isLate ? (
                <span className="ml-1 px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-rose-100 text-rose-700">
                    Terlambat {lateDays} hari
                </span>
            ) : days === 0 ? (
                <span className="ml-1 px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-700">
                    Berakhir pukul 23:59
                </span>
            ) : (
                <span className="ml-1 px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-700">
                    Sisa {days} hari
                </span>
            ))}
        </div>
    );
})()}

                                    {t.status !== 'COMPLETED' && (
                                        <div className="mt-2 text-[11px] text-slate-500 flex items-center gap-1.5 flex-wrap">
                                            <span className="font-semibold text-slate-600">Petugas:</span>
                                            <span className="text-slate-800 font-medium bg-slate-100 px-2 py-0.5 rounded text-[10px]">
                                                {t.inspectorName || 'Semua PIC Mesin'}
                                            </span>
                                        </div>
                                    )}

                                    {t.completedAt && (
                                        <p className="text-[11px] text-emerald-700 font-semibold mt-2">
                                            Selesai oleh {t.inspectorName} jam {t.completedAt}
                                        </p>
                                    )}

                                    <div className="mt-3.5 pt-2.5 border-t border-slate-200/60 flex items-center justify-end gap-2">
                                        {(() => {
                                            // Ambil ID user yang sedang login dari Inertia props
                                            const isAssignedToOther = t.assignedUserId && t.assignedUserId !== currentUserId;

                                            if (t.status === 'COMPLETED') {
                                                return (
                                                    <div className="flex w-full items-center gap-2">
                                                        <span className="flex-1 text-[11px] font-bold text-emerald-600 bg-emerald-50 px-3 py-1.5 rounded-lg border border-emerald-200 text-center">
                                                            Inspeksi Selesai ✓
                                                        </span>
                                                        {t.recordUrl && (
                                                            <Link
                                                                href={t.recordUrl}
                                                                className="shrink-0 text-[11px] font-bold text-white bg-slate-900 hover:bg-slate-800 px-3 py-1.5 rounded-lg"
                                                            >
                                                                Lihat Hasil
                                                            </Link>
                                                        )}
                                                    </div>
                                                );
                                            }

                                            // 🛑 Task UPCOMING belum bisa dikerjakan siapapun sampai jadwal tiba
                                            if (t.status === 'UPCOMING') {
                                                return (
                                                    <span className="text-[11px] font-medium text-slate-400 bg-slate-100 px-3 py-1.5 rounded-lg w-full text-center">
                                                        Jadwal Belum Dimulai
                                                    </span>
                                                );
                                            }

                                            // 🛑 Bukan PIC mesin / bukan PIC yang ditargetkan
                                            if (t.canWork === false) {
                                                return (
                                                    <div className="w-full py-2 px-3 text-[11px] font-semibold text-rose-800 bg-rose-50 border border-rose-200 rounded-lg text-center">
                                                        ⛔ Hanya PIC yang ditugaskan yang boleh mengerjakan
                                                        {t.picNames ? (
                                                            <span className="block font-normal text-[10px] mt-0.5 text-rose-700 break-words">
                                                                PIC: {t.picNames}
                                                            </span>
                                                        ) : null}
                                                    </div>
                                                );
                                            }

                                            // 🛑 Jika task SEDANG DIKERJAKAN oleh teknisi lain (status IN_PROGRESS)
                                            if (isAssignedToOther && t.status === 'IN_PROGRESS') {
                                                return (
                                                    <div className="w-full py-2 px-3 text-[11px] font-semibold text-amber-800 bg-amber-50 border border-amber-200 rounded-lg text-center">
                                                        ⚠️ Sedang dikerjakan oleh {t.inspectorName || 'Teknisi Lain'}
                                                    </div>
                                                );
                                            }

                                            // ⛔ OVERDUE: tidak bisa di-scan atau dimulai lagi
                                            if (t.status === 'OVERDUE') {
                                                const lateDays = t.endDate ? Math.abs(daysLeft(t.endDate, selectedDate)) : null;
                                                return (
                                                    <div
                                                        className="w-full py-2 px-3 text-[11px] font-semibold text-rose-800 bg-rose-50 border border-rose-200 rounded-lg text-center cursor-not-allowed"
                                                        title="Tugas terlambat tidak bisa dimulai. Hubungi admin."
                                                    >
                                                        {lateDays !== null
                                                            ? `⛔ Terlambat ${lateDays} hari, tidak bisa dimulai`
                                                            : '⛔ Terlambat, tidak bisa dimulai'}
                                                    </div>
                                                );
                                            }

                                            // Wajib scan QR fisik mesin saat mulai maupun melanjutkan task IN_PROGRESS
                                            return (
                                                <button
                                                    type="button"
                                                    onClick={() =>
                                                        triggerQrScanner({
                                                            expectedMachineCode: t.machineCode,
                                                            targetTaskId: t.taskId,
                                                            machineName: t.machineName,
                                                            activity: t.activity,
                                                        })
                                                    }
                                                    className="w-full py-2 px-3 text-xs font-bold text-white bg-slate-900 hover:bg-slate-800 rounded-lg text-center transition-colors cursor-pointer shadow-sm"
                                                >
                                                    {t.status === 'IN_PROGRESS' ? 'Scan QR & Lanjutkan Inspeksi' : 'Scan QR & Mulai Inspeksi'}
                                                </button>
                                            );
                                        })()}
                                    </div>
                                </div>
                            ))
                        ) : overdueForSelectedDate.length === 0 ? (
                            <div className="text-center py-12 border border-dashed border-slate-200 rounded-xl bg-slate-50 text-slate-500 text-xs">
                                {statusFilter === 'ALL'
                                    ? 'Tidak ada jadwal inspeksi pada tanggal ini.'
                                    : `Tidak ada tugas berstatus "${STATUS_FILTERS.find(([v]) => v === statusFilter)?.[1]}" pada tanggal ini.`}
                            </div>
                        ) : null}
                    </div>
                </div>

            </div>

            {/* Modal Buat Task Hari Ini (Khusus Admin — Tanggal Terkunci Hari Ini) */}
            {showCreateTodayModal && isAdmin && todayCreateOptions && (
                <div
                    role="dialog"
                    aria-modal="true"
                    className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4"
                >
                    <div className="bg-white rounded-2xl max-w-md w-full p-5 sm:p-6 shadow-2xl border border-slate-200">
                        <div className="flex items-start justify-between gap-3 mb-4">
                            <div>
                                <span className="inline-block text-[10px] font-black uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-200 mb-1.5">
                                    Khusus Hari Ini ({currentCalendarData.today})
                                </span>
                                <h3 className="text-base font-extrabold text-slate-900">Buat Tugas Inspeksi Hari Ini</h3>
                                <p className="text-xs text-slate-500 mt-0.5">
                                    Tugas langsung berstatus <strong>Jatuh Tempo</strong> dan hanya berlaku pada tanggal hari ini.
                                </p>
                            </div>
                            <button
                                type="button"
                                onClick={() => setShowCreateTodayModal(false)}
                                className="w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-500 flex items-center justify-center text-sm font-bold cursor-pointer shrink-0"
                            >
                                &times;
                            </button>
                        </div>

                        <form onSubmit={handleCreateTodaySubmit} className="space-y-4">
                            <div>
                                <div className="flex items-center justify-between mb-1.5">
                                    <label className="text-xs font-bold text-slate-700">
                                        Mesin <span className="text-rose-500">*</span>
                                    </label>
                                    <span className="text-[10px] font-semibold text-slate-400">
                                        {filteredTodayMachines.length} mesin
                                    </span>
                                </div>
                                <div className="border border-slate-200 rounded-xl overflow-hidden bg-white focus-within:border-slate-900 transition-colors">
                                    <div className="relative border-b border-slate-100 bg-slate-50/70">
                                        <input
                                            type="text"
                                            value={todayMachineSearch}
                                            onChange={(e) => setTodayMachineSearch(e.target.value)}
                                            placeholder="Cari kode / nama / lokasi mesin..."
                                            className="w-full bg-transparent pl-3 pr-7 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none"
                                        />
                                        {todayMachineSearch && (
                                            <button
                                                type="button"
                                                onClick={() => setTodayMachineSearch('')}
                                                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 text-xs font-bold cursor-pointer"
                                                aria-label="Hapus pencarian"
                                            >
                                                &times;
                                            </button>
                                        )}
                                    </div>
                                    <div className="max-h-40 overflow-y-auto divide-y divide-slate-100">
                                        {filteredTodayMachines.length > 0 ? (
                                            filteredTodayMachines.map((m) => {
                                                const isSelected = String(m.id) === todayMachineId;
                                                return (
                                                    <button
                                                        key={m.id}
                                                        type="button"
                                                        onClick={() => {
                                                            setTodayMachineId(String(m.id));
                                                            setTodayAssignedIds([]);
                                                        }}
                                                        className={`w-full text-left px-3 py-2 flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                                                            isSelected
                                                                ? 'bg-emerald-50 text-emerald-950'
                                                                : 'hover:bg-slate-50 text-slate-800'
                                                        }`}
                                                    >
                                                        <div className="min-w-0">
                                                            <div className="flex items-center gap-1.5">
                                                                <span className="font-mono text-[11px] font-extrabold text-slate-900 shrink-0">
                                                                    {m.machine_code}
                                                                </span>
                                                                <span className="text-xs font-semibold truncate">
                                                                    {m.machine_name}
                                                                </span>
                                                            </div>
                                                            {m.location && (
                                                                <span className="block text-[10px] text-slate-400 truncate mt-0.5">
                                                                    {m.location}
                                                                </span>
                                                            )}
                                                        </div>
                                                        {isSelected && (
                                                            <span className="text-emerald-600 text-xs font-black shrink-0">&#10003;</span>
                                                        )}
                                                    </button>
                                                );
                                            })
                                        ) : (
                                            <div className="py-5 text-center text-xs text-slate-400">
                                                Mesin tidak ditemukan.
                                            </div>
                                        )}
                                    </div>
                                </div>
                            </div>

                            <div>
                                <label className="block text-xs font-bold text-slate-700 mb-1">
                                    Formulir Inspeksi <span className="text-rose-500">*</span>
                                </label>
                                <select
                                    required
                                    value={todayFormId}
                                    onChange={(e) => setTodayFormId(e.target.value)}
                                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs text-slate-900 focus:border-slate-900 focus:outline-none"
                                >
                                    <option value="">-- Pilih Formulir --</option>
                                    {todayCreateOptions.forms.map((f) => (
                                        <option key={f.id} value={f.id}>
                                            {f.form_title} ({f.form_code})
                                        </option>
                                    ))}
                                </select>
                            </div>

                            <div>
                                <label className="block text-xs font-bold text-slate-700 mb-1">
                                    Batas Akhir / Tenggat <span className="text-rose-500">*</span>
                                </label>
                                <input
                                    type="date"
                                    required
                                    min={currentCalendarData.today}
                                    value={todayEndDate}
                                    onChange={(e) => setTodayEndDate(e.target.value)}
                                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs text-slate-900 focus:border-slate-900 focus:outline-none"
                                />
                                <p className="text-[10px] text-slate-400 mt-1">
                                    Task dimulai hari ini ({currentCalendarData.today}) dan berakhir pada tanggal tenggat yang dipilih.
                                </p>
                            </div>

                            {selectedTodayMachine && selectedTodayMachine.pics.length > 0 && (
                                <div>
                                    <label className="block text-xs font-bold text-slate-700 mb-1">
                                        Target PIC (Opsional)
                                    </label>
                                    <p className="text-[11px] text-slate-400 mb-2">
                                        Kosongkan jika boleh dikerjakan oleh semua PIC mesin ini.
                                    </p>
                                    <div className="space-y-1.5 max-h-32 overflow-y-auto border border-slate-200 rounded-xl p-2.5 bg-slate-50">
                                        {selectedTodayMachine.pics.map((pic) => {
                                            const checked = todayAssignedIds.includes(pic.id);
                                            return (
                                                <label key={pic.id} className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                                                    <input
                                                        type="checkbox"
                                                        checked={checked}
                                                        onChange={(e) => {
                                                            if (e.target.checked) {
                                                                setTodayAssignedIds([...todayAssignedIds, pic.id]);
                                                            } else {
                                                                setTodayAssignedIds(todayAssignedIds.filter((id) => id !== pic.id));
                                                            }
                                                        }}
                                                        className="rounded border-slate-300"
                                                    />
                                                    <span className="font-semibold">{pic.full_name}</span>
                                                    {pic.department && (
                                                        <span className="text-[10px] text-slate-400">({pic.department})</span>
                                                    )}
                                                </label>
                                            );
                                        })}
                                    </div>
                                </div>
                            )}

                            <div className="grid grid-cols-2 gap-2.5 pt-2">
                                <button
                                    type="button"
                                    disabled={isCreatingToday}
                                    onClick={() => setShowCreateTodayModal(false)}
                                    className="py-2 px-3 rounded-xl text-xs font-bold border border-slate-200 text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer disabled:opacity-50"
                                >
                                    Batal
                                </button>
                                <button
                                    type="submit"
                                    disabled={isCreatingToday || !todayMachineId || !todayFormId}
                                    className="py-2 px-3 rounded-xl text-xs font-bold bg-slate-900 hover:bg-slate-800 text-white transition-colors cursor-pointer disabled:opacity-50"
                                >
                                    {isCreatingToday ? 'Menyimpan...' : 'Buat Tugas Hari Ini'}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}
        </AppLayout>
    );
}