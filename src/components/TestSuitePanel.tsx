import React, { useState } from 'react';
import { Play, ShieldCheck } from 'lucide-react';
import { SystemState } from '../types/allocation';
import { runSystemTestSuite, TestSuiteReport } from '../engine/testSuite';

interface TestSuitePanelProps {
  state: SystemState;
  hasTieHandler: boolean;
  hasSubmissionHandler: boolean;
  hasFinalizeHandler: boolean;
  hasPrintHandler: boolean;
}

export const TestSuitePanel: React.FC<TestSuitePanelProps> = ({
  state,
  hasTieHandler,
  hasSubmissionHandler,
  hasFinalizeHandler,
  hasPrintHandler,
}) => {
  const [report, setReport] = useState<TestSuiteReport | null>(null);

  const handleRunTests = () => {
    const result = runSystemTestSuite(state, {
      onResolveTieExists: hasTieHandler,
      onToggleSubmissionExists: hasSubmissionHandler,
      onToggleFinalizedExists: hasFinalizeHandler,
      onExportExcelExists: true,
      onOpenPrintExists: hasPrintHandler,
    });
    setReport(result);
  };

  return (
    <div className="space-y-6">
      {/* Header & Single Primary Run Button */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="font-display text-lg font-bold text-slate-900">
              فحص النظام الآلي (Test Suite)
            </h2>
            <p className="mt-1 text-xs text-slate-600 leading-relaxed">
              تشغيل اختبارات محاكاة معزولة في الذاكرة للتحقق من سلامة البيانات الـ 143 والـ 32
              اختصاصاً وخوارزمية التوزيع دون تعديل أو تخريب بيانات الأطباء الأصلية.
            </p>
          </div>

          <button
            type="button"
            onClick={handleRunTests}
            className="inline-flex items-center justify-center gap-2 rounded-lg bg-teal-700 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-teal-800 whitespace-nowrap shrink-0"
          >
            <Play className="h-4 w-4" />
            <span>تشغيل الفحوصات الـ 5 تلقائياً</span>
          </button>
        </div>
      </section>

      {/* Report Summary Banner */}
      {report ? (
        <div className="space-y-4">
          <div
            role="status"
            data-testid="test-suite-summary"
            className={`flex flex-col gap-2 rounded-xl border p-5 sm:flex-row sm:items-center sm:justify-between ${
              report.passedCount === report.totalCount
                ? 'border-emerald-300 bg-emerald-50 text-emerald-950'
                : 'border-amber-300 bg-amber-50 text-amber-950'
            }`}
          >
            <div className="flex items-center gap-3">
              <ShieldCheck
                className={`h-6 w-6 shrink-0 ${
                  report.passedCount === report.totalCount
                    ? 'text-emerald-700'
                    : 'text-amber-700'
                }`}
              />
              <div>
                <p className="font-display text-base font-bold">
                  الملخص النهائي:{' '}
                  <span className="font-mono-tabular">
                    {report.passedCount}/{report.totalCount}
                  </span>{' '}
                  اختبارات ناجحة
                </p>
                <p className="text-xs opacity-85">
                  تم التنفيذ في الذاكرة المعزولة بتاريخ{' '}
                  <span className="font-mono-tabular">
                    {new Date(report.ranAt).toLocaleTimeString('ar-IQ')}
                  </span>{' '}
                  دون أي تعديل على البيانات الحقيقية.
                </p>
              </div>
            </div>
            <span className="tabular-nums text-sm font-bold">
              {report.passedCount === report.totalCount ? 'ناجح بالكامل ✅' : 'يتطلب مراجعة ⚠️'}
            </span>
          </div>

          {/* 5 Test Cards */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            {report.results.map((item) => (
              <article
                key={item.id}
                data-testid={`test-card-${item.number}`}
                className={`rounded-xl border bg-white p-5 flex flex-col justify-between ${
                  item.passed ? 'border-slate-200' : 'border-red-300'
                }`}
              >
                <div>
                  <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-3">
                    <div className="flex items-center gap-2">
                      <span className="font-mono-tabular flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-slate-900 text-xs font-bold text-white">
                        {item.number}
                      </span>
                      <h3 className="font-display text-sm sm:text-base font-bold text-slate-900">
                        {item.title}
                      </h3>
                    </div>

                    <span
                      className={`inline-flex items-center text-xs font-bold whitespace-nowrap shrink-0 ${
                        item.passed ? 'text-emerald-700' : 'text-red-700'
                      }`}
                    >
                      {item.passed ? 'ناجح ✅' : 'فاشل ❌'}
                    </span>
                  </div>

                  <p className="mt-3 text-xs text-slate-700 leading-relaxed">{item.summary}</p>
                </div>

                <dl className="mt-4 divide-y divide-slate-100 rounded-lg border border-slate-200 bg-slate-50/70">
                  {item.metrics.map((m, idx) => (
                    <div
                      key={idx}
                      className="flex items-center justify-between gap-3 px-3 py-2 text-xs"
                    >
                      <dt className="text-slate-600">{m.label}</dt>
                      <dd
                        className={`tabular-nums text-end font-semibold ${
                          m.ok ? 'text-slate-900' : 'text-red-700'
                        }`}
                      >
                        {m.value}
                      </dd>
                    </div>
                  ))}
                </dl>
              </article>
            ))}
          </div>
        </div>
      ) : (
        <div className="rounded-xl border border-dashed border-slate-300 bg-white p-10 text-center">
          <p className="text-sm font-semibold text-slate-700">
            لم يتم تشغيل الفحوصات بعد
          </p>
          <p className="mt-1 text-xs text-slate-500">
            اضغط على زر &quot;تشغيل الفحوصات الـ 5 تلقائياً&quot; لبدء فحص المحاكاة المعزول.
          </p>
        </div>
      )}
    </div>
  );
};
