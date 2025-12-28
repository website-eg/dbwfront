// js/pages/admin/admin-reports.js

// ==========================================
//  1. إعدادات وأنماط التقارير
// ==========================================

window.setReportMode = (mode) => {
  currentReportMode = mode;

  // تحديث ألوان الأزرار
  [
    "daily",
    "weekly",
    "monthly",
    "term",
    "yearly",
    "exams",
    "sard-weekly",
  ].forEach((m) => {
    const btn = document.getElementById(`rep-btn-${m}`);
    if (btn)
      m === mode
        ? (btn.classList.remove("bg-slate-800", "text-slate-300"),
          btn.classList.add("bg-emerald-600", "text-white"))
        : (btn.classList.add("bg-slate-800", "text-slate-300"),
          btn.classList.remove("bg-emerald-600", "text-white"));
  });

  // إخفاء جميع الفلاتر أولاً
  const ids = [
    "daily-filter-date",
    "periodic-filter-week",
    "periodic-filter-month",
    "periodic-filter-term",
    "periodic-filter-year",
  ];
  ids.forEach((id) => document.getElementById(id)?.classList.add("hidden"));

  // إخفاء أزرار تصدير السرد الخاصة واظهار الزر العادي افتراضياً
  document.getElementById("btn-export-sard-approved")?.classList.add("hidden");
  document.getElementById("btn-export-sard-rejected")?.classList.add("hidden");
  const normalExportBtn = document.querySelector(
    "button[onclick='exportCurrentReportToExcel()']"
  );
  if (normalExportBtn) normalExportBtn.classList.remove("hidden");

  // إظهار الفلاتر المناسبة حسب الوضع
  if (mode === "daily") {
    document.getElementById("daily-filter-date")?.classList.remove("hidden");
  } else if (mode === "weekly" || mode === "sard-weekly") {
    document.getElementById("periodic-filter-week")?.classList.remove("hidden");

    // إعدادات خاصة للسرد الأسبوعي
    if (mode === "sard-weekly") {
      document
        .getElementById("btn-export-sard-approved")
        ?.classList.remove("hidden");
      document
        .getElementById("btn-export-sard-rejected")
        ?.classList.remove("hidden");
      if (normalExportBtn) normalExportBtn.classList.add("hidden");
    }
  } else if (mode === "monthly" || mode === "exams") {
    const mEl = document.getElementById("periodic-filter-month");
    if (mEl) {
      mEl.classList.remove("hidden");
      if (!mEl.value) mEl.value = Utils.getLocalDate().substring(0, 7);
    }
  } else if (mode === "term") {
    const t = document.getElementById("periodic-filter-term");
    if (t) {
      t.classList.remove("hidden");
      t.innerHTML = `<option value="${Utils.getCurrentSemester().key}">${Utils.getCurrentSemester().name
        }</option>`;
    }
  } else if (mode === "yearly") {
    document.getElementById("periodic-filter-year")?.classList.remove("hidden");
  }

  loadHalaqatDropdownForReports();
};

// ==========================================
//  2. تحميل وعرض التقارير
// ==========================================

