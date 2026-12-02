"use client";

import React, { useState, useEffect, useCallback } from "react";
import { Printer, X, Layout, Users, User, Loader2 } from "lucide-react";
import { formatTime12Hour, formatMinutes } from "@/lib/attendance";

export interface AttendanceReportData {
  employee: any;
  year: number;
  month: number;
  enableLatePenalty?: boolean;
  summary: {
    totalDays: number;
    presentCount: number;
    lateCount: number;
    absentCount: number;
    holidayCount: number;
    leaveCount?: number;
    weekendCount: number;
    totalLateMinutes: number;
    totalLatePenalty: number;
    totalOvertimeMinutes: number;
    totalWorkingMinutes: number;
  };
  records: Array<{
    date: string;
    day: number;
    dayOfWeek: number;
    isWeekend: boolean;
    isHoliday: boolean;
    isCompanyHoliday?: boolean;
    isHolidayOverridden?: boolean;
    isLeave?: boolean;
    holidayName: string | null;
    status: string;
    inTime: string | null;
    outTime: string | null;
    lateMinutes: number;
    latePenalty: number;
    lateReason?: string | null;
    lateInformed?: boolean;
    overtimeMinutes: number;
    workingMinutes: number;
    notes: string | null;
  }>;
}

interface AttendancePrintModalProps {
  isOpen: boolean;
  onClose: () => void;
  enableLatePenalty?: boolean;
  isManagerOrAdmin?: boolean;
  data: AttendanceReportData | null;
  allEmployees?: Array<{ id: string; name: string }>;
  year?: number;
  month?: number;
  initialPrintAll?: boolean;
}

const MONTH_NAMES = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

