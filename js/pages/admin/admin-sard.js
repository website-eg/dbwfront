// js/pages/admin/admin-sard.js

let currentSardBooking = null;
let tempSardParts = [];

// ==========================================
//  0. إعدادات أيام السرد والبحث المباشر
// ==========================================

async function initSardSettings() {
  try {
    const doc = await db.collection("app_settings").doc("sard_config").get();
    const allowedDays = doc.exists
      ? doc.data().allowedDays || []
      : [0, 1, 2, 3, 4, 5, 6];

    document.querySelectorAll("#sard-days-settings input").forEach((cb) => {
      cb.checked = allowedDays.includes(parseInt(cb.value));
    });
  } catch (e) {
    console.error("Error loading sard settings:", e);
  }
}

window.saveSardSettings = async () => {
  const btn = document.querySelector("button[onclick='saveSardSettings()']");
  const originalText = btn.innerHTML;
  btn.innerHTML = "⏳...";
  btn.disabled = true;

  try {
    const selectedDays = [];
    document
      .querySelectorAll("#sard-days-settings input:checked")
      .forEach((cb) => {
        selectedDays.push(parseInt(cb.value));
      });

    await db.collection("app_settings").doc("sard_config").set(
      {
        allowedDays: selectedDays,
        updatedAt: new Date(),
      },
      { merge: true }
    );

    ui.toast("تم تحديث أيام العمل بنجاح ✅", "success");
  } catch (e) {
    console.error(e);
    ui.toast("حدث خطأ أثناء الحفظ", "error");
  } finally {
    btn.innerHTML = originalText;
    btn.disabled = false;
  }
};

// 🔥 دالة البحث للتسجيل المباشر
window.searchSardStudent = (term) => {
  const resultsDiv = document.getElementById("sard-search-results");
  if (!term || term.trim() === "") {
    resultsDiv.classList.add("hidden");
    return;
  }

  const lowerTerm = term.toLowerCase();
  const filtered = allStudents
    .filter(
      (s) =>
        (s.fullName && s.fullName.toLowerCase().includes(lowerTerm)) ||
        (s.code && s.code.toLowerCase().includes(lowerTerm))
    )
    .slice(0, 10);

  resultsDiv.innerHTML = "";

  if (filtered.length === 0) {
    resultsDiv.innerHTML =
      '<div class="p-3 text-slate-500 text-xs text-center">لا توجد نتائج</div>';
  } else {
    filtered.forEach((s) => {
      resultsDiv.innerHTML += `
                <div onclick="startDirectSard('${s.id}', '${s.fullName}')" 
                     class="flex justify-between items-center p-3 hover:bg-slate-800 cursor-pointer border-b border-slate-800/50 last:border-0 transition-colors">
                    <div>
                        <div class="text-sm text-white font-bold">${s.fullName}</div>
                        <div class="text-[10px] text-emerald-400 font-mono">${s.code}</div>
                    </div>
                    <span class="text-xs bg-emerald-600/20 text-emerald-400 px-2 py-1 rounded">بدء 🎤</span>
                </div>
            `;
    });
  }

  resultsDiv.classList.remove("hidden");
};

window.startDirectSard = (sid, name) => {
  document.getElementById("sard-search-results").classList.add("hidden");
  openSardEvaluation(null, sid, name);
};

// ==========================================
//  1. تحميل حجوزات السرد
// ==========================================

async function loadSardBookings() {
  const container = document.getElementById("sard-bookings-list");
  if (!container) return;

  container.innerHTML =
    '<div class="col-span-full text-center text-slate-500 py-8">⏳ جاري تحميل الحجوزات...</div>';

  try {
    const snap = await db
      .collection("sard_bookings")
      .orderBy("date", "asc")
      .orderBy("hour", "asc")
      .get();

    if (snap.empty) {
      container.innerHTML =
        '<div class="col-span-full text-center text-slate-500 py-10 flex flex-col items-center"><span class="text-4xl mb-2">📭</span><span>لا توجد حجوزات سرد حالياً</span></div>';
      return;
    }

    container.innerHTML = "";

    snap.forEach((doc) => {
      const b = doc.data();
      const timeLabel = formatTime(b.hour);
      const isToday = b.date === Utils.getLocalDate();

      container.innerHTML += `
                <div class="bg-slate-950 border ${
                  isToday ? "border-emerald-500/50" : "border-slate-800"
                } p-4 rounded-2xl flex flex-col gap-3 shadow-lg relative overflow-hidden group">
                    ${
                      isToday
                        ? '<div class="absolute top-0 left-0 bg-emerald-600 text-white text-[9px] px-2 py-0.5 rounded-br-lg font-bold">اليوم</div>'
                        : ""
                    }
                    
                    <div class="flex justify-between items-start">
                        <div>
                            <h4 class="font-bold text-white text-sm">${
                              b.studentName
                            }</h4>
                            <p class="text-[11px] text-slate-400 mt-1">📅 ${
                              b.date
                            } | ⏰ ${timeLabel}</p>
                        </div>
                        <button onclick="openSardEvaluation('${doc.id}', '${
        b.studentId
      }', '${b.studentName}')" 
                            class="bg-blue-600 hover:bg-blue-500 text-white px-3 py-1.5 rounded-lg text-xs font-bold shadow-lg transition-transform active:scale-95">
                            بدء التسميع 🎤
                        </button>
                    </div>
                </div>`;
    });
  } catch (e) {
    console.error(e);
    container.innerHTML =
      '<div class="text-center text-red-400">حدث خطأ في التحميل</div>';
  }
}