window.loadCurrentReport = async () => {
  const container = document.getElementById("reports-grid");
  const hid = document.getElementById("periodic-filter-halaqa").value;

  // تنظيف الحاوية وعرض التحميل
  container.innerHTML =
    '<div class="col-span-full text-center text-slate-500 py-8">⏳ جاري تحليل البيانات...</div>';

  try {
    currentReportData = []; // تصفير بيانات التصدير

    // ====================================================
    // 🔥 1. تقرير السرد الأسبوعي (تم الإصلاح)
    // ====================================================
    if (currentReportMode === "sard-weekly") {
      const wVal = document.getElementById("periodic-filter-week").value;
      let query = db.collection("sard_history");

      // جلب آخر 200 سجل (للسرعة) ثم نفلتر
      query = query.orderBy("date", "desc").limit(200);

      const snap = await query.get();
      let sardList = []; // ✅ تم التعريف هنا

      snap.forEach((doc) => {
        const d = doc.data();
        const s = allStudents.find((x) => x.id === d.studentId);

        // فلتر الحلقة
        if (hid && s && s.halaqaId !== hid) return;

        sardList.push({
          ...d,
          halaqaName: s ? s.halaqaName || "غير مسند" : "مجهول",
          code: s ? s.code : "-",
          studentCreatedAt: s && s.createdAt ? s.createdAt.seconds : 0,
        });
      });

      // الترتيب حسب الأقدمية
      sardList.sort((a, b) => a.studentCreatedAt - b.studentCreatedAt);

      // تخزين للـ Export
      currentReportData = sardList;

      if (sardList.length === 0) {
        container.innerHTML =
          '<div class="col-span-full text-center text-slate-500 py-8">لا توجد سجلات سرد</div>';
        return;
      }

      container.innerHTML = sardList
        .map((item) => {
          const isApproved = item.status === "approved";
          return `
            <div class="bg-slate-900 border ${isApproved ? "border-slate-800" : "border-red-900/30"
            } p-4 rounded-xl shadow-lg flex flex-col gap-2 relative h-full">
                <div class="flex justify-between items-start">
                    <div>
                        <h4 class="font-bold text-white text-sm">${item.studentName
            }</h4>
                        <span class="text-[10px] text-slate-400 block">${item.halaqaName
            }</span>
                    </div>
                    ${isApproved
              ? '<span class="bg-emerald-500/10 text-emerald-400 px-2 py-1 rounded text-[10px] font-bold border border-emerald-500/20">✅ مقبول</span>'
              : '<span class="bg-red-500/10 text-red-400 px-2 py-1 rounded text-[10px] font-bold border border-red-500/20">❌ مرفوض</span>'
            }
                </div>
                
                <div class="grid grid-cols-3 gap-1 mt-2 text-xs bg-slate-950 p-2 rounded-lg border border-slate-800/50">
                    <div class="text-center border-l border-slate-800">
                        <span class="block text-slate-500 text-[9px]">أخطاء</span>
                        <span class="font-bold text-red-400">${item.mistakes
            }</span>
                    </div>
                    <div class="text-center border-l border-slate-800">
                        <span class="block text-slate-500 text-[9px]">ترددات</span>
                        <span class="font-bold text-yellow-400">${item.hesitations
            }</span>
                    </div>
                    <div class="text-center">
                        <span class="block text-slate-500 text-[9px]">الزمن</span>
                        <span class="font-bold text-blue-400">${item.duration || "-"
            } د</span>
                    </div>
                </div>
                
                 <div class="flex justify-between items-center mt-auto pt-2 border-t border-slate-800/50">
                    <span class="text-[10px] text-slate-500 font-mono">${item.date
            }</span>
                 </div>
            </div>`;
        })
        .join("");

      if (document.getElementById("chart-container"))
        document.getElementById("chart-container").classList.add("hidden");
      return;
    }

    // ====================================================
    // 🔥 2. تقارير الاختبارات (تم تصحيح الخطأ هنا) 🛠️
    // ====================================================
    if (currentReportMode === "exams") {
      const mVal = document.getElementById("periodic-filter-month").value;
      if (!mVal) {
        container.innerHTML =
          '<div class="col-span-full text-center text-red-400 py-8">الرجاء اختيار الشهر</div>';
        return;
      }

      const snap = await db
        .collection("exams")
        .where("monthKey", "==", mVal)
        .get();
      let reportList = [];

      snap.forEach((doc) => {
        const ex = doc.data();
        const s = allStudents.find((x) => x.id === ex.studentId);

        if (hid && s && s.halaqaId !== hid) return; // فلترة بالحلقة
        if (!s) return;

        let existing = reportList.find((r) => r.studentId === ex.studentId);
        if (!existing) {
          existing = {
            studentId: ex.studentId,
            name: s.fullName,
            halaqaName: s.halaqaName || "غير محدد",
            code: s.code,
            createdAt: s.createdAt ? s.createdAt.seconds : 0,
            quran: 0,
            tajweed: 0,
          };
          reportList.push(existing);
        }

        if (ex.type === "quran-oral") existing.quran = Number(ex.score);
        if (ex.type === "tajweed-written") existing.tajweed = Number(ex.score);
      });

      // ترتيب بالأقدمية
      reportList.sort((a, b) => a.createdAt - b.createdAt);

      // تجهيز بيانات التصدير للإكسل
      reportList.forEach((r) => {
        currentReportData.push({
          الكود: r.code,
          الطالب: r.name,
          "قرآن شفوي": r.quran,
          "تجويد تحريري": r.tajweed,
          المجموع: r.quran + r.tajweed,
        });
      });

      if (reportList.length === 0) {
        container.innerHTML =
          '<div class="col-span-full text-center text-slate-500 py-8">لا توجد اختبارات مسجلة لهذا الشهر</div>';
        return;
      }

      // 🔥 التصحيح: استخدام reportList والتصميم الصحيح للدرجات
      container.innerHTML = reportList
        .map((item) => {
          const total = item.quran + item.tajweed;
          // تلوين المجموع (أقل من 50 أحمر، فوق 90 أخضر)
          const scoreColor =
            total < 50
              ? "text-red-400"
              : total >= 90
                ? "text-emerald-400"
                : "text-white";

          return `
            <div class="bg-slate-900 border border-slate-800 p-4 rounded-xl shadow-lg flex flex-col gap-2 relative h-full hover:border-blue-500 transition-colors">
                <div class="flex justify-between items-start">
                    <div>
                        <h4 class="font-bold text-white text-sm">${item.name}</h4>
                        <span class="text-[10px] text-slate-400 block">${item.halaqaName}</span>
                    </div>
                     <span class="bg-slate-800 text-slate-300 px-2 py-1 rounded text-[10px] font-mono border border-slate-700">${item.code}</span>
                </div>
                
                <div class="grid grid-cols-3 gap-1 mt-2 text-xs bg-slate-950 p-2 rounded-lg border border-slate-800/50">
                    <div class="text-center border-l border-slate-800">
                        <span class="block text-slate-500 text-[9px]">قرآن</span>
                        <span class="font-bold text-emerald-400">${item.quran}</span>
                    </div>
                    <div class="text-center border-l border-slate-800">
                        <span class="block text-slate-500 text-[9px]">تجويد</span>
                        <span class="font-bold text-blue-400">${item.tajweed}</span>
                    </div>
                    <div class="text-center">
                        <span class="block text-slate-500 text-[9px]">المجموع</span>
                        <span class="font-bold ${scoreColor}">${total}</span>
                    </div>
                </div>
            </div>`;
        })
        .join("");

      if (document.getElementById("chart-container"))
        document.getElementById("chart-container").classList.add("hidden");
      return;
    }

    // ====================================================
    // ج) التقارير الدورية (يومي/أسبوعي..) - الكود القديم السليم
    // ====================================================
    let query = db.collection("progress");
    if (hid) query = query.where("halaqaId", "==", hid);

    if (currentReportMode === "daily")
      query = query.where(
        "date",
        "==",
        document.getElementById("daily-filter-date").value
      );
    else if (currentReportMode === "weekly")
      query = query.orderBy("date", "desc").limit(500);
    else if (currentReportMode === "monthly") {
      const m = document.getElementById("periodic-filter-month").value;
      query = query
        .where("date", ">=", m + "-01")
        .where("date", "<=", m + "-31");
    } else if (currentReportMode === "term")
      query = query.where(
        "semester",
        "==",
        document.getElementById("periodic-filter-term").value
      );
    else if (currentReportMode === "yearly") {
      const y = document.getElementById("periodic-filter-year").value;
      query = query
        .where("date", ">=", `${y}-01-01`)
        .where("date", "<=", `${y}-12-31`);
    }

    const snap = await query.get();
    if (snap.empty) {
      container.innerHTML =
        '<div class="col-span-full text-center text-slate-500 py-8">لا توجد بيانات</div>';
      return;
    }

    const stats = {};
    snap.forEach((doc) => {
      const d = doc.data();
      if (!stats[d.studentId])
        stats[d.studentId] = {
          studentId: d.studentId,
          name: "...",
          code: "...",
          createdAt: 0,
          presentCount: 0,
          stars: 0,
          sumLesson: 0,
          sumRev: 0,
          sumTilawa: 0,
          sumHw: 0,
        };
      const info = allStudents.find((s) => s.id === d.studentId);
      if (info) {
        stats[d.studentId].name = info.fullName;
        stats[d.studentId].code = info.code;
        stats[d.studentId].createdAt = info.createdAt
          ? info.createdAt.seconds
          : 0;
      }
      if (d.status === "present") {
        stats[d.studentId].presentCount++;
        stats[d.studentId].sumLesson += Number(d.lessonScore) || 0;
        stats[d.studentId].sumRev += Number(d.revisionScore) || 0;
        stats[d.studentId].sumTilawa += Number(d.tilawaScore) || 0;
        stats[d.studentId].sumHw += Number(d.homeworkScore) || 0;
      }
      if (d.hasStar) stats[d.studentId].stars++;
    });

    let statsList = Object.values(stats);
    statsList.sort((a, b) => a.createdAt - b.createdAt);

    statsList.forEach((s) => {
      currentReportData.push({
        الكود: s.code,
        الطالب: s.name,
        "أيام الحضور": s.presentCount,
        "مجموع الحفظ": s.sumLesson,
        "مجموع المراجعة": s.sumRev,
        "مجموع التلاوة": s.sumTilawa,
        "مجموع الواجب": s.sumHw,
        "المجموع الكلي": s.sumLesson + s.sumRev + s.sumTilawa + s.sumHw,
        النجوم: s.stars,
      });
    });

    if (
      currentReportMode !== "daily" &&
      typeof renderReportChart === "function"
    )
      renderReportChart(stats);

    container.innerHTML = statsList
      .map(
        (d) => `
        <div onclick="viewStudentReportDetails('${d.studentId}', '${d.name
          }')" class="bg-slate-900 border border-slate-800 p-4 rounded-xl shadow-lg flex flex-col gap-3 cursor-pointer hover:border-blue-500 transition-colors group relative overflow-hidden h-full">
            <div class="flex justify-between items-start gap-2 mb-1">
                <div class="flex-1 min-w-0"> 
                    <h4 class="text-sm font-bold text-white leading-tight break-words">${d.name
          }</h4>
                    <span class="text-[10px] text-slate-500 font-mono block mt-1">${d.code
          }</span>
                </div>
                <span class="bg-yellow-500/10 text-yellow-400 px-2 py-1 rounded text-xs font-bold whitespace-nowrap flex-shrink-0">${d.stars
          } ⭐</span>
            </div>
            <div class="flex justify-between items-center text-xs text-slate-400 mb-2 bg-slate-950/30 p-1.5 rounded-lg">
                <span>حضور: <b class="text-emerald-400">${d.presentCount
          }</b> أيام</span>
                <span class="bg-emerald-900/30 text-emerald-400 px-2 py-0.5 rounded border border-emerald-500/20">مجموع: ${d.sumLesson + d.sumRev + d.sumTilawa + d.sumHw
          }</span>
            </div>
            <div class="grid grid-cols-4 gap-1 text-center text-[9px] mt-auto">
                <div class="bg-slate-950 p-1.5 rounded border border-slate-800">حفظ<br><b class="text-emerald-400 text-xs">${d.sumLesson
          }</b></div>
                <div class="bg-slate-950 p-1.5 rounded border border-slate-800">مراجعة<br><b class="text-blue-400 text-xs">${d.sumRev
          }</b></div>
                <div class="bg-slate-950 p-1.5 rounded border border-slate-800">تلاوة<br><b class="text-purple-400 text-xs">${d.sumTilawa
          }</b></div>
                <div class="bg-slate-950 p-1.5 rounded border border-slate-800">واجب<br><b class="text-amber-400 text-xs">${d.sumHw
          }</b></div>
            </div>
        </div>`
      )
      .join("");
  } catch (e) {
    console.error(e);
    container.innerHTML =
      '<div class="col-span-full text-center text-red-400">حدث خطأ في تحميل التقرير</div>';
  }
};

