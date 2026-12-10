import React, { useMemo, useRef, useState } from 'react';
import {
  Search,
  AlertTriangle,
  CheckCircle2,
  Clock,
  Download,
  ChevronDown,
  ChevronUp,
  ArrowUpLeft,
  Eye,
} from 'lucide-react';
import {
  ALL_SPECIALTY_TAGS,
  AllocationResult,
  Doctor,
  Specialty,
  SpecialtyTag,
  SystemSettings,
} from '../types/allocation';
import { getTagStyle } from '../data/seedData';
import { exportResultsExcel } from '../utils/importExport';
import {
  getCompletedDoctorsSorted,
  getPendingDoctorsSorted,
} from '../utils/allocationViews';
import { buildDynamicRankMap, sortDoctorsByGpaDesc } from '../utils/doctorRanking';
import { getActiveDoctors } from '../utils/doctorStatus';
import { isSubmissionEffectivelyOpen } from '../utils/submissionDeadline';
import {
  SeatsSummaryModal,
  SubmissionStatusModal,
} from './PublicQuickStatModals';

interface PublicResultsViewProps {
  specialties: Specialty[];
  doctors: Doctor[];
  allocation: AllocationResult;
  settings: SystemSettings;
  onGoToAdmin: () => void;
  onGoToDoctorPortal?: () => void;
  canViewDoctorPreferences?: boolean;
  onInspectDoctor?: (doctor: Doctor) => void;
}

type SeatFilter = 'all' | 'available' | 'full' | 'zero';
type ViewMode = 'completed' | 'pending' | 'specialties' | 'doctors';