function formatTime(h) {
  if (h === 12) return "12:00 م";
  if (h > 12) return `${h - 12}:00 م`;
  return `${h}:00 ص`;
}

// ==========================================
//  2. واجهة التقييم (المودال)
// ==========================================

window.openSardEvaluation = async (bookingId, studentId, studentName) => {
  currentSardBooking = { id: bookingId, studentId, studentName };

  const modal = document.getElementById("sard-evaluation-modal");
  if (modal) modal.classList.remove("hidden");

  const nameEl = document.getElementById("eval-student-name");
  if (nameEl) nameEl.textContent = studentName;

  if (document.getElementById("sard-mistakes"))
    document.getElementById("sard-mistakes").value = 0;
  if (document.getElementById("sard-hesitations"))
    document.getElementById("sard-hesitations").value = 0;
  if (document.getElementById("sard-notes"))
    document.getElementById("sard-notes").value = "";
  if (document.getElementById("sard-duration"))
    document.getElementById("sard-duration").value = "";

  const grid = document.getElementById("admin-sard-grid");
  if (grid)
    grid.innerHTML =
      '<div class="col-span-full text-center text-slate-500">جاري جلب سجل الطالب...</div>';

  try {
    const sDoc = await db.collection("students").doc(studentId).get();

    if (!sDoc.exists) {
      ui.toast("ملف الطالب غير موجود", "warning");
      tempSardParts = [];
    } else {
      const sData = sDoc.data();
      tempSardParts = sData?.sard || [];
    }

    renderAdminSardGrid();
  } catch (e) {
    console.error("Error fetching student sard data:", e);
    ui.toast("خطأ في جلب بيانات السرد", "error");
    tempSardParts = [];
    renderAdminSardGrid();
  }
};

function renderAdminSardGrid() {
  const grid = document.getElementById("admin-sard-grid");
  grid.innerHTML = "";

  for (let i = 1; i <= 30; i++) {
    const isDone = tempSardParts.includes(i);
    const item = document.createElement("div");
    item.className = `aspect-square flex items-center justify-center rounded-lg border text-sm font-bold transition-all cursor-pointer select-none ${
      isDone
        ? "bg-emerald-600 text-white border-emerald-500 shadow-md ring-2 ring-emerald-500/20"
        : "bg-slate-900 text-slate-600 border-slate-800 hover:border-slate-600"
    }`;
    item.textContent = i;
    item.onclick = () => toggleAdminSardPart(i);
    grid.appendChild(item);
  }
}

function toggleAdminSardPart(partNum) {
  if (tempSardParts.includes(partNum)) {
    tempSardParts = tempSardParts.filter((p) => p !== partNum);
  } else {
    tempSardParts.push(partNum);
  }
  renderAdminSardGrid();
}

// ==========================================
//  3. حفظ أو رفض السرد
// ==========================================

window.submitSardResult = async (status) => {
  if (!currentSardBooking) return;

  const mistakes = Number(document.getElementById("sard-mistakes").value);
  const hesitations = Number(document.getElementById("sard-hesitations").value);
  const notes = document.getElementById("sard-notes").value;
  const duration = document.getElementById("sard-duration").value;

  const btnId = status === "approved" ? "btn-approve-sard" : "btn-reject-sard";
  const btn = document.getElementById(btnId);
  const originalText = btn.innerHTML;

  btn.disabled = true;
  btn.innerHTML = "⏳...";

  try {
    const batch = db.batch();

    // 1. تحديث بيانات الطالب
    if (status === "approved") {
      const studentRef = db
        .collection("students")
        .doc(currentSardBooking.studentId);
      batch.update(studentRef, {
        sard: tempSardParts,
      });
    }

    // 2. حفظ السجل
    const historyRef = db.collection("sard_history").doc();
    batch.set(historyRef, {
      studentId: currentSardBooking.studentId,
      studentName: currentSardBooking.studentName,
      date: Utils.getLocalDate(),
      status: status,
      mistakes: mistakes,
      hesitations: hesitations,
      duration: duration || "0",
      notes: notes,
      processedBy: "admin",
      isDirectRecord: !currentSardBooking.id,
      createdAt: new Date(),
    });

    // 3. حذف الحجز (فقط إذا كان هناك رقم حجز)
    if (currentSardBooking.id) {
      const bookingRef = db
        .collection("sard_bookings")
        .doc(currentSardBooking.id);
      batch.delete(bookingRef);
    }

    await batch.commit();

    ui.toast(
      status === "approved" ? "تم اعتماد السرد ✅" : "تم رفض السرد ❌",
      status === "approved" ? "success" : "error"
    );

    document.getElementById("sard-evaluation-modal").classList.add("hidden");
    loadSardBookings(); // تحديث القائمة لإزالة الحجز إن وجد
  } catch (e) {
    console.error(e);
    ui.toast("حدث خطأ أثناء الحفظ", "error");
  } finally {
    btn.disabled = false;
    btn.innerHTML = originalText;
  }
};

window.closeSardModal = () => {
  document.getElementById("sard-evaluation-modal").classList.add("hidden");
};

// ==========================================
//  4. دوال التوافق (Compatibility Wrapper)
// ==========================================

// هذه الدالة تستقبل الكائن من admin-attendance.js وتحوله للدالة الأصلية
window.openSardEvaluationModal = (bookingObj) => {
  if (!bookingObj || !bookingObj.studentId) {
    console.error("بيانات السرد غير مكتملة");
    return;
  }
  // null هنا لأن التسجيل فوري (بدون حجز مسبق)
  window.openSardEvaluation(null, bookingObj.studentId, bookingObj.studentName);
};