// ==========================================
//  3. دالة تصدير السرد (Excel)
// ==========================================

window.exportSardReport = async (filterStatus) => {
  if (!currentReportData || currentReportData.length === 0)
    return ui.toast("لا توجد بيانات للعرض", "error");

  // 1. الفلترة (مقبول / مرفوض)
  const filteredData = currentReportData.filter(
    (item) => item.status === filterStatus
  );

  if (filteredData.length === 0)
    return ui.toast(
      `لا توجد سجلات (${filterStatus === "approved" ? "مقبولة" : "مرفوضة"})`,
      "info"
    );

  const headers = [
    "التاريخ",
    "الطالب",
    "الحلقة",
    "حالة السرد",
    "أخطاء",
    "ترددات",
    "الزمن (دقيقة)",
    "ملاحظات",
  ];
  const columnsWidth = [15, 30, 20, 10, 10, 10, 15, 40];

  const data = filteredData.map((item) => [
    item.date,
    item.studentName,
    item.halaqaName,
    item.status === "approved" ? "تم قبول السرد" : "تم رفض السرد",
    item.mistakes,
    item.hesitations,
    item.duration || 0,
    item.notes || "-",
  ]);

  // 3. إنشاء الملف
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet(
    filterStatus === "approved" ? "المقبولين" : "المرفوضين",
    {
      views: [{ rightToLeft: true, showGridLines: false }],
    }
  );

  // العنوان
  sheet.mergeCells(1, 1, 2, headers.length);
  const titleCell = sheet.getCell("A1");
  titleCell.value = `تقرير السرد (${filterStatus === "approved" ? "المقبولين" : "المرفوضين"
    })`;
  titleCell.font = {
    name: "Calibri",
    size: 16,
    bold: true,
    color: { argb: "FFFFFFFF" },
  };
  titleCell.fill = {
    type: "pattern",
    pattern: "solid",
    fgColor: { argb: filterStatus === "approved" ? "FF10B981" : "FFEF4444" },
  };
  titleCell.alignment = { vertical: "middle", horizontal: "center" };

  // الرؤوس
  const headerRow = sheet.getRow(3);
  headerRow.values = headers;
  headerRow.height = 25;
  headerRow.eachCell((cell) => {
    cell.font = {
      name: "Calibri",
      size: 12,
      bold: true,
      color: { argb: "FFFFFFFF" },
    };
    cell.fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: "FF334155" },
    };
    cell.alignment = { vertical: "middle", horizontal: "center" };
  });

  // البيانات
  data.forEach((rowData) => {
    const row = sheet.addRow(rowData);
    row.height = 20;
    row.eachCell((cell) => {
      cell.alignment = { vertical: "middle", horizontal: "center" };
      cell.border = { bottom: { style: "thin", color: { argb: "FFE2E8F0" } } };
    });
  });

  sheet.columns = columnsWidth.map((w) => ({ width: w }));

  const buffer = await workbook.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
  saveAs(blob, `Sard_${filterStatus}_${Utils.getLocalDate()}.xlsx`);

  ui.toast("تم التصدير بنجاح ✅", "success");
};

// ==========================================
//  4. الدوال المساعدة والتصدير العام
// ==========================================

