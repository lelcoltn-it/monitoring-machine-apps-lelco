import React, { useState } from 'react';
import { Head, Link, router, usePage } from '@inertiajs/react';
import AppLayout from '../../layouts/app-layout';
import TicketFormModal, { TicketFormContext } from '../../components/ticket-form-modal';
import { MachineConditionDialog } from '../../components/machine-condition-picker';
import type { MachineCondition } from '../../lib/machine-condition';

/** Aksi pipeline yang menunggu operator memilih kondisi mesin. */
type PendingAction =
  | { kind: 'acknowledge'; ticketCode: string; machineName: string }
  | { kind: 'status'; ticketCode: string; machineName: string; status: string }
  | { kind: 'verify'; ticketCode: string; machineName: string };

const STATUS_ACTION_LABEL: Record<string, string> = {
  IN_PROGRESS: 'Lanjutkan Repair',
  WAITING_SPAREPART: 'Tunggu Sparepart',
  WAITING_VENDOR: 'Tunggu Vendor',
};

/** Link foto yang membuka pop up gambar (bukan tab baru). */
function PhotoLink({ src, label }: { src: string; label: string }) {
  const [open, setOpen] = useState(false);

  React.useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="inline-block mt-1 mr-2 text-[9px] font-bold text-blue-600 hover:underline cursor-pointer"
      >
        {label}
      </button>
      {open && (
        <div
          className="fixed inset-0 z-[100] bg-black/80 flex items-center justify-center p-4"
          onClick={() => setOpen(false)}
        >
          <button
            type="button"
            aria-label="Tutup"
            onClick={() => setOpen(false)}
            className="absolute top-4 right-4 w-10 h-10 rounded-full bg-white/20 text-white text-2xl font-bold cursor-pointer"
          >
            ×
          </button>
          <img
            src={src}
            alt={label}
            onClick={(e) => e.stopPropagation()}
            className="max-w-full max-h-full object-contain rounded-lg"
          />
        </div>
      )}
    </>
  );
}

export interface BreakdownProblem {
  id: number;
  question_text: string;
  abnormal_options: string;
  answer_text?: string;
  note?: string;
  photo_evidence?: string;
  photo_evidences?: string[];
}

export interface BreakdownTicket {
  id: number;
  ticket_code: string;
  machine_id: number;
  machine_code: string;
  machine_name: string;
  location: string;
  problems: BreakdownProblem[];
  status: 'OPEN' | 'IN_PROGRESS' | 'ACKNOWLEDGED' | 'UNDER_REPAIR' | 'WAITING_SPAREPART' | 'WAITING_VENDOR' | 'READY_FOR_CLOSING' | 'CLOSED';
  pipelineStage: 'REPORT' | 'REPAIR' | 'WAITING' | 'CLOSING & VERIFICATION' | 'COMPLETED';
  source_type: 'AUTO_REPORT' | 'MANUAL_REPORT';
  reported_by_name?: string;  
  assigned_to_name?: string;  
  verified_by_name?: string;  
  root_cause?: string;
  corrective_action?: string;
  verification_notes?: string;
  reported_at: string;
  started_at?: string;
  closed_at?: string;         // <-- Pastikan ada
  verified_at?: string;       // <-- Pastikan ada
  breakdownMinutes: number;
  has_repair_submission?: boolean;
  has_closing_submission?: boolean;
  can_view_detail?: boolean;
}

interface BreakdownIndexProps {
  breakdowns?: BreakdownTicket[];
}

interface User {
  id: number;
  full_name: string;
  role: string;
}

interface PageProps {
  auth?: { user?: User };
  flash?: { success?: string; error?: string };
  [key: string]: any;
}

interface StageFilter {
  key: BreakdownTicket['pipelineStage'];
  label: string;
}

const BREAKDOWN_STAGES: StageFilter[] = [
  { key: 'REPORT', label: '1. Report' },
  { key: 'REPAIR', label: '2. Repair' },
  { key: 'WAITING', label: '3. Waiting' },
  { key: 'CLOSING & VERIFICATION', label: '4. Closing & Verification' },
  { key: 'COMPLETED', label: '5. Completed' },
];