const DAY_NAMES = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export function AttendancePrintModal({
  isOpen,
  onClose,
  data,
  enableLatePenalty,
  isManagerOrAdmin = true,
  allEmployees = [],
  year: propYear,
  month: propMonth,
  initialPrintAll = false,
}: AttendancePrintModalProps) {
  const [orientation, setOrientation] = useState<"portrait" | "landscape">("portrait");
  const [printMode, setPrintMode] = useState<"single" | "all">(initialPrintAll ? "all" : "single");
  const [allReports, setAllReports] = useState<AttendanceReportData[]>([]);
  const [loadingAll, setLoadingAll] = useState(false);
  const [loadProgress, setLoadProgress] = useState<{ done: number; total: number }>({ done: 0, total: 0 });
  const [loadError, setLoadError] = useState<string | null>(null);

  const activeYear = propYear ?? data?.year ?? new Date().getFullYear();
  const activeMonth = propMonth ?? data?.month ?? new Date().getMonth() + 1;
  const canPrintAll = isManagerOrAdmin && allEmployees.length > 0;

  const fetchAllEmployeeReports = useCallback(async () => {
    if (!canPrintAll) return;
    setLoadingAll(true);
    setLoadError(null);
    setLoadProgress({ done: 0, total: allEmployees.length });

    try {
      const results: AttendanceReportData[] = [];
      const batchSize = 5;

      for (let i = 0; i < allEmployees.length; i += batchSize) {
        const batch = allEmployees.slice(i, i + batchSize);
        const batchResults = await Promise.all(
          batch.map(async (emp) => {
            if (data && data.employee?.id === emp.id && data.year === activeYear && data.month === activeMonth) {
              return data;
            }
            const res = await fetch(
              `/api/attendance?userId=${encodeURIComponent(emp.id)}&year=${activeYear}&month=${activeMonth}`
            );
            if (!res.ok) {
              throw new Error(`Failed to fetch attendance for ${emp.name}`);
            }
            return (await res.json()) as AttendanceReportData;
          })
        );
        results.push(...batchResults);
        setLoadProgress({ done: Math.min(i + batch.length, allEmployees.length), total: allEmployees.length });
      }

      setAllReports(results);
    } catch (err: any) {
      setLoadError(err?.message || "Failed to load all employee attendance reports.");
    } finally {
      setLoadingAll(false);
    }
  }, [canPrintAll, allEmployees, data, activeYear, activeMonth]);

  useEffect(() => {
    if (!isOpen) {
      setAllReports([]);
      setLoadError(null);
      return;
    }
    const mode = initialPrintAll && canPrintAll ? "all" : "single";
    setPrintMode(mode);
    if (mode === "all") {
      fetchAllEmployeeReports();
    }
  }, [isOpen, initialPrintAll, canPrintAll, fetchAllEmployeeReports]);

  if (!isOpen) return null;

  const reportsToRender: AttendanceReportData[] =
    printMode === "all" ? allReports : data ? [data] : [];

  if (printMode === "single" && !data && !loadingAll) return null;

  const monthName = MONTH_NAMES[activeMonth - 1] || `Month ${activeMonth}`;
  const generatedDate = new Date().toLocaleDateString("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
  });

  const handleModeSwitch = (mode: "single" | "all") => {
    setPrintMode(mode);
    if (mode === "all" && allReports.length === 0 && !loadingAll) {
      fetchAllEmployeeReports();
    }
  };

  const handlePrint = () => {
    const printContent = document.getElementById("attendance-printable-area");
    if (!printContent) {
      window.print();
      return;
    }

    const existing = document.getElementById("attendance-print-iframe");
    if (existing) existing.remove();

    const iframe = document.createElement("iframe");
    iframe.id = "attendance-print-iframe";
    iframe.style.position = "fixed";
    iframe.style.right = "0";
    iframe.style.bottom = "0";
    iframe.style.width = "0";
    iframe.style.height = "0";
    iframe.style.border = "none";
    iframe.style.zIndex = "-9999";
    document.body.appendChild(iframe);

    const pri = iframe.contentWindow;
    if (!pri) {
      window.print();
      return;
    }

    const reportTitle =
      printMode === "all"
        ? `All Employees Attendance Report (${monthName} ${activeYear})`
        : `${data?.employee?.name || "Employee"} - Attendance Report (${monthName} ${activeYear})`;

    pri.document.open();
    pri.document.write(`
      <!DOCTYPE html>
      <html>
        <head>
          <meta charset="utf-8">
          <title>${reportTitle}</title>
          <style>
            @page {
              size: A4 ${orientation};
              margin: ${orientation === "portrait" ? "4mm 6mm" : "4mm 8mm"};
            }
            * {
              box-sizing: border-box;
              -webkit-print-color-adjust: exact !important;
              print-color-adjust: exact !important;
            }
            html, body {
              background: #ffffff;
              color: #000000;
              margin: 0;
              padding: 0;
              font-family: Arial, Helvetica, sans-serif;
              font-size: 14px;
              line-height: 1.2;
            }
            .report-page {
              width: 100%;
              page-break-after: always;
              break-after: page;
              page-break-inside: avoid;
              break-inside: avoid;
            }
            .report-page:last-child {
              page-break-after: auto;
              break-after: auto;
            }
            .doc-header {
              display: flex;
              justify-content: space-between;
              align-items: flex-end;
              border-bottom: 1.5px solid #000000;
              padding-bottom: 3px;
              margin-bottom: 4px;
            }
            .doc-company {
              font-size: 18px;
              font-weight: 700;
              margin: 0;
            }
            .doc-title {
              font-size: 14px;
              font-weight: 700;
              margin: 1px 0 0 0;
              text-transform: uppercase;
            }
            .doc-period {
              font-size: 14px;
              margin: 1px 0 0 0;
            }
            .doc-meta {
              text-align: right;
              font-size: 12px;
              line-height: 1.25;
            }
            .doc-meta p {
              margin: 0;
            }
            table {
              width: 100%;
              border-collapse: collapse;
              margin-bottom: 4px;
              font-size: 14px;
            }
            th, td {
              border: 1px solid #000000;
              padding: 1.5px 4px;
              text-align: left;
              vertical-align: middle;
              color: #000000;
              background: #ffffff;
              font-size: 14px;
              line-height: 1.2;
            }
            th {
              font-weight: 700;
            }
            .text-center {
              text-align: center;
            }
            .text-right {
              text-align: right;
            }
            .font-bold {
              font-weight: 700;
            }
            .whitespace-nowrap {
              white-space: nowrap;
            }
            .info-label {
              font-size: 11px;
              text-transform: uppercase;
              display: block;
            }
            .info-value {
              font-size: 14px;
              font-weight: 700;
              display: block;
            }
            .policy-note {
              font-size: 12px;
              margin: 2px 0 6px 0;
            }
            .signatures {
              display: table;
              width: 100%;
              table-layout: fixed;
              margin-top: 10px;
            }
            .sig-col {
              display: table-cell;
              text-align: center;
              vertical-align: bottom;
              padding: 0 12px;
              font-size: 13px;
            }
            .sig-line {
              border-bottom: 1px solid #000000;
              height: 20px;
              margin: 0 auto 3px auto;
              width: 140px;
            }
            .sig-title {
              font-weight: 700;
              display: block;
            }
            .sig-date {
              font-size: 11px;
            }
          </style>
        </head>
        <body>
          ${printContent.innerHTML}
        </body>
      </html>
    `);
    pri.document.close();

    setTimeout(() => {
      try {
        pri.focus();
        pri.print();
      } catch (err) {
        console.error("Print error:", err);
        window.print();
      } finally {
        setTimeout(() => {
          iframe.remove();
        }, 2000);
      }
    }, 250);
  };

  return (
    <>
      <style
        dangerouslySetInnerHTML={{
          __html: `
            @page {
              size: A4 ${orientation};
              margin: ${orientation === "portrait" ? "4mm 6mm" : "4mm 8mm"};
            }
            @media print {
              html, body {
                background: #ffffff !important;
                color: #000000 !important;
                margin: 0 !important;
                padding: 0 !important;
                font-family: Arial, Helvetica, sans-serif !important;
                font-size: 14px !important;
                line-height: 1.2 !important;
              }
              header, aside, nav, .print-hidden {
                display: none !important;
              }
              .fixed.inset-0 {
                position: static !important;
                background: transparent !important;
                padding: 0 !important;
                overflow: visible !important;
                height: auto !important;
                max-height: none !important;
              }
              #attendance-printable-area {
                display: block !important;
                position: static !important;
                width: 100% !important;
                max-width: 100% !important;
                margin: 0 !important;
                padding: 0 !important;
                background: #ffffff !important;
                color: #000000 !important;
              }
              .report-page {
                page-break-after: always !important;
                break-after: page !important;
                page-break-inside: avoid !important;
                break-inside: avoid !important;
                border: none !important;
                margin: 0 !important;
                padding: 0 !important;
              }
              .report-page:last-child {
                page-break-after: auto !important;
                break-after: auto !important;
              }
            }
          `,
        }}
      />

      <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-slate-950/70 backdrop-blur-sm overflow-y-auto print:p-0 print:bg-white print:static">
        <div className="relative w-full max-w-4xl lg:max-w-5xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-2xl overflow-hidden print:border-none print:shadow-none print:bg-white print:text-black">
          {/* Modal Toolbar - Hidden during print */}
          <div className="flex flex-wrap items-center justify-between gap-3 px-4 sm:px-6 py-2.5 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 print:hidden">
            <div className="flex items-center gap-2.5">
              <Printer className="w-4 h-4 text-slate-700 dark:text-slate-300" />
              <span className="font-bold text-sm text-slate-900 dark:text-white">
                {printMode === "all"
                  ? `All Employees Attendance Report (${allEmployees.length})`
                  : "Attendance Report"}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {/* Single vs All Employees Switcher */}
              {canPrintAll && (
                <div className="inline-flex items-center bg-slate-200/70 dark:bg-slate-800 p-0.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold">
                  {data && (
                    <button
                      type="button"
                      onClick={() => handleModeSwitch("single")}
                      className={`px-2.5 py-1 rounded-md transition-all cursor-pointer flex items-center gap-1.5 ${
                        printMode === "single"
                          ? "bg-white dark:bg-slate-900 text-indigo-600 dark:text-indigo-400 shadow-xs font-bold"
                          : "text-slate-600 dark:text-slate-400 hover:text-slate-900"
                      }`}
                    >
                      <User className="w-3.5 h-3.5" />
                      Single
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => handleModeSwitch("all")}
                    className={`px-2.5 py-1 rounded-md transition-all cursor-pointer flex items-center gap-1.5 ${
                      printMode === "all"
                        ? "bg-white dark:bg-slate-900 text-indigo-600 dark:text-indigo-400 shadow-xs font-bold"
                        : "text-slate-600 dark:text-slate-400 hover:text-slate-900"
                    }`}
                  >
                    <Users className="w-3.5 h-3.5" />
                    All Employees ({allEmployees.length})
                  </button>
                </div>
              )}

              {/* Orientation Switcher */}
              <div className="inline-flex items-center bg-slate-200/70 dark:bg-slate-800 p-0.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold">
                <button
                  type="button"
                  onClick={() => setOrientation("portrait")}
                  className={`px-2.5 py-1 rounded-md transition-all cursor-pointer flex items-center gap-1.5 ${
                    orientation === "portrait"
                      ? "bg-white dark:bg-slate-900 text-indigo-600 dark:text-indigo-400 shadow-xs font-bold"
                      : "text-slate-600 dark:text-slate-400 hover:text-slate-900"
                  }`}
                >
                  <Layout className="w-3.5 h-3.5" />
                  Portrait
                </button>
                <button
                  type="button"
                  onClick={() => setOrientation("landscape")}
                  className={`px-2.5 py-1 rounded-md transition-all cursor-pointer flex items-center gap-1.5 ${
                    orientation === "landscape"
                      ? "bg-white dark:bg-slate-900 text-indigo-600 dark:text-indigo-400 shadow-xs font-bold"
                      : "text-slate-600 dark:text-slate-400 hover:text-slate-900"
                  }`}
                >
                  <Layout className="w-3.5 h-3.5 rotate-90" />
                  Landscape
                </button>
              </div>

              <button
                type="button"
                onClick={handlePrint}
                disabled={loadingAll || reportsToRender.length === 0}
                className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-500 transition-all cursor-pointer disabled:opacity-50"
              >
                <Printer className="w-4 h-4" />
                {printMode === "all"
                  ? `Print All (${reportsToRender.length} Pages)`
                  : "Print / Save PDF"}
              </button>
              <button
                type="button"
                onClick={onClose}
                className="min-h-8 min-w-8 inline-flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-200/70 dark:hover:bg-slate-800 transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Preview Body */}
          <div className="p-4 sm:p-6 max-h-[85vh] overflow-y-auto print:max-h-none print:overflow-visible print:p-0 bg-white text-black">
            {loadingAll ? (
              <div className="flex flex-col items-center justify-center py-16 text-slate-700 gap-3">
                <Loader2 className="w-7 h-7 animate-spin text-indigo-600" />
                <p className="text-sm font-semibold">
                  Loading attendance reports ({loadProgress.done} / {loadProgress.total})...
                </p>
              </div>
            ) : loadError ? (
              <div className="py-12 text-center text-sm text-red-600 font-medium">
                {loadError}
              </div>
            ) : (
              <div id="attendance-printable-area">
                {reportsToRender.map((report, index) => {
                  const { employee, year, month, summary, records } = report;
                  const reportMonthName = MONTH_NAMES[month - 1] || `Month ${month}`;
                  const showPenalty =
                    isManagerOrAdmin && (enableLatePenalty ?? report.enableLatePenalty ?? false);
                  const showOvertime = isManagerOrAdmin;
                  const companyName = employee?.company?.name || "Company Workplace";
                  const shiftName = employee?.shift?.name || "Standard Shift";
                  const shiftTimes = `${employee?.shift?.startTime || "09:00"} - ${employee?.shift?.endTime || "18:00"}`;

                  return (
                    <div
                      key={employee?.id || index}
                      className={`report-page text-black bg-white ${
                        index < reportsToRender.length - 1
                          ? "pb-8 mb-8 border-b-2 border-dashed border-slate-300 print:pb-0 print:mb-0 print:border-b-0"
                          : ""
                      }`}
                      style={{ fontFamily: "Arial, Helvetica, sans-serif", fontSize: "14px", lineHeight: 1.2 }}
                    >
                      {/* Plain Document Header */}
                      <div className="doc-header flex justify-between items-end border-b-[1.5px] border-black pb-1 mb-1">
                        <div>
                          <h1 className="doc-company text-[18px] font-bold text-black m-0 leading-tight">
                            {companyName}
                          </h1>
                          <h2 className="doc-title text-[14px] font-bold text-black uppercase m-0 mt-0.5">
                            {showPenalty ? "EMPLOYEE ATTENDANCE & LATE PENALTY REPORT" : "EMPLOYEE ATTENDANCE REPORT"}
                          </h2>
                          <p className="doc-period text-[14px] text-black m-0 mt-0.5">
                            Report Period: <strong>{reportMonthName} {year}</strong>
                          </p>
                        </div>
                        <div className="doc-meta text-right text-[12px] text-black leading-tight">
                          <p className="m-0">Generated: {generatedDate}</p>
                          <p className="m-0">
                            Ref: ATT-{year}{String(month).padStart(2, "0")}-{employee?.id?.slice(-5) || "0000"}
                          </p>
                        </div>
                      </div>

                      {/* Employee Information Table */}
                      <table className="w-full border-collapse mb-1 text-[14px] text-black">
                        <tbody>
                          <tr>
                            <td className="border border-black py-0.5 px-1.5">
                              <span className="info-label text-[11px] uppercase block">Employee Name</span>
                              <span className="info-value text-[14px] font-bold block">{employee?.name}</span>
                            </td>
                            <td className="border border-black py-0.5 px-1.5">
                              <span className="info-label text-[11px] uppercase block">Designation</span>
                              <span className="info-value text-[14px] font-bold block">
                                {employee?.designation || "Team Member"}
                              </span>
                            </td>
                            <td className="border border-black py-0.5 px-1.5">
                              <span className="info-label text-[11px] uppercase block">Department</span>
                              <span className="info-value text-[14px] font-bold block">
                                {employee?.departmentRel?.name || employee?.department || "General"}
                              </span>
                            </td>
                            <td className="border border-black py-0.5 px-1.5">
                              <span className="info-label text-[11px] uppercase block">Assigned Shift</span>
                              <span className="info-value text-[14px] font-bold block">
                                {shiftName} ({shiftTimes})
                              </span>
                            </td>
                          </tr>
                        </tbody>
                      </table>

                      {/* Monthly Summary Table */}
                      <table className="w-full border-collapse mb-1 text-[14px] text-black">
                        <thead>
                          <tr>
                            <th className="border border-black py-0.5 px-1.5 text-center font-bold">Total Days</th>
                            <th className="border border-black py-0.5 px-1.5 text-center font-bold">Working Days</th>
                            <th className="border border-black py-0.5 px-1.5 text-center font-bold">Present</th>
                            <th className="border border-black py-0.5 px-1.5 text-center font-bold" style={{ color: "#2563eb" }}>Leave</th>
                            <th className="border border-black py-0.5 px-1.5 text-center font-bold" style={{ color: "#0d9488" }}>Holiday</th>
                            <th className="border border-black py-0.5 px-1.5 text-center font-bold" style={{ color: "#dc2626" }}>Absent</th>
                            <th className="border border-black py-0.5 px-1.5 text-center font-bold" style={{ color: "#d97706" }}>Late Present</th>
                            <th className="border border-black py-0.5 px-1.5 text-center font-bold">Total Late Time</th>
                            {showOvertime && (
                              <th className="border border-black py-0.5 px-1.5 text-center font-bold">Overtime</th>
                            )}
                            {showPenalty && (
                              <th className="border border-black py-0.5 px-1.5 text-center font-bold">Penalty Amount</th>
                            )}
                          </tr>
                        </thead>
                        <tbody>
                          <tr>
                            <td className="border border-black py-0.5 px-1.5 text-center font-bold">{summary.totalDays}</td>
                            <td className="border border-black py-0.5 px-1.5 text-center font-bold">
                              {Math.max(0, summary.totalDays - (summary.holidayCount || 0) - (summary.weekendCount || 0))}
                            </td>
                            <td className="border border-black py-0.5 px-1.5 text-center font-bold">{summary.presentCount}</td>
                            <td className="border border-black py-0.5 px-1.5 text-center font-bold" style={{ color: "#2563eb" }}>
                              {summary.leaveCount || 0}
                            </td>
                            <td className="border border-black py-0.5 px-1.5 text-center font-bold" style={{ color: "#0d9488" }}>
                              {(summary.holidayCount || 0) + (summary.weekendCount || 0)}
                            </td>
                            <td className="border border-black py-0.5 px-1.5 text-center font-bold" style={{ color: "#dc2626" }}>
                              {summary.absentCount || 0}
                            </td>
                            <td className="border border-black py-0.5 px-1.5 text-center font-bold" style={{ color: "#d97706" }}>
                              {summary.lateCount}
                            </td>
                            <td className="border border-black py-0.5 px-1.5 text-center font-bold">
                              {summary.totalLateMinutes}m
                            </td>
                            {showOvertime && (
                              <td className="border border-black py-0.5 px-1.5 text-center font-bold">
                                {formatMinutes(summary.totalOvertimeMinutes)}
                              </td>
                            )}
                            {showPenalty && (
                              <td className="border border-black py-0.5 px-1.5 text-center font-bold">
                                BDT {summary.totalLatePenalty}
                              </td>
                            )}
                          </tr>
                        </tbody>
                      </table>

                      {/* Daily Attendance Table */}
                      <table className="w-full border-collapse mb-1 text-[14px] text-black">
                        <thead>
                          <tr>
                            <th className="border border-black py-0.5 px-1.5 text-left font-bold whitespace-nowrap">
                              Date & Day
                            </th>
                            <th className="border border-black py-0.5 px-1.5 text-center font-bold whitespace-nowrap">
                              Status
                            </th>
                            <th className="border border-black py-0.5 px-1.5 text-center font-bold whitespace-nowrap">
                              In Time
                            </th>
                            <th className="border border-black py-0.5 px-1.5 text-center font-bold whitespace-nowrap">
                              Out Time
                            </th>
                            <th className="border border-black py-0.5 px-1.5 text-center font-bold whitespace-nowrap">
                              Work Hrs
                            </th>
                            <th className="border border-black py-0.5 px-1.5 text-left font-bold">
                              Late & Reason
                            </th>
                            {showPenalty && (
                              <th className="border border-black py-0.5 px-1.5 text-center font-bold whitespace-nowrap">
                                Penalty (BDT)
                              </th>
                            )}
                            {showOvertime && (
                              <th className="border border-black py-0.5 px-1.5 text-center font-bold whitespace-nowrap">
                                Overtime
                              </th>
                            )}
                          </tr>
                        </thead>
                        <tbody>
                          {records.map((r) => {
                            const dayName = DAY_NAMES[r.dayOfWeek];
                            const isHoliday =
                              r.status === "HOLIDAY" ||
                              (r.isHoliday && r.status !== "PRESENT" && r.status !== "ABSENT" && r.status !== "LEAVE");
                            const isLeave = r.status === "LEAVE" || r.isLeave;
                            const isOverridden = Boolean(
                              r.isHolidayOverridden || (!isHoliday && r.status !== "HOLIDAY" && r.holidayName)
                            );
                            const statusColor =
                              r.status === "ABSENT"
                                ? "#dc2626"
                                : r.status === "LATE"
                                ? "#d97706"
                                : r.status === "LEAVE"
                                ? "#2563eb"
                                : r.status === "HOLIDAY"
                                ? "#0d9488"
                                : r.status === "WEEKEND"
                                ? "#4b5563"
                                : "#000000";

                            return (
                              <tr key={r.date}>
                                <td className="border border-black py-0.5 px-1.5 whitespace-nowrap">
                                  {String(r.day).padStart(2, "0")} {reportMonthName.slice(0, 3)}, {dayName}
                                  {r.holidayName && (
                                    <span style={{ color: "#0d9488", fontWeight: 600 }}>
                                      {" "}({r.holidayName}{isOverridden ? " - Overridden" : ""})
                                    </span>
                                  )}
                                  {!r.holidayName && isLeave && (
                                    <span style={{ color: "#2563eb", fontWeight: 600 }}> (Leave)</span>
                                  )}
                                </td>
                                <td
                                  className="border border-black py-0.5 px-1.5 text-center whitespace-nowrap font-bold"
                                  style={{ color: statusColor }}
                                >
                                  {r.status}
                                </td>
                                <td className="border border-black py-0.5 px-1.5 text-center whitespace-nowrap">
                                  {formatTime12Hour(r.inTime) || "--:--"}
                                </td>
                                <td className="border border-black py-0.5 px-1.5 text-center whitespace-nowrap">
                                  {formatTime12Hour(r.outTime) || "--:--"}
                                </td>
                                <td className="border border-black py-0.5 px-1.5 text-center whitespace-nowrap">
                                  {r.workingMinutes > 0 ? formatMinutes(r.workingMinutes) : "-"}
                                </td>
                                <td className="border border-black py-0.5 px-1.5 text-left">
                                  {r.lateMinutes > 0 ? (
                                    <span>
                                      {r.lateMinutes}m
                                      {r.lateInformed ? " (Informed)" : ""}
                                      {r.lateReason ? ` - ${r.lateReason}` : ""}
                                    </span>
                                  ) : (
                                    "-"
                                  )}
                                </td>
                                {showPenalty && (
                                  <td className="border border-black py-0.5 px-1.5 text-center whitespace-nowrap">
                                    {r.lateInformed
                                      ? "Informed (0)"
                                      : r.latePenalty > 0
                                      ? `BDT ${r.latePenalty}`
                                      : "-"}
                                  </td>
                                )}
                                {showOvertime && (
                                  <td className="border border-black py-0.5 px-1.5 text-center whitespace-nowrap">
                                    {r.overtimeMinutes > 0 ? `+${formatMinutes(r.overtimeMinutes)}` : "-"}
                                  </td>
                                )}
                              </tr>
                            );
                          })}
                        </tbody>
                        <tfoot>
                          <tr>
                            <td colSpan={5} className="border border-black py-0.5 px-1.5 text-right font-bold">
                              Monthly Total:
                            </td>
                            <td className="border border-black py-0.5 px-1.5 text-left font-bold">
                              {summary.totalLateMinutes}m total late
                            </td>
                            {showPenalty && (
                              <td className="border border-black py-0.5 px-1.5 text-center font-bold whitespace-nowrap">
                                BDT {summary.totalLatePenalty}
                              </td>
                            )}
                            {showOvertime && (
                              <td className="border border-black py-0.5 px-1.5 text-center font-bold whitespace-nowrap">
                                +{formatMinutes(summary.totalOvertimeMinutes)}
                              </td>
                            )}
                          </tr>
                        </tfoot>
                      </table>

                      {/* Plain Penalty Policy Note */}
                      {showPenalty && (
                        <p className="policy-note text-[12px] text-black m-0 mb-1.5">
                          <strong>Penalty Policy:</strong> 1-15m: Grace (BDT 0) | 16-20m: Flat BDT 20 | 21-30m: Flat BDT 30 | 31m+: BDT 30 + (t x 2). Waived when marked Informed.
                        </p>
                      )}

                      {/* Plain Signatures Block */}
                      <div className="signatures grid grid-cols-3 gap-6 mt-3 text-center text-[13px] text-black">
                        <div className="sig-col">
                          <div className="sig-line border-b border-black w-36 mx-auto mb-1 h-5"></div>
                          <span className="sig-title font-bold block">Employee Signature</span>
                          <span className="sig-date text-[11px]">Date: ____________</span>
                        </div>
                        <div className="sig-col">
                          <div className="sig-line border-b border-black w-36 mx-auto mb-1 h-5"></div>
                          <span className="sig-title font-bold block">Department Head</span>
                          <span className="sig-date text-[11px]">Date: ____________</span>
                        </div>
                        <div className="sig-col">
                          <div className="sig-line border-b border-black w-36 mx-auto mb-1 h-5"></div>
                          <span className="sig-title font-bold block">HR & Accounts Authority</span>
                          <span className="sig-date text-[11px]">Date: ____________</span>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </>
  );
}