function renderReportChart(stats) {
  const container = document.getElementById("chart-container");
  if (!container) return;
  let canvas = document.getElementById("reportChart");
  if (!canvas) {
    container.innerHTML =
      '<canvas id="reportChart" style="max-height: 200px;"></canvas>';
    canvas = document.getElementById("reportChart");
    container.classList.remove("hidden");
  }
  const ctx = canvas.getContext("2d");
  if (reportChart) reportChart.destroy();
  reportChart = new Chart(ctx, {
    type: "bar",
    data: {
      labels: Object.values(stats).map((s) => s.name),
      datasets: [
        {
          label: "أيام الحضور",
          data: Object.values(stats).map((s) => s.presentCount),
          backgroundColor: "#10b981",
        },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: { legend: { labels: { color: "white" } } },
      scales: { y: { beginAtZero: true } },
    },
  });
}

window.exportCurrentReportToExcel = async () => {
  if (!currentReportData || currentReportData.length === 0)
    return ui.toast("يجب عرض التقرير أولاً", "error");

  let reportTitle = "";
  let headers = [];
  let data = [];
  let columnsWidth = [];

  // تصدير التقرير اليومي
  if (currentReportMode === "daily") {
    const dateVal = document.getElementById("daily-filter-date").value;
    reportTitle = `التقرير اليومي - ${dateVal}`;
    headers = [
      "الكود",
      "اسم الطالب",
      "الحالة",
      "حفظ",
      "مراجعة",
      "تلاوة",
      "واجب",
      "الدرس القادم",
      "المراجعة القادمة",
      "الواجب القادم",
      "الملاحظات",
      "نجمة",
    ];
    columnsWidth = [15, 30, 15, 8, 8, 8, 8, 25, 25, 25, 30, 8];

    const hid = document.getElementById("periodic-filter-halaqa").value;
    let q = db.collection("progress").where("date", "==", dateVal);
    if (hid) q = q.where("halaqaId", "==", hid);
    const snap = await q.get();

    let exportList = snap.docs.map((doc) => {
      const d = doc.data();
      const s = allStudents.find((x) => x.id === d.studentId);
      return {
        d: d,
        s: s,
        createdAt: s && s.createdAt ? s.createdAt.seconds : 0,
      };
    });
    exportList.sort((a, b) => a.createdAt - b.createdAt);

    data = exportList.map(({ d, s }) => [
      s ? s.code : "-",
      s ? s.fullName : "-",
      d.status === "present" ? "حاضر" : d.status === "excused" ? "إذن" : "غائب",
      d.lessonScore || 0,
      d.revisionScore || 0,
      d.tilawaScore || 0,
      d.homeworkScore || 0,
      d.nextLesson || "-",
      d.nextRevision || "-",
      d.nextHomework || "-",
      d.notes || "-",
      d.hasStar ? "⭐" : "-",
    ]);

    // تصدير الامتحانات
  } else if (currentReportMode === "exams") {
    const monthVal = document.getElementById("periodic-filter-month").value;
    reportTitle = `سجل الاختبارات - ${monthVal}`;
    headers = ["الكود", "اسم الطالب", "الاختبار", "الدرجة", "المجموع"];
    columnsWidth = [15, 30, 20, 15, 15];
    data = currentReportData.map((item) => [
      item["الكود"],
      item["الطالب"],
      "اختبار شهر",
      item["قرآن شفوي"]
        ? `شفوي: ${item["قرآن شفوي"]}`
        : `تحريري: ${item["تجويد تحريري"]}`,
      item["المجموع"],
    ]);

    // تصدير التقارير الدورية (أسبوعي/شهري/سنوي)
  } else {
    if (currentReportMode === "weekly") {
      const wVal = document.getElementById("periodic-filter-week").value;
      reportTitle = wVal
        ? `تقرير الأسبوع ${wVal.split("-W")[1]} لسنة ${wVal.split("-W")[0]}`
        : "تقرير أسبوعي";
    } else if (currentReportMode === "monthly") {
      const mVal = document.getElementById("periodic-filter-month").value;
      reportTitle = `تقرير شهر ${mVal}`;
    } else if (currentReportMode === "term")
      reportTitle = "تقرير الفصل الدراسي";
    else if (currentReportMode === "yearly") reportTitle = "تقرير سنوي";
    else reportTitle = "تقرير المتابعة المجمع";

    headers = [
      "الكود",
      "اسم الطالب",
      "أيام الحضور",
      "مجموع الحفظ",
      "مجموع المراجعة",
      "مجموع التلاوة",
      "مجموع الواجب",
      "المجموع الكلي",
      "النجوم",
    ];
    columnsWidth = [15, 30, 15, 15, 15, 15, 15, 20, 10];
    data = currentReportData.map((item) => [
      item["الكود"],
      item["الطالب"],
      item["أيام الحضور"],
      item["مجموع الحفظ"],
      item["مجموع المراجعة"],
      item["مجموع التلاوة"],
      item["مجموع الواجب"],
      item["المجموع الكلي"],
      item["النجوم"],
    ]);
  }

  if (!data.length) return ui.toast("لا توجد بيانات", "error");

  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet("التقرير", {
    views: [{ rightToLeft: true, showGridLines: false }],
  });
  sheet.mergeCells(1, 1, 2, headers.length);
  const titleCell = sheet.getCell("A1");
  titleCell.value = `دار بر الوالدين - ${reportTitle}`;
  titleCell.font = {
    name: "Calibri",
    size: 16,
    bold: true,
    color: { argb: "FFFFFFFF" },
  };
  titleCell.fill = {
    type: "pattern",
    pattern: "solid",
    fgColor: { argb: "FF10B981" },
  };
  titleCell.alignment = { vertical: "middle", horizontal: "center" };

  const headerRow = sheet.getRow(3);
  headerRow.values = headers;
  headerRow.height = 25;
  headerRow.eachCell((cell) => {
    cell.font = {
      name: "Calibri",
      size: 12,
      bold: true,
      color: { argb: "FFFFFFFF" },
    };
    cell.fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: "FF334155" },
    };
    cell.alignment = { vertical: "middle", horizontal: "center" };
  });

  data.forEach((rowData) => {
    const row = sheet.addRow(rowData);
    row.height = 20;
    row.eachCell((cell, colNum) => {
      cell.font = { name: "Calibri", size: 11, color: { argb: "FF1E293B" } };
      cell.alignment = { vertical: "middle", horizontal: "center" };
      cell.border = {
        bottom: { style: "thin", color: { argb: "FFE2E8F0" } },
        right: { style: "thin", color: { argb: "FFE2E8F0" } },
        left: { style: "thin", color: { argb: "FFE2E8F0" } },
      };
      if (row.number % 2 === 0)
        cell.fill = {
          type: "pattern",
          pattern: "solid",
          fgColor: { argb: "FFF8FAFC" },
        };
      if (
        currentReportMode !== "daily" &&
        currentReportMode !== "exams" &&
        colNum === 8
      ) {
        cell.font = { bold: true, color: { argb: "FF2563EB" } };
        cell.fill = {
          type: "pattern",
          pattern: "solid",
          fgColor: { argb: "FFEFF6FF" },
        };
      }
      if (cell.value === "غائب" || cell.value === 0)
        cell.font = { color: { argb: "FFEF4444" }, bold: true };
      else if (cell.value === "حاضر")
        cell.font = { color: { argb: "FF10B981" }, bold: true };
    });
  });

  sheet.columns = columnsWidth.map((w) => ({ width: w }));
  const buffer = await workbook.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
  saveAs(blob, `${reportTitle}.xlsx`);
  ui.toast("تم استخراج التقرير بنجاح 📊", "success");
};

// ==========================================
//  5. التصدير إلى Excel (ExcelJS)
// ==========================================

