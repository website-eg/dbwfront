// js/pages/admin/admin-finance.js

let currentFinanceData = [];

// ================================================================
// تهيئة الصفحة وتحديد الشهر الافتراضي
// ================================================================
document.addEventListener("DOMContentLoaded", () => {
  const now = new Date();
  // تنسيق الشهر الحالي بصيغة YYYY-MM
  const monthStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(
    2,
    "0"
  )}`;

  const input = document.getElementById("finance-month-input");
  if (input) input.value = monthStr;
});

// ================================================================
// الدالة الرئيسية لتحميل البيانات
// ================================================================
window.loadFinanceMonth = async () => {
  const container = document.getElementById("finance-list-body");
  const monthInput = document.getElementById("finance-month-input").value;

  if (!container || !monthInput) return;

  // عرض مؤشر التحميل
  container.innerHTML = `
        <tr>
            <td colspan="6" class="text-center py-8 text-slate-500">
                ⏳ جاري جلب البيانات المالية...
            </td>
        </tr>`;

  try {
    // 1. فلترة طلاب القاعدة النورانية / التأسيس
    // الأولوية لخاصية isPaidCourse، ثم البحث في اسم الحلقة كخيار بديل
    const qaidaStudents = allStudents.filter(
      (s) =>
        s.isPaidCourse === true ||
        (s.halaqaName &&
          (s.halaqaName.includes("نورانية") || s.halaqaName.includes("تأسيس")))
    );

    // التحقق من وجود طلاب
    if (qaidaStudents.length === 0) {
      container.innerHTML = `
                <tr>
                    <td colspan="6" class="text-center py-8 text-slate-500">
                        لا يوجد طلاب في الدورات المدفوعة (نورانية/تأسيس)
                    </td>
                </tr>`;
      updateFinanceStats(0, 0);
      return;
    }

    // 2. جلب المدفوعات لهذا الشهر من Firebase
    const paymentsSnap = await db
      .collection("payments")
      .where("monthKey", "==", monthInput)
      .get();

    const paymentsMap = {};
    paymentsSnap.forEach((doc) => {
      paymentsMap[doc.data().studentId] = { id: doc.id, ...doc.data() };
    });

    // 3. ترتيب الطلاب حسب الأقدمية (تاريخ التسجيل)
    qaidaStudents.sort((a, b) => {
      const dateA = a.createdAt ? (a.createdAt.toDate ? a.createdAt.toDate() : new Date(a.createdAt)) : new Date(0);
      const dateB = b.createdAt ? (b.createdAt.toDate ? b.createdAt.toDate() : new Date(b.createdAt)) : new Date(0);
      return dateA - dateB;
    });

    // 4. بناء جدول البيانات
    let paidCount = 0;
    let unpaidCount = 0;

    // بناء مصفوفة الصفوف HTML (أسرع من التعديل المباشر داخل الـ Loop)
    const rowsHTML = qaidaStudents.map((s) => {
      const payment = paymentsMap[s.id];
      const isPaid = !!payment;

      if (isPaid) paidCount++;
      else unpaidCount++;

      // تجهيز عناصر العرض
      const statusBadge = isPaid
        ? '<span class="bg-emerald-500/10 text-emerald-400 px-3 py-1 rounded-full text-xs font-bold border border-emerald-500/20">✅ تم الدفع</span>'
        : '<span class="bg-red-500/10 text-red-400 px-3 py-1 rounded-full text-xs font-bold border border-red-500/20">❌ غير مدفوع</span>';

      const safeName = Utils.escapeHTML(s.fullName);
      const safeHalaqa = Utils.escapeHTML(s.halaqaName);

      const actionBtn = isPaid
        ? `<button onclick="togglePayment('${s.id}', '${safeName}', false)" class="text-[10px] text-red-400 hover:underline">إلغاء الدفع</button>`
        : `<button onclick="togglePayment('${s.id}', '${safeName}', true)" class="bg-emerald-600 hover:bg-emerald-500 text-white px-4 py-1.5 rounded-lg text-xs font-bold shadow-lg shadow-emerald-900/20 transition-transform active:scale-95">تسجيل دفع 💰</button>`;

      const payDate = payment
        ? new Date(payment.paidAt.seconds * 1000).toLocaleDateString("ar-EG")
        : "-";

      // حفظ البيانات للتصدير لاحقاً
      return {
        dataObj: {
          name: s.fullName,
          code: s.code,
          halaqa: s.halaqaName,
          phone: s.parentPhone,
          status: isPaid ? "مدفوع" : "غير مدفوع",
          date: payDate,
        },
        html: `
                <tr class="hover:bg-slate-800/30 transition-colors group">
                    <td class="px-4 py-3">
                        <div class="font-bold text-white">${safeName}</div>
                        <div class="text-[10px] text-slate-500 font-mono">${s.code
          }</div>
                    </td>
                    <td class="px-4 py-3 text-slate-300 text-xs">${safeHalaqa}</td>
                    <td class="px-4 py-3 text-slate-400 text-xs">
                        <div class="flex items-center gap-1">
                            <span>📞</span> 
                            <a href="https://wa.me/2${s.parentPhone
          }" target="_blank" class="hover:text-emerald-400">${s.parentPhone || "-"
          }</a>
                        </div>
                    </td>
                    <td class="px-4 py-3 text-center">${statusBadge}</td>
                    <td class="px-4 py-3 text-center text-xs text-slate-400 font-mono">${payDate}</td>
                    <td class="px-4 py-3 text-center">${actionBtn}</td>
                </tr>`,
      };
    });

    // تحديث المتغير العام للبيانات (لأغراض التصدير)
    currentFinanceData = rowsHTML.map((item) => item.dataObj);

    // حقن HTML في الجدول دفعة واحدة
    container.innerHTML = rowsHTML.map((item) => item.html).join("");

    // تحديث العدادات
    updateFinanceStats(paidCount, unpaidCount);
  } catch (e) {
    console.error("Error loading finance data:", e);
    container.innerHTML = `
            <tr>
                <td colspan="6" class="text-center py-4 text-red-400">
                    حدث خطأ أثناء تحميل البيانات، يرجى المحاولة مرة أخرى.
                </td>
            </tr>`;
  }
};

// ================================================================
// تحديث الإحصائيات العلوية
// ================================================================
function updateFinanceStats(paid, unpaid) {
  const paidEl = document.getElementById("finance-paid-count");
  const unpaidEl = document.getElementById("finance-unpaid-count");

  if (paidEl) paidEl.textContent = paid;
  if (unpaidEl) unpaidEl.textContent = unpaid;
}

// ================================================================
// دالة تسجيل / إلغاء الدفع
// ================================================================
// ================================================================
// دالة تسجيل / إلغاء الدفع (مع منطق انتهاء الاشتراك)
// ================================================================
window.togglePayment = (studentId, studentName, isPaying) => {
  const monthInput = document.getElementById("finance-month-input").value;

  if (!monthInput) {
    return ui.toast(
      "تنبيه",
      "يرجى اختيار الشهر أولاً من القائمة 📅",
      "warning"
    );
  }

  const amount = 100; // القيمة الافتراضية
  const paymentId = `${monthInput}_${studentId}`; // ID مركب

  if (isPaying) {
    // --- حالة تسجيل الدفع (PAY) ---
    ui.confirm(
      "تسجيل دفع 💰",
      `هل تريد تسجيل دفع اشتراك شهر (${monthInput}) للطالب: \n${studentName}؟\n(سيتم تمديد الاشتراك لمدة 30 يوماً)`,
      async () => {
        try {
          // 1. تسجيل العملية المالية
          await db.collection("payments").doc(paymentId).set({
            studentId: studentId,
            studentName: studentName,
            monthKey: monthInput,
            amount: amount,
            paidAt: firebase.firestore.FieldValue.serverTimestamp(),
            recordedBy: "admin",
          });

          // 2. تحديث صلاحية الطالب (30 يوم من الآن)
          const expiryDate = new Date();
          expiryDate.setDate(expiryDate.getDate() + 30);

          await db.collection("students").doc(studentId).update({
            subscriptionExpiry: firebase.firestore.Timestamp.fromDate(expiryDate),
            financialStatus: 'paid'
          });

          ui.toast("تم بنجاح", "تم تسجيل الدفع وتمديد الاشتراك ✅", "success");
          if (typeof loadFinanceMonth === "function") loadFinanceMonth();
        } catch (e) {
          console.error(e);
          ui.toast("خطأ", "فشل تسجيل الدفع", "error");
        }
      },
      null,
      "💰"
    );
  } else {
    // --- حالة إلغاء الدفع (CANCEL) ---
    ui.confirm(
      "إلغاء الدفع ↩️",
      `هل أنت متأكد من إلغاء دفع الطالب: ${studentName}؟\nسيتم إلغاء الاشتراك فوراً.`,
      async () => {
        try {
          // 1. حذف العملية المالية
          await db.collection("payments").doc(paymentId).delete();

          // 2. إلغاء صلاحية الوصول
          await db.collection("students").doc(studentId).update({
            subscriptionExpiry: null,
            financialStatus: 'unpaid'
          });

          ui.toast("تم الإلغاء", "تم حذف سجل الدفع وإلغاء الاشتراك 🗑️", "info");
          if (typeof loadFinanceMonth === "function") loadFinanceMonth();
        } catch (e) {
          console.error(e);
          ui.toast("خطأ", "فشل إلغاء الدفع", "error");
        }
      },
      null,
      "↩️"
    );
  }
};

// ================================================================
// بحث في الجدول (Front-end Filter)
// ================================================================
window.filterFinanceTable = () => {
  const term = document.getElementById("finance-search").value.toLowerCase();
  const rows = document.querySelectorAll("#finance-list-body tr");

  rows.forEach((row) => {
    const text = row.textContent.toLowerCase();
    row.style.display = text.includes(term) ? "" : "none";
  });
};

// ================================================================
// تصدير التقرير المالي (Excel)
// ================================================================
window.exportFinanceReport = async () => {
  if (!currentFinanceData.length) {
    return ui.toast("لا توجد بيانات للعرض", "error");
  }

  const month = document.getElementById("finance-month-input").value;
  const title = `التقرير المالي - اشتراكات شهر (${month})`;

  // إعداد البيانات للأعمدة
  const headers = [
    "اسم الطالب",
    "الكود",
    "الحلقة",
    "رقم ولي الأمر",
    "حالة الدفع",
    "تاريخ السداد",
  ];
  const columnsWidth = [35, 15, 25, 20, 15, 20];

  const data = currentFinanceData.map((x) => [
    x.name,
    x.code,
    x.halaqa || "-",
    x.phone || "-",
    x.status,
    x.date,
  ]);

  // إنشاء ملف الإكسل
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet("المالية", {
    views: [{ rightToLeft: true, showGridLines: false }],
  });

  // 1. تنسيق العنوان الرئيسي
  sheet.mergeCells("A1:F1");
  const titleCell = sheet.getCell("A1");
  titleCell.value = title;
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
  }; // أخضر
  titleCell.alignment = { vertical: "middle", horizontal: "center" };
  sheet.getRow(1).height = 30;

  // 2. تنسيق رأس الجدول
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
    }; // رمادي غامق
    cell.alignment = { vertical: "middle", horizontal: "center" };
    cell.border = { bottom: { style: "medium", color: { argb: "FFFFFFFF" } } };
  });

  // 3. إضافة البيانات وتنسيق الصفوف
  data.forEach((rowData) => {
    const row = sheet.addRow(rowData);
    row.height = 20;

    row.eachCell((cell, colNumber) => {
      // التنسيق العام
      cell.font = { name: "Calibri", size: 11, color: { argb: "FF1E293B" } };
      cell.alignment = { vertical: "middle", horizontal: "center" };
      cell.border = {
        bottom: { style: "thin", color: { argb: "FFE2E8F0" } },
        right: { style: "thin", color: { argb: "FFE2E8F0" } },
        left: { style: "thin", color: { argb: "FFE2E8F0" } },
      };

      // تلوين الصفوف (Zebra Striping)
      if (row.number % 2 === 0) {
        cell.fill = {
          type: "pattern",
          pattern: "solid",
          fgColor: { argb: "FFF8FAFC" },
        };
      }

      // تنسيق شرطي لعمود "حالة الدفع" (العمود رقم 5)
      if (colNumber === 5) {
        if (cell.value === "مدفوع") {
          cell.font = { color: { argb: "FF059669" }, bold: true }; // نص أخضر
          cell.fill = {
            type: "pattern",
            pattern: "solid",
            fgColor: { argb: "FFECFDF5" },
          }; // خلفية خضراء فاتحة
        } else {
          cell.font = { color: { argb: "FFDC2626" }, bold: true }; // نص أحمر
          cell.fill = {
            type: "pattern",
            pattern: "solid",
            fgColor: { argb: "FFFEF2F2" },
          }; // خلفية حمراء فاتحة
        }
      }
    });
  });

  // 4. ضبط عرض الأعمدة
  sheet.columns = columnsWidth.map((w) => ({ width: w }));

  // الحفظ والتحميل
  const buffer = await workbook.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
  saveAs(blob, `تقرير_مالي_${month}.xlsx`);

  ui.toast("تم تحميل التقرير المنسق 🎨", "success");
};