export const PublicResultsView: React.FC<PublicResultsViewProps> = ({
  specialties,
  doctors,
  allocation,
  settings,
  onGoToAdmin,
  onGoToDoctorPortal,
  canViewDoctorPreferences = false,
  onInspectDoctor,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [seatFilter, setSeatFilter] = useState<SeatFilter>('all');
  const [tagFilter, setTagFilter] = useState<SpecialtyTag | 'all'>('all');
  const [viewMode, setViewMode] = useState<ViewMode>('completed');
  const [collapsedSpecIds, setCollapsedSpecIds] = useState<Record<string, boolean>>({});
  const [isSeatsModalOpen, setIsSeatsModalOpen] = useState(false);
  const [isStatusModalOpen, setIsStatusModalOpen] = useState(false);
  const resultsTableRef = useRef<HTMLDivElement>(null);

  const scrollToResultsTable = () => {
    window.requestAnimationFrame(() => {
      resultsTableRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  };

  const activeDoctors = useMemo(() => getActiveDoctors(doctors), [doctors]);

  const doctorMap = useMemo(
    () => new Map(activeDoctors.map((d) => [d.id, d])),
    [activeDoctors]
  );
  const dynamicRankByDoctorId = useMemo(
    () => buildDynamicRankMap(activeDoctors),
    [activeDoctors]
  );

  const query = searchQuery.trim().toLowerCase();

  const filteredSpecialties = useMemo(() => {
    return specialties.filter((spec) => {
      const acceptedIds = allocation.bySpecialtyId[spec.id] || [];
      const remaining = allocation.remainingSeatsBySpecialty[spec.id] ?? 0;

      if (seatFilter === 'zero' && spec.seats !== 0) return false;
      if (seatFilter === 'available' && (spec.seats === 0 || remaining === 0)) return false;
      if (seatFilter === 'full' && (spec.seats === 0 || remaining > 0)) return false;

      if (tagFilter !== 'all' && !spec.tags.includes(tagFilter)) return false;

      if (query) {
        const matchesSpecName = spec.name.toLowerCase().includes(query);
        const matchesDoctor = acceptedIds.some((id) => {
          const doc = doctorMap.get(id);
          if (!doc) return false;
          const dynRank = dynamicRankByDoctorId.get(doc.id) ?? doc.seq;
          return (
            doc.fullName.toLowerCase().includes(query) ||
            String(dynRank).includes(query) ||
            doc.workplace.toLowerCase().includes(query)
          );
        });
        return matchesSpecName || matchesDoctor;
      }

      return true;
    });
  }, [specialties, allocation, seatFilter, tagFilter, query, doctorMap, dynamicRankByDoctorId]);

  const sortedDoctorsForTable = useMemo(() => {
    return sortDoctorsByGpaDesc(activeDoctors).filter((doc) => {
      if (!query) return true;
      const alloc = allocation.byDoctorId[doc.id];
      const dynRank = dynamicRankByDoctorId.get(doc.id) ?? doc.seq;
      return (
        doc.fullName.toLowerCase().includes(query) ||
        String(dynRank).includes(query) ||
        doc.workplace.toLowerCase().includes(query) ||
        (alloc?.specialtyName?.toLowerCase().includes(query) ?? false)
      );
    });
  }, [activeDoctors, allocation, query, dynamicRankByDoctorId]);

  const { totalCompletedCount, filteredCompleted: completedDoctorsForTable } = useMemo(
    () => getCompletedDoctorsSorted(activeDoctors, allocation, searchQuery),
    [activeDoctors, allocation, searchQuery]
  );

  const { totalPendingCount, filteredPending: pendingDoctorsForTable } = useMemo(
    () => getPendingDoctorsSorted(activeDoctors, searchQuery),
    [activeDoctors, searchQuery]
  );

  const filteredWaitlist = useMemo(() => {
    const ids = [...allocation.tiePendingDoctorIds, ...allocation.waitlistDoctorIds];
    return sortDoctorsByGpaDesc(
      ids.map((id) => doctorMap.get(id)).filter((d): d is Doctor => Boolean(d))
    ).filter((doc) => {
      if (!query) return true;
      const dynRank = dynamicRankByDoctorId.get(doc.id) ?? doc.seq;
      return (
        doc.fullName.toLowerCase().includes(query) ||
        String(dynRank).includes(query) ||
        doc.workplace.toLowerCase().includes(query)
      );
    });
  }, [allocation, doctorMap, query, dynamicRankByDoctorId]);

  const totalRemaining = Math.max(
    0,
    allocation.totalSeats - allocation.filledSeats - allocation.heldSeats
  );

  const toggleCollapse = (specId: string) => {
    setCollapsedSpecIds((prev) => ({ ...prev, [specId]: !prev[specId] }));
  };

  const renderDoctorName = (doc: Doctor) => {
    if (!canViewDoctorPreferences || !onInspectDoctor) {
      return <span>{doc.fullName}</span>;
    }
    return (
      <button
        type="button"
        onClick={() => onInspectDoctor(doc)}
        title="عرض تفاصيل اختيارات ورغبات الطبيب"
        aria-label={`عرض اختيارات ورغبات ${doc.fullName}`}
        className="group inline-flex items-center gap-1.5 text-right font-medium text-slate-900 hover:text-teal-800 focus:outline-none focus:underline"
      >
        <span className="group-hover:underline decoration-teal-600/60 underline-offset-2">
          {doc.fullName}
        </span>
        <Eye
          aria-hidden="true"
          className="h-3.5 w-3.5 shrink-0 text-slate-400 transition-colors group-hover:text-teal-700"
        />
      </button>
    );
  };

  return (
    <div className="mx-auto max-w-7xl space-y-6 px-4 py-6 sm:px-6">
      {/* Page Title & Approval Status */}
      <div className="flex flex-col gap-4 border-b border-slate-200 pb-5 md:flex-row md:items-end md:justify-between">
        <div>
          <p className="text-xs font-medium text-slate-500">
            شعبة التدريب والتطوير · المفاضلة الإلكترونية حسب المعدل التراكمي
          </p>
          <h1 className="font-display mt-1 text-2xl font-bold text-slate-900 sm:text-3xl">
            النتائج الحية لتوزيع الاختصاصات الطبية
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div
            className={`inline-flex items-center gap-2 rounded-lg border px-3.5 py-2 text-xs font-semibold ${
              settings.isFinalized
                ? 'border-emerald-300 bg-emerald-50 text-emerald-900'
                : 'border-amber-300 bg-amber-50 text-amber-900'
            }`}
          >
            {settings.isFinalized ? (
              <>
                <CheckCircle2 className="h-4 w-4 text-emerald-700" />
                <span>النتائج معتمدة نهائياً</span>
              </>
            ) : (
              <>
                <Clock className="h-4 w-4 text-amber-700" />
                <span>مسودة حية — التوزيع يتحدث تلقائياً</span>
              </>
            )}
          </div>

          <button
            type="button"
            onClick={() => exportResultsExcel(specialties, activeDoctors, allocation)}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0"
          >
            <Download className="h-3.5 w-3.5" />
            <span>تصدير النتائج Excel</span>
          </button>
        </div>
      </div>

      {/* Active Tie-Break Conflict Alert */}
      {allocation.conflicts.length > 0 && (
        <div
          role="alert"
          className="flex flex-col justify-between gap-4 rounded-xl border border-amber-300 bg-amber-50 p-4 sm:flex-row sm:items-center"
        >
          <div className="flex items-start gap-3">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-700" />
            <div>
              <h2 className="text-sm font-bold text-amber-950">
                تنبيه: توجد {allocation.conflicts.length} حالة تعادل في المعدل التراكمي بانتظار الحسم
                اليدوي
              </h2>
              <p className="mt-0.5 text-xs text-amber-900">
                {allocation.conflicts
                  .map(
                    (c) =>
                      `اختصاص ${c.specialtyName} (المعدل ${Number(c.gpa.toFixed(5))} · ${c.tiedDoctorIds.length} أطباء على ${c.availableSeats} مقعد)`
                  )
                  .join(' — ')}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onGoToAdmin}
            className="inline-flex items-center gap-1.5 rounded-lg bg-amber-800 px-3.5 py-2 text-xs font-semibold text-white hover:bg-amber-900 whitespace-nowrap shrink-0"
          >
            <span>حسم التعادل في الإدارة</span>
            <ArrowUpLeft className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* 4-Card Interactive Responsive Quick Statistics Strip (2x2 Mobile, 4x1 Desktop) */}
      <div
        data-testid="public-quick-stats-strip"
        className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4"
      >
        {/* Card 1: Submission Status (Opens quick status modal) */}
        <button
          type="button"
          data-testid="quick-stat-submission-status"
          onClick={() => setIsStatusModalOpen(true)}
          aria-label="عرض تفاصيل حالة التقديم والحد الأدنى وموعد الإغلاق"
          className="group relative flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-3.5 sm:p-4 text-right cursor-pointer transition-all duration-150 hover:-translate-y-0.5 hover:border-teal-400 hover:shadow-md active:translate-y-0 focus-visible:outline-2 focus-visible:outline-teal-700"
        >
          <div className="flex items-center justify-between gap-2 w-full">
            <p className="text-[11px] sm:text-xs font-medium text-slate-500">حالة التقديم</p>
            <ArrowUpLeft
              aria-hidden="true"
              className="h-3.5 w-3.5 shrink-0 text-slate-400 transition-transform duration-150 group-hover:-translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-teal-700"
            />
          </div>
          {isSubmissionEffectivelyOpen(settings) ? (
            <>
              <p className="mt-1.5 text-lg sm:text-2xl font-bold text-emerald-700">
                مفتوح 🟢
              </p>
              <p className="mt-1 text-[11px] text-slate-500 truncate w-full">
                اضغط للتفاصيل وبوابة الطبيب
              </p>
            </>
          ) : (
            <>
              <p className="mt-1.5 text-lg sm:text-2xl font-bold text-red-700">
                مغلق 🔴
              </p>
              <p className="mt-1 text-[11px] text-slate-500 truncate w-full">
                {settings.isFinalized ? 'تم اعتماد النتائج نهائياً' : 'التعديل متوقف حالياً'}
              </p>
            </>
          )}
        </button>

        {/* Card 2: Completed Doctors (Activates Completed view + smooth scroll) */}
        <button
          type="button"
          data-testid="quick-stat-completed"
          onClick={() => {
            setViewMode('completed');
            scrollToResultsTable();
          }}
          aria-label="عرض جدول المكملين للترشيح حسب المعدل"
          className={`group relative flex flex-col justify-between rounded-xl border bg-white p-3.5 sm:p-4 text-right cursor-pointer transition-all duration-150 hover:-translate-y-0.5 hover:border-teal-400 hover:shadow-md active:translate-y-0 focus-visible:outline-2 focus-visible:outline-teal-700 ${
            viewMode === 'completed'
              ? 'border-teal-300 ring-1 ring-teal-200/70'
              : 'border-slate-200'
          }`}
        >
          <div className="flex items-center justify-between gap-2 w-full">
            <p className="text-[11px] sm:text-xs font-medium text-slate-500">المكملون للترشيح</p>
            <ArrowUpLeft
              aria-hidden="true"
              className="h-3.5 w-3.5 shrink-0 text-slate-400 transition-transform duration-150 group-hover:-translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-teal-700"
            />
          </div>
          <div className="mt-1.5 flex flex-wrap items-baseline gap-1.5">
            <span className="font-mono-tabular text-xl sm:text-2xl font-bold text-teal-700">
              {totalCompletedCount}
            </span>
            <span className="font-mono-tabular text-[11px] sm:text-xs font-medium text-slate-500">
              من {activeDoctors.length}
            </span>
          </div>
          <p className="mt-1 text-[11px] text-slate-500 truncate w-full">
            نسبة الإكمال:{' '}
            <span className="font-mono-tabular font-semibold text-slate-700">
              {activeDoctors.length > 0
                ? Math.round((totalCompletedCount / activeDoctors.length) * 100)
                : 0}
              %
            </span>
          </p>
        </button>

        {/* Card 3: Pending Doctors (Activates Pending view + smooth scroll) */}
        <button
          type="button"
          data-testid="quick-stat-pending"
          onClick={() => {
            setViewMode('pending');
            scrollToResultsTable();
          }}
          aria-label="عرض جدول غير المكملين للترشيح"
          className={`group relative flex flex-col justify-between rounded-xl border bg-white p-3.5 sm:p-4 text-right cursor-pointer transition-all duration-150 hover:-translate-y-0.5 hover:border-amber-400 hover:shadow-md active:translate-y-0 focus-visible:outline-2 focus-visible:outline-teal-700 ${
            viewMode === 'pending'
              ? 'border-amber-300 ring-1 ring-amber-200/80'
              : 'border-slate-200'
          }`}
        >
          <div className="flex items-center justify-between gap-2 w-full">
            <p className="text-[11px] sm:text-xs font-medium text-slate-500">
              غير المكملين للترشيح
            </p>
            <ArrowUpLeft
              aria-hidden="true"
              className="h-3.5 w-3.5 shrink-0 text-slate-400 transition-transform duration-150 group-hover:-translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-amber-700"
            />
          </div>
          <div className="mt-1.5 flex flex-wrap items-baseline gap-1.5">
            <span
              className={`font-mono-tabular text-xl sm:text-2xl font-bold ${
                totalPendingCount > 0 ? 'text-amber-700' : 'text-emerald-700'
              }`}
            >
              {totalPendingCount}
            </span>
            <span className="font-mono-tabular text-[11px] sm:text-xs font-medium text-slate-500">
              من {activeDoctors.length}
            </span>
          </div>
          <p className="mt-1 text-[11px] text-slate-500 truncate w-full">
            {totalPendingCount > 0 ? 'اضغط لعرض القائمة المتبقية' : 'أكمل جميع النشطين التقديم'}
          </p>
        </button>

        {/* Card 4: Total Available Seats (Opens Seats Summary modal) */}
        <button
          type="button"
          data-testid="quick-stat-total-seats"
          onClick={() => setIsSeatsModalOpen(true)}
          aria-label="عرض ملخص المقاعد والاختصاصات التي تحتوي على شاغر"
          className="group relative flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-3.5 sm:p-4 text-right cursor-pointer transition-all duration-150 hover:-translate-y-0.5 hover:border-teal-400 hover:shadow-md active:translate-y-0 focus-visible:outline-2 focus-visible:outline-teal-700"
        >
          <div className="flex items-center justify-between gap-2 w-full">
            <p className="text-[11px] sm:text-xs font-medium text-slate-500">
              إجمالي المقاعد المتاحة
            </p>
            <ArrowUpLeft
              aria-hidden="true"
              className="h-3.5 w-3.5 shrink-0 text-slate-400 transition-transform duration-150 group-hover:-translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-teal-700"
            />
          </div>
          <div className="mt-1.5 flex flex-wrap items-baseline gap-1.5">
            <span className="font-mono-tabular text-xl sm:text-2xl font-bold text-slate-900">
              {allocation.totalSeats}
            </span>
            <span className="text-[11px] sm:text-xs font-medium text-slate-500">
              ({specialties.length} اختصاصاً)
            </span>
          </div>
          <p className="mt-1 text-[11px] text-slate-500 tabular-nums truncate w-full">
            مشغول: <span className="font-mono-tabular font-semibold text-teal-700">{allocation.filledSeats}</span>
            {' · '}شاغر: <span className="font-mono-tabular font-semibold text-slate-700">{totalRemaining}</span>
            {allocation.heldSeats > 0 && (
              <span className="text-amber-700"> (+{allocation.heldSeats} تعادل)</span>
            )}
          </p>
        </button>
      </div>

      {/* Filter & Search Toolbar */}
      <div
        ref={resultsTableRef}
        className="scroll-mt-20 flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4"
      >
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="relative flex-1 max-w-md">
            <Search className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <label htmlFor="public-search" className="sr-only">
              بحث في النتائج
            </label>
            <input
              id="public-search"
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="بحث باسم الطبيب، التسلسل، الاختصاص، أو محل الاشتغال..."
              className="w-full rounded-lg border border-slate-300 bg-slate-50 py-2 pr-9 pl-3 text-sm text-slate-900 focus:border-teal-700 focus:bg-white focus:outline-none"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex flex-wrap items-center gap-1 rounded-lg bg-slate-100 p-1">
              <button
                type="button"
                onClick={() => setViewMode('completed')}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  viewMode === 'completed'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                المكملون للترشيح (حسب المعدل)
              </button>
              <button
                type="button"
                onClick={() => setViewMode('pending')}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  viewMode === 'pending'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                غير المكملين للترشيح
              </button>
              <button
                type="button"
                onClick={() => setViewMode('specialties')}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  viewMode === 'specialties'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                عرض حسب الاختصاص
              </button>
              <button
                type="button"
                onClick={() => setViewMode('doctors')}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  viewMode === 'doctors'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                جدول الأطباء الشامل
              </button>
            </div>

            {viewMode === 'specialties' && (
              <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1 overflow-x-auto">
                {(
                  [
                    ['all', 'الكل'],
                    ['available', 'متاح مقاعد'],
                    ['full', 'مكتمل'],
                    ['zero', '0 مقعد'],
                  ] as const
                ).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setSeatFilter(key)}
                    className={`rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                      seatFilter === key
                        ? 'bg-white text-slate-900 shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        {viewMode === 'specialties' && settings.showTagsPublicly && (
          <div className="flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3">
            <span className="text-xs font-medium text-slate-500">تصفية بالوسوم:</span>
            <button
              type="button"
              onClick={() => setTagFilter('all')}
              className={`rounded-md border px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                tagFilter === 'all'
                  ? 'border-slate-900 bg-slate-900 text-white'
                  : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
              }`}
            >
              جميع الاختصاصات
            </button>
            {ALL_SPECIALTY_TAGS.map((tag) => (
              <button
                key={tag}
                type="button"
                onClick={() => setTagFilter(tag)}
                className={`rounded-md border px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  tagFilter === tag
                    ? 'border-teal-700 bg-teal-700 text-white'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                {tag}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Main Content */}
      {viewMode === 'specialties' ? (
        <div className="space-y-4">
          {filteredSpecialties.length === 0 ? (
            <div className="rounded-xl border border-slate-200 bg-white p-10 text-center">
              <p className="text-sm font-medium text-slate-700">
                لا توجد اختصاصات تطابق معايير البحث الحالية.
              </p>
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setSeatFilter('all');
                  setTagFilter('all');
                }}
                className="mt-3 rounded-lg border border-slate-300 px-3.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                إعادة ضبط التصفية
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              {filteredSpecialties.map((spec) => {
                const acceptedIds = allocation.bySpecialtyId[spec.id] || [];
                const remaining = allocation.remainingSeatsBySpecialty[spec.id] ?? 0;
                const held = allocation.heldSeatsBySpecialty[spec.id] ?? 0;
                const isCollapsed = Boolean(collapsedSpecIds[spec.id]);
                const fillPct =
                  spec.seats > 0
                    ? Math.min(100, Math.round((acceptedIds.length / spec.seats) * 100))
                    : 0;

                return (
                  <section
                    key={spec.id}
                    data-testid={`specialty-card-${spec.id}`}
                    className="flex flex-col rounded-xl border border-slate-200 bg-white overflow-hidden"
                  >
                    <div className="flex items-start justify-between gap-3 border-b border-slate-100 px-4 py-3.5">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono-tabular text-xs font-semibold text-slate-400">
                            {String(spec.order).padStart(2, '0')}
                          </span>
                          <h2 className="font-display text-base font-bold text-slate-900">
                            {spec.name}
                          </h2>
                        </div>
                        <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500">
                          <span className="tabular-nums">
                            المشغولة:{' '}
                            <span className="font-mono-tabular font-semibold text-slate-700">
                              {acceptedIds.length} / {spec.seats}
                            </span>
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="tabular-nums">
                            {spec.seats === 0
                              ? 'للعرض فقط (0 مقعد)'
                              : remaining > 0
                                ? `الشاغر: ${remaining}`
                                : held > 0
                                  ? `محتجز للتعادل: ${held}`
                                  : 'مكتمل'}
                          </span>
                          {settings.showTagsPublicly && spec.tags.length > 0 && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="inline-flex flex-wrap items-center gap-1">
                                {spec.tags.map((t) => {
                                  const st = getTagStyle(t);
                                  return (
                                    <span
                                      key={t}
                                      className={`rounded border px-1.5 py-0.5 text-[10px] font-semibold ${st.className}`}
                                    >
                                      {st.label}
                                    </span>
                                  );
                                })}
                              </span>
                            </>
                          )}
                        </div>
                      </div>

                      {acceptedIds.length > 0 && (
                        <button
                          type="button"
                          onClick={() => toggleCollapse(spec.id)}
                          aria-label={
                            isCollapsed ? `عرض مقبولي ${spec.name}` : `طي مقبولي ${spec.name}`
                          }
                          className="rounded-lg border border-slate-200 p-1.5 text-slate-500 hover:bg-slate-50 hover:text-slate-900 shrink-0"
                        >
                          {isCollapsed ? (
                            <ChevronDown className="h-4 w-4" />
                          ) : (
                            <ChevronUp className="h-4 w-4" />
                          )}
                        </button>
                      )}
                    </div>

                    {/* Slim capacity bar */}
                    <div className="h-1 w-full bg-slate-100">
                      <div
                        className={`h-full transition-all ${
                          spec.seats === 0
                            ? 'bg-slate-200'
                            : held > 0
                              ? 'bg-amber-500'
                              : remaining === 0
                                ? 'bg-teal-700'
                                : 'bg-teal-500'
                        }`}
                        style={{ width: `${fillPct}%` }}
                      />
                    </div>

                    {!isCollapsed && (
                      <div className="flex-1">
                        {spec.seats === 0 ? (
                          <div className="px-4 py-3 text-xs text-slate-500">
                            هذا الاختصاص ظاهر في القائمة للعرض دون مقاعد مخصصة حالياً.
                          </div>
                        ) : acceptedIds.length === 0 ? (
                          <div className="px-4 py-3 text-xs text-slate-500">
                            {held > 0
                              ? 'المقعد محتجز حالياً بانتظار حسم التعادل اليدوي من قبل الإدارة.'
                              : 'لم يقبل أي طبيب في هذا الاختصاص حتى الآن.'}
                          </div>
                        ) : (
                          <div className="overflow-x-auto">
                            <table className="w-full text-right text-xs">
                              <thead>
                                <tr className="border-b border-slate-100 bg-slate-50/70 text-slate-500">
                                  <th className="px-3 py-2 font-medium w-10">ت</th>
                                  <th className="px-3 py-2 font-medium">الطبيب</th>
                                  <th className="px-3 py-2 font-medium w-20">المعدل</th>
                                  <th className="px-3 py-2 font-medium">محل الاشتغال</th>
                                  <th className="px-3 py-2 font-medium w-14">الرغبة</th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-slate-100">
                                {acceptedIds.map((docId) => {
                                  const doc = doctorMap.get(docId);
                                  const alloc = allocation.byDoctorId[docId];
                                  if (!doc) return null;
                                  const dynRank = dynamicRankByDoctorId.get(doc.id) ?? doc.seq;
                                  const isMatch =
                                    query.length > 0 &&
                                    (doc.fullName.toLowerCase().includes(query) ||
                                      String(dynRank).includes(query));
                                  return (
                                    <tr
                                      key={docId}
                                      className={
                                        isMatch ? 'bg-teal-50/70' : 'hover:bg-slate-50/80'
                                      }
                                    >
                                      <td className="px-3 py-2 font-mono-tabular text-slate-500">
                                        {dynRank}
                                      </td>
                                      <td className="px-3 py-2 font-medium text-slate-900">
                                        {renderDoctorName(doc)}
                                      </td>
                                      <td className="px-3 py-2 font-mono-tabular font-semibold text-slate-900">
                                        {Number(doc.gpa.toFixed(5))}
                                      </td>
                                      <td className="px-3 py-2 text-slate-600 truncate max-w-[160px]">
                                        {doc.workplace}
                                      </td>
                                      <td className="px-3 py-2 font-mono-tabular text-slate-500">
                                        #{alloc?.matchedChoiceRank ?? '—'}
                                      </td>
                                    </tr>
                                  );
                                })}
                              </tbody>
                            </table>
                          </div>
                        )}
                      </div>
                    )}
                  </section>
                );
              })}
            </div>
          )}
        </div>
      ) : viewMode === 'doctors' ? (
        /* Unified Sorted Table of All Doctors */
        <section className="rounded-xl border border-slate-200 bg-white overflow-hidden">
          <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3">
            <h2 className="font-display text-sm font-bold text-slate-900">
              ترتيب جميع الأطباء حسب المعدل التراكمي ({sortedDoctorsForTable.length})
            </h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-right text-xs sm:text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                  <th className="px-3 py-2.5 font-semibold w-14">الترتيب</th>
                  <th className="px-3 py-2.5 font-semibold w-14">التسلسل</th>
                  <th className="px-3 py-2.5 font-semibold">الاسم الكامل</th>
                  <th className="px-3 py-2.5 font-semibold w-24">المعدل</th>
                  <th className="px-3 py-2.5 font-semibold">محل الاشتغال</th>
                  <th className="px-3 py-2.5 font-semibold">النتيجة الحالية</th>
                  <th className="px-3 py-2.5 font-semibold w-20">الرغبة</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {sortedDoctorsForTable.map((doc, idx) => {
                  const alloc = allocation.byDoctorId[doc.id];
                  const dynRank = dynamicRankByDoctorId.get(doc.id) ?? idx + 1;
                  return (
                    <tr key={doc.id} className="hover:bg-slate-50">
                      <td className="px-3 py-2.5 font-mono-tabular text-slate-500">{idx + 1}</td>
                      <td className="px-3 py-2.5 font-mono-tabular text-slate-500">{dynRank}</td>
                      <td className="px-3 py-2.5 font-medium text-slate-900">
                        {renderDoctorName(doc)}
                      </td>
                      <td className="px-3 py-2.5 font-mono-tabular font-semibold text-slate-900">
                        {Number(doc.gpa.toFixed(5))}
                      </td>
                      <td className="px-3 py-2.5 text-slate-600">{doc.workplace}</td>
                      <td className="px-3 py-2.5">
                        {alloc?.status === 'accepted' ? (
                          <span className="font-semibold text-teal-800">{alloc.specialtyName}</span>
                        ) : alloc?.status === 'tie_pending' ? (
                          <span className="font-semibold text-amber-700">
                            معلق لكسر التعادل اليدوي
                          </span>
                        ) : (
                          <span className="text-slate-500">احتياط / غير مقبول</span>
                        )}
                      </td>
                      <td className="px-3 py-2.5 font-mono-tabular text-slate-600">
                        {alloc?.matchedChoiceRank ? `#${alloc.matchedChoiceRank}` : '—'}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      ) : viewMode === 'pending' ? (
        /* Pending / Uncompleted Applicants Sorted by GPA */
        <section className="rounded-xl border border-slate-200 bg-white overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-4 py-3.5">
            <div>
              <h2 className="font-display text-sm sm:text-base font-bold text-slate-900">
                غير المكملين للترشيح
              </h2>
              <p className="text-xs text-slate-500">
                يعرض هذا الجدول الأطباء الذين لم يكملوا اختيار رغباتهم بعد، مرتبين تنازلياً حسب المعدل التراكمي.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <span
                data-testid="pending-doctors-counter"
                className="font-mono-tabular rounded-lg border border-amber-200 bg-amber-50 px-3 py-1.5 text-xs font-bold text-amber-900"
              >
                غير المكملين للترشيح: {totalPendingCount} / {activeDoctors.length}
              </span>
              {query && (
                <span className="font-mono-tabular text-xs font-medium text-slate-500">
                  المطابقون للبحث: {pendingDoctorsForTable.length}
                </span>
              )}
            </div>
          </div>

          {pendingDoctorsForTable.length === 0 ? (
            <div className="p-8 text-center text-xs sm:text-sm text-slate-500">
              {totalPendingCount === 0
                ? `جميع الأطباء النشطين (${activeDoctors.length}) أكملوا تقديم رغباتهم بنجاح.`
                : 'لا يوجد طبيب غير مكمل يطابق معايير البحث الحالية.'}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-right text-xs sm:text-sm">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                    <th className="px-3 py-2.5 font-semibold w-16">الترتيب</th>
                    <th className="px-3 py-2.5 font-semibold w-16">التسلسل</th>
                    <th className="px-3 py-2.5 font-semibold">اسم الطبيب الكامل</th>
                    <th className="px-3 py-2.5 font-semibold w-28">المعدل التراكمي</th>
                    <th className="px-3 py-2.5 font-semibold">محل الاشتغال</th>
                    <th className="px-3 py-2.5 font-semibold w-32">الحالة</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {pendingDoctorsForTable.map((doc, idx) => {
                    const dynRank = dynamicRankByDoctorId.get(doc.id) ?? doc.seq;
                    return (
                      <tr key={doc.id} className="hover:bg-slate-50">
                        <td className="px-3 py-2.5 font-mono-tabular font-semibold text-slate-600">
                          {idx + 1}
                        </td>
                        <td className="px-3 py-2.5 font-mono-tabular text-slate-500">
                          {dynRank}
                        </td>
                        <td className="px-3 py-2.5 font-medium text-slate-900">
                          {renderDoctorName(doc)}
                        </td>
                        <td className="px-3 py-2.5 font-mono-tabular font-semibold text-slate-900">
                          {Number(doc.gpa.toFixed(5))}
                        </td>
                        <td className="px-3 py-2.5 text-slate-600">
                          {doc.workplace}
                        </td>
                        <td className="px-3 py-2.5">
                          <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-800">
                            <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />
                            لم يقدّم بعد
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      ) : (
        /* Completed Applicants Sorted by GPA */
        <section className="rounded-xl border border-slate-200 bg-white overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-4 py-3.5">
            <div>
              <h2 className="font-display text-sm sm:text-base font-bold text-slate-900">
                المكملون للترشيح (حسب المعدل)
              </h2>
              <p className="text-xs text-slate-500">
                يعرض هذا الجدول الأطباء الذين أكملوا اختيار رغباتهم مرتبين تنازلياً حسب المعدل التراكمي.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <span
                data-testid="completed-doctors-counter"
                className="font-mono-tabular rounded-lg border border-teal-200 bg-teal-50 px-3 py-1.5 text-xs font-bold text-teal-900"
              >
                أكمل الترشيح: {totalCompletedCount} / {activeDoctors.length}
              </span>
              {query && (
                <span className="font-mono-tabular text-xs font-medium text-slate-500">
                  المطابقون للبحث: {completedDoctorsForTable.length}
                </span>
              )}
            </div>
          </div>

          {completedDoctorsForTable.length === 0 ? (
            <div className="p-8 text-center text-xs sm:text-sm text-slate-500">
              {totalCompletedCount === 0
                ? 'لم يكمل أي طبيب تسجيل رغباته حتى الآن.'
                : 'لا يوجد طبيب مكمل للترشيح يطابق معايير البحث الحالية.'}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-right text-xs sm:text-sm">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                    <th className="px-3 py-2.5 font-semibold w-16">الترتيب</th>
                    <th className="px-3 py-2.5 font-semibold w-16">التسلسل</th>
                    <th className="px-3 py-2.5 font-semibold">اسم الطبيب</th>
                    <th className="px-3 py-2.5 font-semibold w-28">المعدل التراكمي</th>
                    <th className="px-3 py-2.5 font-semibold">الاختصاص / النتيجة</th>
                    <th className="px-3 py-2.5 font-semibold w-24">رقم الرغبة</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {completedDoctorsForTable.map((doc, idx) => {
                    const alloc = allocation.byDoctorId[doc.id];
                    const dynRank = dynamicRankByDoctorId.get(doc.id) ?? doc.seq;
                    return (
                      <tr key={doc.id} className="hover:bg-slate-50">
                        <td className="px-3 py-2.5 font-mono-tabular font-semibold text-slate-600">
                          {idx + 1}
                        </td>
                        <td className="px-3 py-2.5 font-mono-tabular text-slate-500">
                          {dynRank}
                        </td>
                        <td className="px-3 py-2.5 font-medium text-slate-900">
                          {renderDoctorName(doc)}
                        </td>
                        <td className="px-3 py-2.5 font-mono-tabular font-semibold text-slate-900">
                          {Number(doc.gpa.toFixed(5))}
                        </td>
                        <td className="px-3 py-2.5">
                          {alloc?.status === 'accepted' ? (
                            <span className="font-semibold text-teal-800">
                              {alloc.specialtyName}
                            </span>
                          ) : alloc?.status === 'tie_pending' ? (
                            <span className="font-semibold text-amber-700">
                              معلق لكسر التعادل اليدوي
                            </span>
                          ) : (
                            <span className="text-slate-600">قائمة انتظار / لم يُرشّح</span>
                          )}
                        </td>
                        <td className="px-3 py-2.5 font-mono-tabular text-slate-600">
                          {alloc?.matchedChoiceRank ? `#${alloc.matchedChoiceRank}` : '—'}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {/* Waitlist & Tie-Pending Section */}
      {viewMode === 'specialties' && (
        <section className="rounded-xl border border-slate-200 bg-white overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-4 py-3.5">
            <div>
              <h2 className="font-display text-base font-bold text-slate-900">
                قائمة الأطباء الاحتياط / غير المقبولين
              </h2>
              <p className="text-xs text-slate-500">
                الأطباء الذين لم تتوفر مقاعد شاغرة في رغباتهم المسجلة أو بانتظار حسم التعادل.
              </p>
            </div>
            <span className="font-mono-tabular text-xs font-semibold text-slate-700">
              الإجمالي: {filteredWaitlist.length} طبيباً
            </span>
          </div>

          {filteredWaitlist.length === 0 ? (
            <div className="p-6 text-center text-xs text-slate-500">
              لا يوجد أطباء في قائمة الاحتياط ضمن نتائج التصفية الحالية.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-right text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                    <th className="px-3 py-2.5 font-semibold w-16">التسلسل</th>
                    <th className="px-3 py-2.5 font-semibold">الاسم الكامل</th>
                    <th className="px-3 py-2.5 font-semibold w-24">المعدل</th>
                    <th className="px-3 py-2.5 font-semibold w-16">الجنس</th>
                    <th className="px-3 py-2.5 font-semibold">محل الاشتغال</th>
                    <th className="px-3 py-2.5 font-semibold">السكن</th>
                    <th className="px-3 py-2.5 font-semibold">الحالة</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredWaitlist.map((doc) => {
                    const alloc = allocation.byDoctorId[doc.id];
                    const isTie = alloc?.status === 'tie_pending';
                    const dynRank = dynamicRankByDoctorId.get(doc.id) ?? doc.seq;
                    return (
                      <tr key={doc.id} className={isTie ? 'bg-amber-50/60' : 'hover:bg-slate-50'}>
                        <td className="px-3 py-2 font-mono-tabular text-slate-500">{dynRank}</td>
                        <td className="px-3 py-2 font-medium text-slate-900">
                          {renderDoctorName(doc)}
                        </td>
                        <td className="px-3 py-2 font-mono-tabular font-semibold text-slate-900">
                          {Number(doc.gpa.toFixed(5))}
                        </td>
                        <td className="px-3 py-2 text-slate-600">{doc.gender}</td>
                        <td className="px-3 py-2 text-slate-600">{doc.workplace}</td>
                        <td className="px-3 py-2 text-slate-600">{doc.residence}</td>
                        <td className="px-3 py-2">
                          {isTie ? (
                            <span className="font-semibold text-amber-800">
                              معلق لكسر التعادل
                            </span>
                          ) : doc.preferences.length === 0 ? (
                            <span className="text-slate-500">لم تُسجّل الرغبات بعد</span>
                          ) : (
                            <span className="text-slate-600">احتياط / غير مقبول</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {/* Interactive Quick Stat Modals */}
      <SeatsSummaryModal
        isOpen={isSeatsModalOpen}
        specialties={specialties}
        allocation={allocation}
        onClose={() => setIsSeatsModalOpen(false)}
        onViewBySpecialty={() => {
          setIsSeatsModalOpen(false);
          setViewMode('specialties');
          scrollToResultsTable();
        }}
      />

      <SubmissionStatusModal
        isOpen={isStatusModalOpen}
        settings={settings}
        maxPreferences={specialties.length}
        onClose={() => setIsStatusModalOpen(false)}
        onGoToDoctorPortal={() => {
          setIsStatusModalOpen(false);
          onGoToDoctorPortal?.();
        }}
      />
    </div>
  );
};