window.exportTableToExcel = async (type) => {
  let data = [];
  let headers = [];
  let title = "";
  let columnsWidth = [];

  if (type === "students") {
    title = "سجل الطلاب الشامل";
    headers = [
      "الكود",
      "الاسم الرباعي",
      "الحلقة",
      "نوع القيد",
      "التعليم",
      "المرحلة الدراسية",
      "العمل/الكلية",
      "الإقامة",
      "تاريخ الميلاد",
      "هاتف الطالب",
      "هاتف ولي الأمر",
      "استلام المصحف",
      "استلام السجل",
      "رصيد النجوم",
    ];
    columnsWidth = [15, 30, 25, 15, 15, 20, 20, 15, 15, 15, 15, 15, 15, 15];

    // ترتيب بالأقدمية
    const sortedStudents = [...allStudents].sort(
      (a, b) =>
        (a.createdAt ? a.createdAt.seconds : 0) -
        (b.createdAt ? b.createdAt.seconds : 0)
    );

    data = sortedStudents.map((s) => [
      s.code || "-",
      s.fullName || "-",
      s.halaqaName || "غير مسند",
      s.type === "reserve" ? "احتياطي" : "أساسي",
      s.educationType === "azhari" ? "أزهري" : "عام",
      s.studyStage || "-",
      s.workPlace || s.job || "-",
      s.residency === "expat" ? "مغترب" : "مقيم",
      s.birthDate || "-",
      s.studentPhone || "-",
      s.parentPhone || "-",
      s.receivedMushaf ? "نعم" : "لا",
      s.receivedPlan ? "نعم" : "لا",
      s.stars || 0,
    ]);
  } else if (type === "teachers") {
    title = "بيانات المعلمين";
    headers = ["الكود", "الاسم الكامل", "رقم الهاتف"];
    columnsWidth = [15, 30, 20];
    const list = await AdminService.getUsersByRole("teacher");
    data = list.map((t) => [t.code, t.fullName, t.phone || "-"]);
  } else if (type === "parents") {
    title = "بيانات أولياء الأمور";
    headers = ["الكود", "الاسم الكامل", "رقم الهاتف"];
    columnsWidth = [15, 30, 20];
    const list = await AdminService.getUsersByRole("parent");
    data = list.map((p) => [p.code, p.fullName, p.phone || "-"]);
  } else if (type === "halaqat") {
    title = "جدول الحلقات";
    headers = ["اسم الحلقة", "المعلم المسؤول", "الأيام", "التوقيت"];
    columnsWidth = [25, 25, 30, 20];
    const list = await AdminService.getHalaqat();
    data = list.map((h) => [
      h.name,
      h.teacherName,
      h.days || "-",
      h.time || "-",
    ]);
  }

  if (!data.length) return ui.toast("لا توجد بيانات لتصديرها", "error");

  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet("البيانات", {
    views: [{ rightToLeft: true, showGridLines: false }],
  });
  sheet.mergeCells(1, 1, 2, headers.length);
  const titleCell = sheet.getCell("A1");
  titleCell.value = `دار بر الوالدين - ${title}`;
  titleCell.font = {
    name: "Calibri",
    size: 16,
    bold: true,
    color: { argb: "FFFFFFFF" },
  };
  titleCell.fill = {
    type: "pattern",
    pattern: "solid",
    fgColor: { argb: "FF10B981" },
  };
  titleCell.alignment = { vertical: "middle", horizontal: "center" };

  const headerRow = sheet.getRow(3);
  headerRow.values = headers;
  headerRow.height = 25;
  headerRow.eachCell((cell) => {
    cell.font = {
      name: "Calibri",
      size: 12,
      bold: true,
      color: { argb: "FFFFFFFF" },
    };
    cell.fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: "FF334155" },
    };
    cell.alignment = { vertical: "middle", horizontal: "center" };
  });

  data.forEach((rowData) => {
    const row = sheet.addRow(rowData);
    row.height = 20;
    row.eachCell((cell) => {
      cell.font = { name: "Calibri", size: 11, color: { argb: "FF1E293B" } };
      cell.alignment = { vertical: "middle", horizontal: "center" };
      cell.border = {
        bottom: { style: "thin", color: { argb: "FFE2E8F0" } },
        right: { style: "thin", color: { argb: "FFE2E8F0" } },
        left: { style: "thin", color: { argb: "FFE2E8F0" } },
      };
      if (row.number % 2 === 0)
        cell.fill = {
          type: "pattern",
          pattern: "solid",
          fgColor: { argb: "FFF8FAFC" },
        };
    });
  });

  sheet.columns = columnsWidth.map((w) => ({ width: w }));
  const buffer = await workbook.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
  saveAs(blob, `${title}_${Utils.getLocalDate()}.xlsx`);
  ui.toast("تم التصدير بنجاح ✅", "success");
};

