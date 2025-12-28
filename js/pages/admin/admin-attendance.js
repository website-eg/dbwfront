// js/pages/admin/admin-attendance.js

// ==========================================
//  1. التحضير السريع (Quick Attendance)
// ==========================================

window.openAdminQuickAttendance = (halaqaName) => {
  const modal = document.getElementById("quick-attendance-modal");
  const grid = document.getElementById("quick-attendance-grid");
  const title = document.getElementById("quick-halaqa-name");

  if (!modal || !grid) return; // حماية من الأخطاء

  const decodedHalaqaName = halaqaName
    .replace(/\\'/g, "'")
    .replace(/&quot;/g, '"');

  currentGroupStudents = allStudents.filter(
    (s) => (s.halaqaName || "بدون حلقة") === decodedHalaqaName
  );
  currentGroupStudents.sort((a, b) => a.fullName.localeCompare(b.fullName));

  title.textContent = `الحلقة: ${decodedHalaqaName} (${currentGroupStudents.length})`;
  grid.innerHTML = currentGroupStudents.length
    ? currentGroupStudents
        .map(
          (s) =>
            `<button onclick="toggleQuickBtn(this)" data-id="${s.id}" data-status="present" class="p-3 rounded-xl border bg-emerald-600/20 border-emerald-500/50 text-emerald-200 font-bold text-xs transition-all flex justify-between items-center"><span>${s.fullName}</span><span>✅</span></button>`
        )
        .join("")
    : '<div class="col-span-full text-center text-slate-500">لا يوجد طلاب</div>';
  updateAdminQuickCounts();
  modal.classList.remove("hidden");
};

window.toggleQuickBtn = (btn) => {
  const isPresent = btn.getAttribute("data-status") === "present";
  btn.setAttribute("data-status", isPresent ? "absent" : "present");
  btn.className = `p-3 rounded-xl border ${
    isPresent
      ? "bg-red-600/20 border-red-500/50 text-red-200"
      : "bg-emerald-600/20 border-emerald-500/50 text-emerald-200"
  } font-bold text-xs transition-all flex justify-between items-center`;
  btn.lastElementChild.textContent = isPresent ? "❌" : "✅";
  updateAdminQuickCounts();
};

function updateAdminQuickCounts() {
  const absent = document.querySelectorAll(
    '#quick-attendance-grid button[data-status="absent"]'
  ).length;
  const countAbsentEl = document.getElementById("count-absent");
  const countPresentEl = document.getElementById("count-present");

  if (countAbsentEl) countAbsentEl.textContent = absent;
  if (countPresentEl)
    countPresentEl.textContent = (currentGroupStudents?.length || 0) - absent;
}

window.applyAdminQuickAttendance = () => {
  ui.confirm(
    "حفظ التحضير السريع 📝",
    "هل أنت متأكد من حفظ حالة الحضور؟",
    async () => {
      try {
        const batch = db.batch();
        const date = Utils.getLocalDate();
        let semester = "Unknown";
        try {
          semester = Utils.getCurrentSemester().key;
        } catch (e) {}

        const buttons = document.querySelectorAll(
          "#quick-attendance-grid button"
        );
        let updateCount = 0;

        buttons.forEach((btn) => {
          const sid = btn.getAttribute("data-id");
          const s = currentGroupStudents.find((x) => x.id === sid);
          const status = btn.getAttribute("data-status");

          if (s && status) {
            const data = {
              studentId: sid,
              halaqaId: s.halaqaId,
              date,
              semester,
              status: status,
              updatedAt: new Date(),
              recordedBy: "admin",
            };
            // 1. Attendance
            batch.set(db.collection("attendance").doc(`${date}_${sid}`), data, {
              merge: true,
            });
            // 2. Progress
            batch.set(db.collection("progress").doc(`${date}_${sid}`), data, {
              merge: true,
            });
            updateCount++;
          }
        });

        if (updateCount === 0)
          return ui.toast("تنبيه", "لا توجد بيانات للحفظ", "warning");

        await batch.commit();
        ui.toast("تم الحفظ", "تم حفظ التحضير بنجاح ✅", "success");
        document
          .getElementById("quick-attendance-modal")
          .classList.add("hidden");
      } catch (e) {
        console.error(e);
        ui.toast("خطأ", "فشل حفظ التحضير", "error");
      }
    },
    null,
    "📝"
  );
};

// ==========================================
//  2. ماسح الباركود (QR Scanner)
// ==========================================

window.openQRScanner = () => {
  const modal =
    document.getElementById("qr-scanner-modal") ||
    document.getElementById("attendance-scan-modal");
  if (modal) modal.classList.remove("hidden");

  // تأكد من تحميل المكتبة
  if (typeof Html5Qrcode === "undefined")
    return ui.toast("خطأ", "مكتبة المسح غير محملة", "error");

  html5QrcodeScanner = new Html5Qrcode("qr-reader");
  html5QrcodeScanner.start(
    { facingMode: "environment" },
    { fps: 10, qrbox: 250 },
    onScanSuccess,
    (e) => {}
  );
};

window.closeQRScanner = () => {
  const modal =
    document.getElementById("qr-scanner-modal") ||
    document.getElementById("attendance-scan-modal");
  if (modal) modal.classList.add("hidden");

  if (html5QrcodeScanner) {
    try {
      html5QrcodeScanner.stop().then(() => html5QrcodeScanner.clear());
    } catch (e) {
      console.log(e);
    }
  }
};

function onScanSuccess(decodedText, decodedResult) {
  // إيقاف الماسح
  if (html5QrcodeScanner && html5QrcodeScanner.getState() !== 1) {
    try {
      html5QrcodeScanner.stop();
      html5QrcodeScanner = null;
    } catch (e) {}
  }

  let finalStudentId = null;

  // التعرف على الكود
  const parts = decodedText.split(":::");
  if (parts.length === 2 && parts[0] === "darbw") {
    finalStudentId = parts[1];
  } else {
    // بحث بالكود المباشر
    const text = decodedText.trim();
    const foundStudent = allStudents.find(
      (s) => s.id === text || s.code === text
    );
    if (foundStudent) finalStudentId = foundStudent.id;
  }

  if (finalStudentId) {
    // 🔥 استخدام window لضمان الوصول للمتغير عالمياً
    window.scannedStudentId = finalStudentId;

    const student = allStudents.find((s) => s.id === window.scannedStudentId);

    if (student) {
      // إغلاق نافذة الماسح
      const scanModal = document.getElementById("qr-scanner-modal");
      if (scanModal) scanModal.classList.add("hidden");

      // فتح نافذة الخيارات
      openScanOptions(student.fullName);
    } else {
      ui.toast("خطأ", "بيانات الطالب غير موجودة", "error");
      window.scannedStudentId = null;
    }
  } else {
    ui.toast("خطأ", "كود QR غير صالح", "error");
  }
}

window.openScanOptions = (studentName) => {
  const nameEl = document.getElementById("scanned-student-name-display");
  if (nameEl) nameEl.textContent = studentName;
  document.getElementById("scan-options-modal").classList.remove("hidden");
};

window.closeScanOptions = () => {
  document.getElementById("scan-options-modal").classList.add("hidden");
  window.scannedStudentId = null;
};

window.handleScanOption = (option) => {
  if (!window.scannedStudentId) return;

  // إخفاء نافذة الخيارات فقط (دون تصفير ID)
  document.getElementById("scan-options-modal").classList.add("hidden");

  const student = allStudents.find((s) => s.id === window.scannedStudentId);
  if (!student) return ui.toast("خطأ", "فقدنا بيانات الطالب", "error");

  if (option === "attendance") {
    openScanResult(student.fullName, student.halaqaName);
  } else if (option === "sard") {
    if (typeof openSardEvaluationModal === "function") {
      const bookingObj = {
        studentId: window.scannedStudentId,
        studentName: student.fullName,
        halaqaId: student.halaqaId,
        halaqaName: student.halaqaName,
      };
      openSardEvaluationModal(bookingObj);
    } else {
      ui.toast("تنبيه", "نظام السرد غير جاهز", "warning");
    }
  }
};

window.openScanResult = (name, halaqa) => {
  document.getElementById("scan-student-name").value = name;
  document.getElementById("scan-student-halaqa").value = halaqa || "عام";

  // تصفير الحقول
  document.getElementById("scan-lesson").value = "";
  document.getElementById("scan-rev").value = "";
  document.getElementById("scan-tilawa").value = "";
  document.getElementById("scan-hw").value = "";
  document.getElementById("scan-next-lesson").value = "";
  document.getElementById("scan-next-rev").value = "";
  document.getElementById("scan-notes").value = "";
  if (document.getElementById("scan-star"))
    document.getElementById("scan-star").checked = false;

  document.getElementById("scan-result-modal").classList.remove("hidden");
};

window.closeScanResult = () => {
  document.getElementById("scan-result-modal").classList.add("hidden");
  // لا نصفر ID هنا لأننا قد نحتاجه إذا فتحنا النافذة مرة أخرى بالخطأ
};

window.confirmAdminScanSave = async () => {
  if (!window.scannedStudentId)
    return ui.toast("خطأ", "لا يوجد طالب محدد", "error");

  const getVal = (id) => {
    const el = document.getElementById(id);
    let v = parseFloat(el ? el.value : 0);
    return isNaN(v) ? 0 : v;
  };

  const data = {
    scores: {
      lesson: getVal("scan-lesson"),
      revision: getVal("scan-rev"),
      tilawa: getVal("scan-tilawa"),
      homework: getVal("scan-hw"),
    },
    texts: {
      nextLesson: document.getElementById("scan-next-lesson")?.value || "",
      nextRevision: document.getElementById("scan-next-rev")?.value || "",
      nextHomework: document.getElementById("scan-next-hw")?.value || "",
      notes: document.getElementById("scan-notes")?.value || "",
    },
    hasStar: document.getElementById("scan-star")?.checked || false,
  };

  try {
    const s = allStudents.find((x) => x.id === window.scannedStudentId);
    await DataService.saveDailyProgress(
      window.scannedStudentId,
      s ? s.halaqaId : null,
      "present",
      data
    );
    ui.toast("تم الحفظ بنجاح ✅", "success");
    document.getElementById("scan-result-modal").classList.add("hidden");
    window.scannedStudentId = null; // تصفير الآن
  } catch (e) {
    console.error(e);
    ui.toast("حدث خطأ أثناء الحفظ", "error");
  }
};