export default function BreakdownIndex({ breakdowns = [] }: BreakdownIndexProps) {
  const [selectedStages, setSelectedStages] = useState<BreakdownTicket['pipelineStage'][]>([]);
  const [continueRepair, setContinueRepair] = useState<BreakdownTicket | null>(null);
  const [ticketForm, setTicketForm] = useState<{ ticketCode: string; context: TicketFormContext } | null>(null);
  const [pendingAction, setPendingAction] = useState<PendingAction | null>(null);
  const [actionSubmitting, setActionSubmitting] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const openAction = (action: PendingAction) => {
    setActionError(null);
    setPendingAction(action);
  };

  const runPendingAction = (machineCondition: MachineCondition) => {
    if (!pendingAction) return;

    const options = {
      preserveScroll: true,
      onSuccess: () => setPendingAction(null),
      onError: (errors: Record<string, string>) =>
        setActionError(errors.machine_condition ?? Object.values(errors)[0] ?? 'Gagal menyimpan.'),
      onFinish: () => setActionSubmitting(false),
    };

    setActionSubmitting(true);

    if (pendingAction.kind === 'acknowledge') {
      router.post(`/breakdowns/${pendingAction.ticketCode}/acknowledge`, { machine_condition: machineCondition }, options);
    } else if (pendingAction.kind === 'status') {
      router.put(
        `/breakdowns/${pendingAction.ticketCode}/status`,
        { status: pendingAction.status, machine_condition: machineCondition },
        options,
      );
    } else {
      router.put(`/breakdowns/${pendingAction.ticketCode}/verify-close`, { machine_condition: machineCondition }, options);
    }
  };

  const pendingTitle = !pendingAction
    ? ''
    : pendingAction.kind === 'acknowledge'
      ? 'Terima Tiket'
      : pendingAction.kind === 'verify'
        ? 'Verifikasi & Tutup Tiket'
        : STATUS_ACTION_LABEL[pendingAction.status] ?? 'Ubah Status Tiket';

  const toggleStageFilter = (stageKey: BreakdownTicket['pipelineStage']) => {
    if (selectedStages.includes(stageKey)) {
      setSelectedStages(selectedStages.filter((s) => s !== stageKey));
    } else {
      setSelectedStages([...selectedStages, stageKey]);
    }
  };

  const clearFilters = () => {
    setSelectedStages([]);
  };

  const visibleStages = selectedStages.length > 0
    ? BREAKDOWN_STAGES.filter((s) => selectedStages.includes(s.key))
    : BREAKDOWN_STAGES;

  // Form repair / closing diisi lewat modal berisi pertanyaan dari template form (ticket_submissions)
  const openTicketForm = (ticketCode: string, context: TicketFormContext) => {
    setTicketForm({ ticketCode, context });
  };

  const handleAcknowledge = (b: BreakdownTicket) =>
    openAction({ kind: 'acknowledge', ticketCode: b.ticket_code, machineName: b.machine_name });

  const handleUpdateStatus = (b: BreakdownTicket, newStatus: string) =>
    openAction({ kind: 'status', ticketCode: b.ticket_code, machineName: b.machine_name, status: newStatus });

  const formatDowntime = (minutes: number): string => {
    const m = Math.round(Number(minutes || 0));
    if (m < 60) return `${m} min`;
    const h = Math.floor(m / 60);
    const r = m % 60;
    return `${h}j ${r}m`;
  };

  const getBadgeClass = (status: BreakdownTicket['status']): string => {
    switch (status) {
      case 'OPEN':
        return 'bg-amber-100 text-amber-800 border-amber-200';
      case 'IN_PROGRESS':
      case 'UNDER_REPAIR':
      case 'ACKNOWLEDGED':
        return 'bg-blue-100 text-blue-800 border-blue-200';
      case 'WAITING_SPAREPART':
      case 'WAITING_VENDOR':
        return 'bg-purple-100 text-purple-800 border-purple-200';
      case 'READY_FOR_CLOSING':
        return 'bg-sky-100 text-sky-800 border-sky-200';
      case 'CLOSED':
        return 'bg-emerald-100 text-emerald-800 border-emerald-200';
      default:
        return 'bg-slate-100 text-slate-700 border-slate-200';
    }
  };

  const { auth } = usePage<PageProps>().props;
  const userRole = auth?.user?.role?.toUpperCase();
  const isAdmin = userRole === 'ADMIN';
  const canHandleBreakdown = userRole === 'ADMIN' || userRole === 'MAINTENANCE';
  const canVerify = userRole === 'ADMIN' || userRole === 'SUPERVISOR';

  return (
    <AppLayout>
      <Head title="Machine Breakdown Pipeline" />

      {/* Header Halaman */}
      <div className="mb-6">
        <h1 className="text-2xl md:text-3xl font-extrabold text-slate-900 tracking-tight">Breakdown Mesin</h1>
        <p className="text-sm text-slate-500 mt-1">
          Corrective maintenance pipeline. Durasi breakdown dihitung sejak laporan masuk sampai mesin diverifikasi RUNNING kembali.
        </p>
      </div>

      {/* Filter Pipeline Multi-Select */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-sm mb-6">
        <div className="flex items-center justify-between gap-4 mb-3">
          <div>
            <span className="text-[10px] font-black uppercase tracking-wider text-slate-400 block">FILTER PIPELINE</span>
            <h2 className="text-sm font-extrabold text-slate-900 mt-0.5">Pilih satu atau beberapa tahap</h2>
          </div>
          <button
            type="button"
            onClick={clearFilters}
            className={`text-xs font-bold px-3 py-1.5 rounded-lg border transition-colors ${
              selectedStages.length === 0
                ? 'bg-slate-900 text-white border-slate-900'
                : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
            }`}
          >
            Tampilkan Semua
          </button>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
          {BREAKDOWN_STAGES.map((stg) => {
            const count = breakdowns.filter((b) => b.pipelineStage === stg.key).length;
            const isActive = selectedStages.includes(stg.key);

            return (
              <button
                key={stg.key}
                type="button"
                onClick={() => toggleStageFilter(stg.key)}
                className={`flex items-center justify-between px-3 py-2.5 rounded-xl border text-xs font-bold transition-all ${
                  isActive
                    ? 'bg-slate-900 text-white border-slate-900 shadow-sm'
                    : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                }`}
              >
                <span>{stg.label}</span>
                <span
                  className={`inline-flex items-center justify-center min-w-[20px] h-5 px-1.5 rounded-full text-[10px] font-black ${
                    isActive ? 'bg-white/20 text-white' : 'bg-white text-slate-900 border border-slate-200'
                  }`}
                >
                  {count}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Kanban Pipeline Board */}
      <div className="flex gap-6 overflow-x-auto pb-6">
        {visibleStages.map((stage) => {
          const items = breakdowns.filter((b) => b.pipelineStage === stage.key);

          return (
            <div key={stage.key} className="w-[340px] shrink-0 bg-slate-100/80 border border-slate-200 rounded-2xl p-3.5 flex flex-col shadow-xs">
              <div className="flex items-center justify-between border-b border-slate-200 pb-2.5 mb-3 px-1">
                <div>
                  <span className="text-[9px] font-black tracking-wider uppercase text-slate-400 block">PIPELINE</span>
                  <h3 className="font-extrabold text-slate-900 text-base leading-tight">{stage.label}</h3>
                </div>
                <span className="bg-slate-900 text-white text-xs font-black px-2.5 py-1 rounded-full">
                  {items.length}
                </span>
              </div>

              <div className="space-y-3.5 flex-1 max-h-[70vh] overflow-y-auto pr-1">
                {items.length > 0 ? (
                  items.map((b) => (
                    <article key={b.id} className="bg-white border border-slate-200 rounded-xl p-3.5 shadow-sm hover:shadow-md transition-shadow">
                      {/* Header Tiket */}
                      <div className="flex items-start justify-between gap-2 mb-2">
                        <div>
                          <div className="flex items-center gap-1.5 flex-wrap">
                            {b.can_view_detail ? (
                              <Link
                                href={`/breakdowns/${b.ticket_code}`}
                                title="Lihat detail tiket dan isi submission form"
                                className="text-[10px] font-extrabold font-mono text-slate-500 hover:text-slate-900 hover:underline"
                              >
                                {b.ticket_code}
                              </Link>
                            ) : (
                              <span className="text-[10px] font-extrabold font-mono text-slate-500">
                                {b.ticket_code}
                              </span>
                            )}
                            {/* Badge Source Type */}
        <span className={`text-[9px] font-bold px-1.5 py-0.5 rounded border ${
          b.source_type === 'AUTO_REPORT'
            ? 'bg-indigo-50 text-indigo-700 border-indigo-200' 
            : 'bg-amber-50 text-amber-700 border-amber-200'
        }`}>
          {b.source_type === 'AUTO_REPORT' ? '🤖 Auto Report' : '👤 Manual Report'}
        </span>
      </div>

                          <h4 className="font-extrabold text-slate-900 text-sm leading-snug mt-1">{b.machine_name}</h4>
                          <span className="text-[11px] text-slate-400 block mt-0.5">
                            {b.machine_code} &bull; {b.location}
                          </span>
                        </div>
                        <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border shrink-0 ${getBadgeClass(b.status)}`}>
                          {b.status === 'READY_FOR_CLOSING' && !canVerify ? 'WAITING_VERIFICATION' : b.status}
                        </span>
                      </div>

                      {/* Daftar Temuan Abnormal (JSON Array List) */}
<div className="bg-slate-50 p-2.5 rounded-xl border border-slate-100 mb-2.5 text-xs">
  <span className="font-bold text-slate-700 block mb-1.5">
    Temuan Breakdown ({b.problems?.length || 0}):
  </span>
  
  <div className="max-h-32 overflow-y-auto space-y-2 pr-1">
    {b.problems && b.problems.length > 0 ? (
      b.problems.map((prob, idx) => (
        <div key={idx} className="bg-white p-2 rounded-lg border border-slate-200/80 shadow-2xs">
          <div className="font-bold text-slate-800 text-[11px]">
            {idx + 1}. {prob.question_text}
          </div>
          {prob.abnormal_options && (
            <div className="text-rose-600 font-medium text-[10px] mt-0.5">
              Opsi: {prob.abnormal_options}
            </div>
          )}
          {prob.answer_text && (
            <div className="text-rose-600 font-medium text-[10px] mt-0.5">
              {prob.answer_text}
            </div>
          )}
          {prob.note && (
            <div className="text-slate-500 text-[10px] italic mt-0.5">
              &ldquo;{prob.note}&rdquo;
            </div>
          )}
          {(prob.photo_evidences?.length ? prob.photo_evidences : prob.photo_evidence ? [prob.photo_evidence] : []).map((p, i) => (
            <PhotoLink key={p} src={`/storage/${p}`} label={`Foto Evidence ${i + 1}`} />
          ))}
        </div>
      ))
    ) : (
      <p className="text-slate-500 italic text-[11px]">Tidak ada rincian masalah.</p>
    )}
  </div>
</div>

                      {/* Informasi Personil & Waktu (Dibuat Dinamis Sesuai Data yang Tersedia) */}
                      <div className="mb-2.5 text-[11px] text-slate-500 space-y-1 bg-slate-50/50 p-2.5 rounded-lg border border-slate-100">
                        {/* Pelapor (Hanya untuk Manual Report) */}
                        {b.source_type === 'MANUAL_REPORT' && (
                          <div className="flex justify-between">
                            <span className="text-slate-400">Pelapor:</span>
                            <strong className="text-slate-700">{b.reported_by_name || 'Operator'}</strong>
                          </div>
                        )}

                        {/* Teknisi yang Menangani */}
                        <div className="flex justify-between">
                          <span className="text-slate-400">Assigned To:</span>
                          <strong className="text-blue-600">{b.assigned_to_name || 'Belum ditugaskan'}</strong>
                        </div>

                        {/* Verifikator (Jika sudah masuk tahap Closing / Verified) */}
                        {b.verified_by_name && (
                          <div className="flex justify-between">
                            <span className="text-slate-400">Verified By:</span>
                            <strong className="text-emerald-700">{b.verified_by_name}</strong>
                          </div>
                        )}
                      </div>

                      {/* Metrik Waktu & Downtime */}
                      <div className="grid grid-cols-2 gap-2 my-2.5 p-2 bg-slate-50 rounded-lg text-[11px]">
                        <div>
                          <span className="text-[9px] text-slate-400 block">Reported At</span>
                          <span className="font-semibold text-slate-700 block mt-0.5">{b.reported_at || '-'}</span>
                        </div>
                        <div>
                          <span className="text-[9px] text-slate-400 block">Total Downtime</span>
                          <span className="font-bold text-slate-900 block mt-0.5">{formatDowntime(b.breakdownMinutes)}</span>
                        </div>
                        {b.started_at && (
                          <div>
                            <span className="text-[9px] text-slate-400 block">Started Repair</span>
                            <span className="font-semibold text-slate-700 block mt-0.5">{b.started_at || '-'}</span>
                          </div>
                        )}
                        {b.closed_at && (
                          <div>
                            <span className="text-[9px] text-slate-400 block">Closed At</span>
                            <span className="font-semibold text-slate-700 block mt-0.5">{b.closed_at || '-'}</span>
                          </div>
                        )}
                        {b.verified_at && (
                          <div>
                            <span className="text-[9px] text-slate-400 block">Verified At</span>
                            <span className="font-semibold text-slate-700 block mt-0.5">{b.verified_at || '-'}</span>
                          </div>
                        )}
                      </div>

                      {/* Root Cause & Corrective Action */}
                      {(b.root_cause || b.corrective_action) && (
                        <div className="mb-3 p-2 rounded-lg bg-emerald-50/50 border border-emerald-100 text-[11px] space-y-1">
                          {b.root_cause && <p><strong className="text-emerald-800">Root Cause:</strong> {b.root_cause}</p>}
                          {b.corrective_action && <p><strong className="text-emerald-800">Action:</strong> {b.corrective_action}</p>}
                        </div>
                      )}

                      {/* Status pengisian form transisi tiket */}
                      {(b.pipelineStage !== 'COMPLETED' || b.can_view_detail) && (
                        <div className="mb-2 flex flex-wrap items-center gap-1.5 text-[10px] font-bold">
                          {b.pipelineStage !== 'COMPLETED' && (
                            <>
                              <span
                                className={`px-2 py-0.5 rounded-full border ${
                                  b.has_repair_submission
                                    ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                    : 'bg-slate-50 text-slate-500 border-slate-200'
                                }`}
                              >
                                Form Repair: {b.has_repair_submission ? 'Sudah diisi' : 'Belum diisi'}
                              </span>
                              <span
                                className={`px-2 py-0.5 rounded-full border ${
                                  b.has_closing_submission
                                    ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                    : 'bg-slate-50 text-slate-500 border-slate-200'
                                }`}
                              >
                                Form Closing: {b.has_closing_submission ? 'Sudah diisi' : 'Belum diisi'}
                              </span>
                            </>
                          )}
                          {b.can_view_detail && (
                            <Link
                              href={`/breakdowns/${b.ticket_code}`}
                              className="px-2 py-0.5 rounded-full border border-slate-300 bg-white text-slate-600 hover:bg-slate-900 hover:text-white transition-colors"
                            >
                              Lihat Isi Form
                            </Link>
                          )}
                        </div>
                      )}

                      {/* Tombol Aksi Berdasarkan Tahap Pipeline */}
                      <div className="space-y-2 pt-2 border-t border-slate-100">
                   {/* 1. TAHAP REPORT (hanya MAINTENANCE & ADMIN) */}
  {b.pipelineStage === 'REPORT' && canHandleBreakdown && (
    <div className="space-y-1.5">
      {b.status === 'OPEN' && (
        <button
          type="button"
          onClick={() => handleAcknowledge(b)}
          className="w-full py-1.5 px-2 text-[11px] font-bold text-white bg-blue-600 hover:bg-blue-700 rounded-lg text-center transition-colors shadow-xs"
        >
          Terima
        </button>
      )}

      {b.status === 'ACKNOWLEDGED' && (
        <button
          type="button"
          onClick={() => openTicketForm(b.ticket_code, 'START_REPAIR')}
          className="w-full py-1.5 px-2 text-[11px] font-bold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg text-center transition-colors shadow-xs"
        >
          Mulai Repair (Isi Form)
        </button>
      )}
    </div>
  )}
               {b.pipelineStage === 'REPAIR' && canHandleBreakdown && (
  <div className="space-y-2">
    {/* Baris 1: Pilihan Status Menunggu (Sparepart / Vendor) */}
    <div className="grid grid-cols-2 gap-1.5">
      <button
        type="button"
        onClick={() => handleUpdateStatus(b, 'WAITING_SPAREPART')}
        className="py-1.5 px-1 text-[10px] font-bold text-purple-700 bg-purple-50 hover:bg-purple-100 rounded-lg border border-purple-200 text-center transition-colors truncate"
      >
        Tunggu Sparepart
      </button>
      <button
        type="button"
        onClick={() => handleUpdateStatus(b, 'WAITING_VENDOR')}
        className="py-1.5 px-1 text-[10px] font-bold text-purple-700 bg-purple-50 hover:bg-purple-100 rounded-lg border border-purple-200 text-center transition-colors truncate"
      >
        Tunggu Vendor
      </button>
    </div>

    {/* Baris 2: Tombol Close Ticket (Aksi Utama Selesai Repair) */}
    <button
      type="button"
      onClick={() => openTicketForm(b.ticket_code, 'CLOSE_TICKET')}
      className="w-full py-2 px-3 text-[11px] font-extrabold text-white bg-slate-900 hover:bg-slate-800 rounded-xl text-center transition-shadow shadow-xs flex items-center justify-center gap-1.5"
    >
      <span>✓ Selesaikan &amp; Close Ticket (Isi Form)</span>
    </button>
  </div>
)}

                        {b.pipelineStage === 'CLOSING & VERIFICATION' && canVerify && (
                          <button
                            type="button"
                            onClick={() => openAction({ kind: 'verify', ticketCode: b.ticket_code, machineName: b.machine_name })}
                            className="w-full py-1.5 px-2 text-[11px] font-bold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg text-center transition-colors shadow-xs cursor-pointer"
                          >
                            Verifikasi & Selesaikan (Closed)
                          </button>
                        )}

                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => router.get(`/machines/${b.machine_id}`)}
                            className="flex-1 py-1.5 px-2 text-[11px] font-bold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg text-center transition-colors"
                          >
                            Lihat Mesin
                          </button>
                          {b.pipelineStage === 'WAITING' && (

                          <button
                            type="button"
                            onClick={() => handleUpdateStatus(b, 'IN_PROGRESS')}
                            className="flex-1 py-1.5 px-2 text-[11px] font-bold text-white bg-slate-900 hover:bg-slate-800 rounded-lg text-center transition-colors"
                          >
                            Lanjutkan Repair
                          </button>
                          )}
                        </div>
                      </div>
                    </article>
                  ))
                ) : (
                  <div className="p-6 text-center text-xs text-slate-400 border border-dashed border-slate-300 rounded-xl bg-white/50">
                    Tidak ada case pada tahap ini.
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {pendingAction && (
        <MachineConditionDialog
          title={pendingTitle}
          description={`Tiket ${pendingAction.ticketCode} - ${pendingAction.machineName}. Pilih kondisi mesin saat ini, status mesin akan diperbarui.`}
          confirmLabel={pendingAction.kind === 'verify' ? 'Ya, Verifikasi' : 'Simpan'}
          submitting={actionSubmitting}
          error={actionError}
          onConfirm={runPendingAction}
          onClose={() => setPendingAction(null)}
        />
      )}

      {ticketForm && (
        <TicketFormModal
          ticketCode={ticketForm.ticketCode}
          context={ticketForm.context}
          onClose={() => setTicketForm(null)}
        />
      )}

    </AppLayout>
  );
}