window.exportSingleStudentReport = async (studentId, studentName) => {
  ui.toast("جاري تجهيز الملف... ⏳", "info");

  try {
    const [attSnap, progSnap, examSnap, sDoc, rewards] = await Promise.all([
      db.collection("attendance").where("studentId", "==", studentId).get(),
      db.collection("progress").where("studentId", "==", studentId).get(),
      db
        .collection("exams")
        .where("studentId", "==", studentId)
        .orderBy("createdAt", "desc")
        .get(),
      db.collection("students").doc(studentId).get(),
      AdminService.getStudentRewards(studentId),
    ]);

    const sData = sDoc.data();
    const progressMap = {};
    progSnap.forEach((d) => (progressMap[d.data().date] = d.data()));

    const records = attSnap.docs
      .map((doc) => {
        const att = doc.data();
        const prog = progressMap[att.date] || {};
        return {
          date: att.date,
          status:
            att.status === "present"
              ? "حاضر"
              : att.status === "excused"
                ? "إذن"
                : "غائب",
          lesson: prog.lessonScore || 0,
          rev: prog.revisionScore || 0,
          tilawa: prog.tilawaScore || 0,
          hw: prog.homeworkScore || 0,
          notes: prog.notes || "-",
          nextLesson: prog.nextLesson || "-",
          nextRev: prog.nextRevision || "-",
          nextHw: prog.nextHomework || "-",
        };
      })
      .sort((a, b) => new Date(b.date) - new Date(a.date));

    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet("ملف الطالب", {
      views: [{ rightToLeft: true, showGridLines: false }],
    });

    sheet.mergeCells("A1:J1");
    const titleCell = sheet.getCell("A1");
    titleCell.value = `ملف الطالب: ${studentName}`;
    titleCell.font = {
      name: "Calibri",
      size: 18,
      bold: true,
      color: { argb: "FFFFFFFF" },
    };
    titleCell.fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: "FF10B981" },
    };
    titleCell.alignment = { vertical: "middle", horizontal: "center" };

    sheet.mergeCells("A2:J2");
    const infoHeaders = [
      "الكود",
      "الحلقة",
      "نوع التعليم",
      "النجوم",
      "الجوائز المستلمة",
    ];
    const infoValues = [
      sData.code,
      sData.halaqaName || "-",
      sData.educationType === "azhari" ? "أزهري" : "عام",
      sData.stars || 0,
      rewards.length,
    ];

    sheet.addRow(infoHeaders);
    const infoHeadRow = sheet.getRow(3);
    infoHeadRow.height = 20;
    infoHeadRow.eachCell((cell, col) => {
      if (col <= 5) {
        cell.font = { bold: true, color: { argb: "FF475569" } };
        cell.fill = {
          type: "pattern",
          pattern: "solid",
          fgColor: { argb: "FFF1F5F9" },
        };
        cell.alignment = { horizontal: "center", vertical: "middle" };
        cell.border = {
          bottom: { style: "thin", color: { argb: "FFE2E8F0" } },
        };
      }
    });

    sheet.addRow(infoValues);
    const infoValRow = sheet.getRow(4);
    infoValRow.height = 25;
    infoValRow.eachCell((cell, col) => {
      if (col <= 5) {
        cell.font = { size: 12, bold: true, color: { argb: "FF1E293B" } };
        cell.alignment = { horizontal: "center", vertical: "middle" };
      }
    });

    sheet.addRow([]);
    sheet.mergeCells(`A6:J6`);
    const dailyTitle = sheet.getCell("A6");
    dailyTitle.value = "📅 سجل المتابعة اليومي";
    dailyTitle.font = { size: 14, bold: true, color: { argb: "FFFFFFFF" } };
    dailyTitle.fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: "FF334155" },
    };
    dailyTitle.alignment = { horizontal: "center", vertical: "middle" };

    const tableHeaders = [
      "التاريخ",
      "الحالة",
      "حفظ",
      "مراجعة",
      "تلاوة",
      "واجب",
      "الواجب القادم",
      "الملاحظات",
    ];
    const headerRow = sheet.addRow(tableHeaders);
    headerRow.height = 25;
    headerRow.eachCell((cell) => {
      cell.fill = {
        type: "pattern",
        pattern: "solid",
        fgColor: { argb: "FF475569" },
      };
      cell.font = { color: { argb: "FFFFFFFF" }, bold: true };
      cell.alignment = { horizontal: "center", vertical: "middle" };
    });

    records.forEach((rec) => {
      const row = sheet.addRow([
        rec.date,
        rec.status,
        rec.lesson,
        rec.rev,
        rec.tilawa,
        rec.hw,
        rec.nextLesson !== "-"
          ? rec.nextLesson
          : rec.nextHw !== "-"
            ? rec.nextHw
            : "-",
        rec.notes,
      ]);
      row.height = 20;
      row.eachCell((cell, colNum) => {
        cell.alignment = {
          horizontal: "center",
          vertical: "middle",
          wrapText: true,
        };
        cell.border = {
          bottom: { style: "thin", color: { argb: "FFE2E8F0" } },
          right: { style: "thin", color: { argb: "FFE2E8F0" } },
        };
        if (row.number % 2 === 0)
          cell.fill = {
            type: "pattern",
            pattern: "solid",
            fgColor: { argb: "FFF8FAFC" },
          };
        if (colNum === 2) {
          if (cell.value === "غائب")
            cell.font = { color: { argb: "FFEF4444" }, bold: true };
          else if (cell.value === "حاضر")
            cell.font = { color: { argb: "FF10B981" }, bold: true };
          else if (cell.value === "إذن")
            cell.font = { color: { argb: "FFF59E0B" }, bold: true };
        }
      });
    });

    sheet.addRow([]);

    if (!examSnap.empty) {
      const startRow = sheet.rowCount + 1;
      sheet.mergeCells(`A${startRow}:D${startRow}`);
      const examTitle = sheet.getCell(`A${startRow}`);
      examTitle.value = "🏆 سجل الاختبارات";
      examTitle.font = { size: 14, bold: true, color: { argb: "FFFFFFFF" } };
      examTitle.fill = {
        type: "pattern",
        pattern: "solid",
        fgColor: { argb: "FF2563EB" },
      };
      examTitle.alignment = { horizontal: "center", vertical: "middle" };

      const examHeadRow = sheet.addRow([
        "التاريخ",
        "نوع الاختبار",
        "العنوان",
        "الدرجة",
      ]);
      examHeadRow.height = 25;
      examHeadRow.eachCell((cell, col) => {
        if (col <= 4) {
          cell.fill = {
            type: "pattern",
            pattern: "solid",
            fgColor: { argb: "FF1E40AF" },
          };
          cell.font = { color: { argb: "FFFFFFFF" }, bold: true };
          cell.alignment = { horizontal: "center", vertical: "middle" };
        }
      });

      examSnap.forEach((doc) => {
        const ex = doc.data();
        const row = sheet.addRow([
          ex.date,
          ex.type === "quran-oral" ? "قرآن شفوي" : "تحريري",
          ex.title,
          ex.score,
        ]);
        row.eachCell((cell, col) => {
          if (col <= 4) {
            cell.alignment = { horizontal: "center", vertical: "middle" };
            cell.border = {
              bottom: { style: "thin", color: { argb: "FFE2E8F0" } },
            };
          }
        });
      });
    }

    sheet.getColumn(1).width = 15;
    sheet.getColumn(2).width = 10;
    sheet.getColumn(3).width = 8;
    sheet.getColumn(4).width = 8;
    sheet.getColumn(5).width = 8;
    sheet.getColumn(6).width = 8;
    sheet.getColumn(7).width = 35;
    sheet.getColumn(8).width = 35;

    sheet.pageSetup = {
      paperSize: 9,
      orientation: "landscape",
      fitToPage: true,
      margins: {
        left: 0.5,
        right: 0.5,
        top: 0.75,
        bottom: 0.75,
        header: 0.3,
        footer: 0.3,
      },
    };

    const buffer = await workbook.xlsx.writeBuffer();
    const blob = new Blob([buffer], {
      type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    });
    saveAs(blob, `Student_File_${studentName.replace(/\s+/g, "_")}.xlsx`);

    ui.toast("تم تحميل ملف الطالب ✅", "success");
  } catch (e) {
    console.error(e);
    ui.toast("حدث خطأ أثناء التصدير", "error");
  }
};

window.viewStudentReportDetails = async function (sid, name) {
  const modal = document.getElementById("student-detail-modal");
  const content = document.getElementById("modal-content");

  document.querySelector(
    "#student-detail-modal h3"
  ).textContent = `📊 التقرير الشامل: ${name}`;
  modal.classList.remove("hidden");

  content.innerHTML =
    '<div class="flex flex-col items-center py-10 space-y-4"><div class="w-12 h-12 border-4 border-blue-500 border-t-transparent rounded-full animate-spin"></div><p class="text-slate-400">جاري تجميع البيانات...</p></div>';

  try {
    const [attSnap, progSnap, examSnap, sDoc, rewards] = await Promise.all([
      db.collection("attendance").where("studentId", "==", sid).get(),
      db.collection("progress").where("studentId", "==", sid).get(),
      db
        .collection("exams")
        .where("studentId", "==", sid)
        .orderBy("createdAt", "desc")
        .get(),
      db.collection("students").doc(sid).get(),
      AdminService.getStudentRewards(sid),
    ]);

    const atts = attSnap.docs
      .map((d) => d.data())
      .sort((a, b) => new Date(b.date) - new Date(a.date));
    const pMap = {};
    progSnap.forEach((d) => (pMap[d.data().date] = d.data()));

    const sData = sDoc.data();
    const sSard = sData.sard || [];

    let totalDays = atts.length;
    let presentDays = atts.filter((a) => a.status === "present").length;
    let attendanceRate = totalDays
      ? Math.round((presentDays / totalDays) * 100)
      : 0;

    let examsHtml = "";
    if (!examSnap.empty) {
      examsHtml = `<div class="mb-4 bg-slate-950 border border-slate-800 p-3 rounded-xl"><h4 class="text-xs font-bold text-purple-400 mb-2 flex items-center gap-2"><span>🏆</span> سجل الاختبارات</h4><div class="space-y-2 max-h-40 overflow-y-auto custom-scrollbar">${examSnap.docs
        .map((e) => {
          const d = e.data();
          return `<div class="flex justify-between items-center bg-slate-900 p-2 rounded-lg border border-slate-800/50"><div><span class="text-xs text-white font-bold block">${d.title
            }</span><span class="text-[10px] text-slate-500">${d.type === "quran-oral" ? "شفوي" : "تحريري"
            } - ${d.date
            }</span></div><span class="text-sm font-bold text-purple-300 bg-purple-500/10 px-2 py-1 rounded border border-purple-500/20">${d.score
            }</span></div>`;
        })
        .join("")}</div></div>`;
    }

    let rewardsHtml = "";
    if (rewards.length > 0) {
      rewardsHtml = `<div class="mb-4 bg-slate-950 border border-slate-800 p-3 rounded-xl"><h4 class="text-xs font-bold text-yellow-400 mb-2 flex items-center gap-2"><span>🎁</span> الجوائز المستلمة</h4><div class="space-y-2 max-h-40 overflow-y-auto custom-scrollbar">${rewards
        .map(
          (r) =>
            `<div class="flex justify-between items-center bg-slate-900 p-2 rounded-lg border border-slate-800/50"><span class="text-xs text-white font-bold">${r.itemName
            }</span><div class="flex items-center gap-2"><span class="text-[10px] text-yellow-500 bg-yellow-500/10 px-1.5 py-0.5 rounded">${r.cost
            }⭐</span><span class="text-[10px] text-slate-500">${new Date(
              r.processedAt.seconds * 1000
            ).toLocaleDateString("ar-EG")}</span></div></div>`
        )
        .join("")}</div></div>`;
    }

    let historyHtml =
      '<div class="space-y-4 relative before:absolute before:inset-0 before:mr-2 before:border-r-2 before:border-slate-800 before:h-full">';
    atts.forEach((a) => {
      const p = pMap[a.date] || {};
      const isP = a.status === "present";
      historyHtml += `<div class="relative mr-6"><div class="absolute -right-[29px] top-1 w-3.5 h-3.5 rounded-full ${isP ? "bg-emerald-500" : "bg-red-500"
        } border-2 border-slate-950 ring-2 ring-slate-800"></div><div class="bg-slate-900 border border-slate-800 rounded-xl p-3"><div class="flex justify-between items-center mb-2 border-b border-slate-800/50 pb-2"><span class="text-xs font-mono text-white font-bold">${a.date
        }</span><span class="text-[10px] ${isP ? "text-emerald-400" : "text-red-400"
        } font-bold">${isP ? "حاضر" : "غائب"}</span></div>${isP
          ? `<div class="grid grid-cols-4 gap-2 mb-2"><div class="text-center bg-slate-950 p-1 rounded border border-slate-800/50"><span class="text-[8px] text-slate-500 block">حفظ</span><span class="text-xs font-bold text-emerald-400">${p.lessonScore || "-"
          }</span></div><div class="text-center bg-slate-950 p-1 rounded border border-slate-800/50"><span class="text-[8px] text-slate-500 block">مراجعة</span><span class="text-xs font-bold text-blue-400">${p.revisionScore || "-"
          }</span></div><div class="text-center bg-slate-950 p-1 rounded border border-slate-800/50"><span class="text-[8px] text-slate-500 block">تلاوة</span><span class="text-xs font-bold text-purple-400">${p.tilawaScore || "-"
          }</span></div><div class="text-center bg-slate-950 p-1 rounded border border-slate-800/50"><span class="text-[8px] text-slate-500 block">واجب</span><span class="text-xs font-bold text-amber-400">${p.homeworkScore || "-"
          }</span></div></div>`
          : ""
        }</div></div>`;
    });
    historyHtml += "</div>";

    content.innerHTML = `
        <div class="space-y-4 animate-fade-in">
            <div class="flex justify-end">
                <button onclick="exportSingleStudentReport('${sid}', '${name}')" class="bg-green-600 hover:bg-green-500 text-white px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-2 shadow-lg transition-transform active:scale-95">
                    <span>📥</span> تصدير ملف الطالب
                </button>
            </div>

            <div class="grid grid-cols-2 gap-3">
                <div class="bg-slate-800 p-3 rounded-2xl border border-slate-700 text-center">
                    <p class="text-[10px] text-slate-400">الحضور</p>
                    <p class="text-xl font-bold text-blue-400">${attendanceRate}%</p>
                </div>
                <div class="bg-slate-800 p-3 rounded-2xl border border-slate-700 text-center">
                    <p class="text-[10px] text-slate-400">النجوم</p>
                    <p class="text-xl font-bold text-yellow-400">${sData.stars || 0
      }</p>
                </div>
            </div>
            
            ${examsHtml}
            ${rewardsHtml}
            
            <div class="bg-slate-950 border border-slate-800 p-4 rounded-2xl">
                <div class="flex justify-between mb-2"><h4 class="text-xs font-bold text-slate-400">ختم المصحف</h4><span class="text-xs font-bold text-emerald-400">${sSard.length
      }/30</span></div>
                <div class="w-full bg-slate-800 rounded-full h-2.5 mb-4"><div class="bg-emerald-600 h-2.5 rounded-full" style="width: ${(sSard.length / 30) * 100
      }%"></div></div>
                <div class="grid grid-cols-10 gap-1.5">${Array.from(
        { length: 30 },
        (_, i) => i + 1
      )
        .map(
          (i) =>
            `<div class="aspect-square flex items-center justify-center rounded text-[9px] font-bold border ${sSard.includes(i)
              ? "bg-emerald-600 border-emerald-500 text-white"
              : "bg-slate-900 border-slate-800 text-slate-600"
            }">${i}</div>`
        )
        .join("")}</div>
            </div>
            
            <div class="bg-slate-950 border border-slate-800 p-4 rounded-2xl">
                <h4 class="text-xs font-bold text-slate-400 mb-4 flex items-center gap-2"><span>📅</span> السجل الزمني</h4>
                ${historyHtml}
            </div>
        </div>`;
  } catch (e) {
    content.innerHTML =
      '<div class="text-center text-red-500 py-10">حدث خطأ في تحميل التقرير</div>';
  }
};

window.runAutoPromotion = () => {
  // استخدام النظام الجديد
  ui.confirm(
    "تأكيد الترقية الآلية 🚀",
    "سيقوم النظام بفحص جميع طلاب 'الاحتياط' لهذا الشهر.\n\nالشروط المطلوبة:\n1. درجات يومية كاملة (3/3) في كل أيام الحضور.\n2. درجات الاختبارات لا تقل عن 45.\n\nسيتم نقل الناجحين تلقائياً إلى حلقة 'أساسي جديد'.",
    async () => {
      // --- كود التنفيذ عند الموافقة ---

      const btn = document.querySelector(
        "button[onclick='runAutoPromotion()']"
      );
      let originalContent = "";

      if (btn) {
        originalContent = btn.innerHTML;
        btn.innerHTML = "⏳ جاري الفحص...";
        btn.disabled = true;
      }

      try {
        const result = await AdminService.promoteReserveStudents();

        if (result.count > 0) {
          ui.toast("تمت العملية", result.message, "success");
          loadStudents(); // تحديث الجدول
        } else {
          ui.toast(
            "تنبيه",
            "لم يتم العثور على طلاب مؤهلين للترقية هذا الشهر.",
            "warning"
          );
        }
      } catch (e) {
        console.error(e);
        ui.toast("خطأ", "حدثت مشكلة أثناء الترقية: " + e.message, "error");
      } finally {
        // إعادة الزر لوضعه الطبيعي
        if (btn) {
          btn.innerHTML =
            originalContent ||
            '<span>🚀</span> <span class="hidden sm:inline">ترقية الاحتياط</span>';
          btn.disabled = false;
        }
      }
    },
    null, // دالة الإلغاء
    "🚀" // أيقونة الصاروخ
  );
};

/**
 * دالة تصدير سجل تحركات وانتقالات الطلاب إلى ملف Excel
 * تعتمد على مكتبة ExcelJS و FileSaver المتاحة في النظام
 */
window.exportTransferLogsToExcel = async () => {
  ui.toast("جاري تجميع بيانات سجل التحركات... ⏳", "info");

  try {
    // 1. جلب البيانات من مجموعة transfer_logs في قاعدة البيانات
    // نحدد الحد الأقصى بـ 1000 سجل لضمان سرعة الأداء
    const snapshot = await db.collection("transfer_logs")
      .orderBy("timestamp", "desc")
      .limit(1000)
      .get();

    if (snapshot.empty) {
      return ui.toast("لا توجد سجلات انتقالات لتصديرها حالياً", "warning");
    }

    // 2. تجهيز مصفوفة البيانات وتنسيق التواريخ
    const data = snapshot.docs.map(doc => {
      const d = doc.data();
      // تحويل الـ Timestamp إلى صيغة تاريخ مقروءة
      const formattedDate = d.timestamp
        ? new Date(d.timestamp.seconds * 1000).toLocaleDateString('ar-EG')
        : (d.date || "-");

      return [
        formattedDate,
        d.studentName || "طالب غير معروف",
        d.fromHalaqa || "غير محدد",
        d.toHalaqa || "غير محدد",
        d.actionBy || "النظام الآلي",
        d.reason || "تغيير إداري"
      ];
    });

    // 3. إنشاء ملف Excel جديد باستخدام ExcelJS
    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet("سجل انتقالات الطلاب", {
      views: [{ rightToLeft: true, showGridLines: false }] // دعم العربية وإخفاء خطوط الشبكة
    });

    // تعريف رؤوس الأعمدة وعرضها
    const headers = ["التاريخ", "اسم الطالب", "من حلقة", "إلى حلقة", "بواسطة", "السبب / الملاحظات"];
    const columnsWidth = [18, 30, 25, 25, 20, 40];

    // 4. تنسيق العنوان الرئيسي في الملف
    sheet.mergeCells(1, 1, 2, headers.length);
    const titleCell = sheet.getCell("A1");
    titleCell.value = "أكاديمية بر الوالدين - سجل تحركات وانتقالات الطلاب الشامل";
    titleCell.font = { name: "Cairo", size: 16, bold: true, color: { argb: "FFFFFFFF" } };
    titleCell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF10B981" } }; // لون زمردي
    titleCell.alignment = { vertical: "middle", horizontal: "center" };

    // 5. إضافة الرؤوس وتنسيقها
    const headerRow = sheet.getRow(3);
    headerRow.values = headers;
    headerRow.height = 25;
    headerRow.eachCell((cell) => {
      cell.font = { name: "Cairo", size: 12, bold: true, color: { argb: "FFFFFFFF" } };
      cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF334155" } }; // لون رمادي داكن
      cell.alignment = { vertical: "middle", horizontal: "center" };
      cell.border = { bottom: { style: "medium", color: { argb: "FF10B981" } } };
    });

    // 6. إضافة بيانات السجل مع تنسيق الصفوف
    data.forEach((rowData, index) => {
      const row = sheet.addRow(rowData);
      row.height = 22;
      row.eachCell((cell) => {
        cell.font = { name: "Cairo", size: 11, color: { argb: "FF1E293B" } };
        cell.alignment = { vertical: "middle", horizontal: "center", wrapText: true };

        // تلوين الصفوف الزوجية (Zebra Stripes)
        if ((index + 1) % 2 === 0) {
          cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFF8FAFC" } };
        }

        // إضافة حدود خفيفة
        cell.border = { bottom: { style: "thin", color: { argb: "FFE2E8F0" } } };
      });
    });

    // ضبط عرض الأعمدة
    sheet.columns = columnsWidth.map(w => ({ width: w }));

    // 7. تحويل الملف إلى Blob وتحميله
    const buffer = await workbook.xlsx.writeBuffer();
    const blob = new Blob([buffer], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
    const fileName = `سجل_تحركات_الأكاديمية_${new Date().toLocaleDateString('ar-EG').replace(/\//g, '-')}.xlsx`;

    saveAs(blob, fileName);
    ui.toast("تم تصدير سجل التحركات بنجاح ✅", "success");

  } catch (error) {
    console.error("Export Error:", error);
    ui.toast("حدث خطأ أثناء محاولة تصدير السجل", "error");
  }
};