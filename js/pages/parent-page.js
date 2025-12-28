// js/pages/parent-page.js

let activeListeners = [];

document.addEventListener("DOMContentLoaded", () => {
  document.getElementById("header-date-display").textContent = Utils.getLocalDate();

  // 🔥 New: Hero Date Display (Gregorian)
  const heroDateEl = document.getElementById("hero-date-display");
  if (heroDateEl) {
    const today = new Date();
    const options = { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' };
    heroDateEl.textContent = today.toLocaleDateString('ar-EG', options);
  }
  setTimeout(() => {
    const loader = document.getElementById("initial-loader");
    if (loader) loader.style.display = "none";
  }, 2000);

  loadGeneralAnnouncement();

  auth.onAuthStateChanged(async (user) => {
    if (user) {
      const profile = await AuthService.getCurrentUserProfile();
      if (profile && profile.role === "parent") {
        document.getElementById("parent-welcome-name").textContent =
          profile.fullName;
        loadParentStudents(profile.uid);
      }
    }
    const loader = document.getElementById("initial-loader");
    if (loader) loader.style.display = "none";
  });
  makeDraggable(document.getElementById("unified-chat-container"));
});

// 🔥 Draggable Utility
// 🔥 Draggable Utility (Synced with Teacher Interface + Persistence)
// 🔥 Draggable Utility (Synced with Teacher Interface + Persistence)
function makeDraggable(element) {
  let pos1 = 0, pos2 = 0, pos3 = 0, pos4 = 0;
  const handle = document.getElementById("ai-drag-handle");
  const togglerBtn = document.getElementById("chat-toggler-btn");
  let isDragging = false;

  // 1. Restore saved position
  const savedPos = JSON.parse(localStorage.getItem("parentBotPos"));
  if (savedPos) {
    element.style.top = savedPos.top + "px";
    element.style.left = savedPos.left + "px";
    element.style.bottom = "auto";
    element.style.right = "auto";
  }

  // 2. Attach Events to Handle
  if (handle) {
    // Desktop
    handle.addEventListener("mousedown", dragMouseDown);
    // Mobile - Explicitly non-passive to allow preventDefault
    handle.addEventListener("touchstart", dragTouchStart, { passive: false });
  }

  // 3. Handle Button Click specifically
  if (togglerBtn) {
    togglerBtn.onclick = (e) => {
      if (isDragging) {
        e.preventDefault();
        e.stopPropagation();
        isDragging = false;
        return;
      }
      toggleUnifiedChat();
    };
  }

  // --- Mouse Functions ---
  function dragMouseDown(e) {
    if (e.target.closest("#unified-chat-window") || e.target.closest("input")) return;

    e = e || window.event;
    e.preventDefault();
    pos3 = e.clientX;
    pos4 = e.clientY;
    document.onmouseup = closeDragElement;
    document.onmousemove = elementDrag;
  }

  function elementDrag(e) {
    e = e || window.event;
    e.preventDefault();
    isDragging = true;
    pos1 = pos3 - e.clientX;
    pos2 = pos4 - e.clientY;
    pos3 = e.clientX;
    pos4 = e.clientY;
    updatePosition();
  }

  function closeDragElement() {
    savePosition();
    document.onmouseup = null;
    document.onmousemove = null;
    setTimeout(() => isDragging = false, 100);
  }

  // --- Touch Functions ---
  function dragTouchStart(e) {
    if (e.target.closest("#unified-chat-window") || e.target.closest("input")) return;

    const touch = e.touches[0];
    pos3 = touch.clientX;
    pos4 = touch.clientY;

    // Add listeners to document for move/end with passive: false
    document.addEventListener("touchend", closeDragTouch, { passive: false });
    document.addEventListener("touchmove", elementTouchDrag, { passive: false });
  }

  function elementTouchDrag(e) {
    // Crucial: prevent scrolling
    if (e.cancelable) e.preventDefault();

    isDragging = true;
    const touch = e.touches[0];
    pos1 = pos3 - touch.clientX;
    pos2 = pos4 - touch.clientY;
    pos3 = touch.clientX;
    pos4 = touch.clientY;
    updatePosition();
  }

  function closeDragTouch() {
    savePosition();
    // Remove listeners properly
    document.removeEventListener("touchend", closeDragTouch);
    document.removeEventListener("touchmove", elementTouchDrag);

    setTimeout(() => isDragging = false, 100);
  }

  // --- Shared Logic ---
  function updatePosition() {
    let newTop = element.offsetTop - pos2;
    let newLeft = element.offsetLeft - pos1;

    // Bounds Check (Padding 20px)
    const padding = 20;
    if (newTop < padding) newTop = padding;
    if (newTop > window.innerHeight - element.offsetHeight - padding)
      newTop = window.innerHeight - element.offsetHeight - padding;
    if (newLeft < padding) newLeft = padding;
    if (newLeft > window.innerWidth - element.offsetWidth - padding)
      newLeft = window.innerWidth - element.offsetWidth - padding;

    element.style.top = newTop + "px";
    element.style.left = newLeft + "px";
    element.style.bottom = "auto";
    element.style.right = "auto";
  }

  function savePosition() {
    localStorage.setItem("parentBotPos", JSON.stringify({
      top: element.offsetTop,
      left: element.offsetLeft
    }));
  }
}


async function loadParentStudents(parentId) {
  const sel = document.getElementById("parent-student-select");
  const snap = await db
    .collection("students")
    .where("parentId", "==", parentId)
    .get();

  if (snap.empty) {
    document.getElementById("parent-no-students").classList.remove("hidden");
    sel.innerHTML = "<option>لا يوجد أبناء</option>";
    return;
  }

  sel.innerHTML = '<option value="">-- اختر الابن --</option>';
  snap.forEach((d) => {
    // 🔥 تعقيم اسم الطالب في القائمة
    const safeName = Utils.escapeHTML(d.data().fullName);
    sel.innerHTML += `<option value="${d.id}">${safeName}</option>`;
  });

  sel.addEventListener("change", (e) => {
    const sid = e.target.value;
    // تنظيف المستمعين السابقين
    activeListeners.forEach((unsubscribe) => unsubscribe());
    activeListeners = [];

    if (sid) {
      loadStudentDetails(sid);
      loadParentSardHistory(sid);
    } else {
      document.getElementById("parent-content").classList.add("hidden");
    }
  });
}

function loadStudentDetails(sid) {
  document.getElementById("parent-content").classList.remove("hidden");

  // 1. بيانات الطالب الأساسية
  const unsubStudent = db
    .collection("students")
    .doc(sid)
    .onSnapshot((doc) => {
      if (!doc.exists) return;
      const s = doc.data();

      // Update Globals for Chat
      currentStudentId = sid;
      currentTeacherId = s.teacherId || null;

      // [Teacher Chat Status Removed - Teacher Tab no longer exists]

      // --- 1. Populate Detailed Profile ---
      const setText = (id, val) => { const el = document.getElementById(id); if (el) el.textContent = val; };
      const setHTML = (id, val) => { const el = document.getElementById(id); if (el) el.innerHTML = val; };


      // Data is set via textContent (setText), so no need to escapeHTML
      setText("child-info-name", s.fullName);
      setText("child-info-stars", (s.stars || 0) + " ⭐");

      // --- Restored Detailed Fields ---
      const eduType = s.educationType === "azhari" ? "أزهري" : "عام";
      setText("profile-code", s.code || "---");
      setText("profile-national-id", s.nationalId || "---");
      setText("profile-student-phone", s.studentPhone || "---");
      setText("profile-parent-phone", s.parentPhone || "---");
      setText("profile-birth", s.birthDate || "-");
      setText("profile-edu", eduType);

      // Residency Badge
      const isResident = s.nationalId && s.nationalId.startsWith("1");
      const badgeHtml = isResident
        ? `<span class="bg-blue-500/10 text-blue-400 text-[9px] px-2 py-0.5 rounded border border-blue-500/20 font-bold">هوية</span>`
        : `<span class="bg-purple-500/10 text-purple-400 text-[9px] px-2 py-0.5 rounded border border-purple-500/20 font-bold">إقامة</span>`;
      setHTML("profile-residency-badge", badgeHtml);

      // Robust Halaqa & Teacher Fetch (Fixes "Missing Data" Issue)
      if (s.halaqaId) {
        setText("child-info-halaqa", "جاري التحميل...");
        db.collection("halaqat").doc(s.halaqaId).get().then((hDoc) => {
          if (hDoc.exists) {
            const hData = hDoc.data();
            // Data is set via textContent (setText), so no need to escapeHTML
            setText("child-info-halaqa", hData.name || "بدون اسم");
            setText("profile-teacher-name", hData.teacherName || "غير محدد");
          } else {
            setText("child-info-halaqa", "حلقة غير موجودة");
            setText("profile-teacher-name", "غير معروف");
          }
        }).catch((err) => {
          console.error("Halaqa fetch error:", err);
          setText("child-info-halaqa", "خطأ في التحميل");
        });
      } else {
        setText("child-info-halaqa", "غير مسند لحلقة");
        setText("profile-teacher-name", "غير مسند");
      }

      setHTML("child-mushaf-status", s.receivedMushaf
        ? '<span class="text-emerald-400 font-bold">📖 المصحف: تم الاستلام ✅</span>'
        : '<span class="text-slate-500">📖 المصحف: لم يستلم</span>');

      setHTML("child-plan-status", s.receivedPlan
        ? '<span class="text-blue-400 font-bold">📝 السجل: تم الاستلام ✅</span>'
        : '<span class="text-slate-500">📝 السجل: لم يستلم</span>');

      // ---------------------------------------------------------
      // 🔥 Adaptive Dashboard Logic: Qaida vs Sard
      // ---------------------------------------------------------
      const isQaida = (s.halaqaName && s.halaqaName.includes("نورانية")) ||
        (doc.data().halaqaName && doc.data().halaqaName.includes("نورانية")); // Fallback

      const sardSection = document.getElementById("parent-sard-section");
      const qaidaSection = document.getElementById("parent-qaida-section");

      if (isQaida) {
        // Hide Sard, Show Qaida
        if (sardSection) sardSection.classList.add("hidden");
        if (qaidaSection) {
          qaidaSection.classList.remove("hidden");
          renderParentQaidaGrid(s.currentLevel || 1);
          loadParentQaidaHistory(sid);
        }
      } else {
        // Show Sard, Hide Qaida
        if (sardSection) sardSection.classList.remove("hidden");
        if (qaidaSection) qaidaSection.classList.add("hidden");

        // Legacy Sard Logic
        const sardContainer = document.getElementById("sard-progress-container");
        if (sardContainer) {
          sardContainer.innerHTML = "";
          const parts = s.sard || [];
          const sardCountEl = document.getElementById("stat-sard-count");
          if (sardCountEl) sardCountEl.textContent = parts.length;

          for (let i = 1; i <= 30; i++) {
            const isDone = parts.includes(i);
            sardContainer.innerHTML += `<div class="aspect-square flex items-center justify-center rounded border text-[9px] font-bold ${isDone
              ? "bg-emerald-600 text-white border-emerald-500 shadow-sm"
              : "bg-slate-950 text-slate-700 border-slate-800"
              }">${i}</div>`;
          }
        }
        loadParentSardHistory(sid);
      }
    });
  activeListeners.push(unsubStudent);

  // ... (Daily Report & Store Logic remains same) ...
  // [Optimized: No changes needed to daily report if it just renders what's in progress/attendance]

  // 2. السجل اليومي + حساب نسبة الحضور
  const unsubHistory = db
    .collection("attendance")
    .where("studentId", "==", sid)
    .orderBy("date", "desc")
    .limit(30)
    .onSnapshot(async (attSnap) => {
      // ... (Existing logic to fetch progress docs) ...
      const list = document.getElementById("parent-report-list");
      if (!list) return;

      // حساب نسبة الحضور
      if (!attSnap.empty) {
        const total = attSnap.size;
        const present = attSnap.docs.filter(
          (d) => d.data().status === "present"
        ).length;
        const rate = Math.round((present / total) * 100);
        const rateEl = document.getElementById("stat-attendance-rate");
        if (rateEl) {
          rateEl.textContent = rate + "%";
          if (rate < 50) rateEl.className = "text-xl font-bold text-red-500";
          else if (rate < 80)
            rateEl.className = "text-xl font-bold text-yellow-400";
          else rateEl.className = "text-xl font-bold text-emerald-400";
        }
      }

      if (attSnap.empty) {
        document.getElementById("parent-report-empty")?.classList.remove("hidden");
        list.innerHTML = "";
      } else {
        document.getElementById("parent-report-empty")?.classList.add("hidden");

        const promises = attSnap.docs.map(async (doc) => {
          const att = doc.data();
          const rid = `${att.date}_${sid}`;
          const pDoc = await db.collection("progress").doc(rid).get();
          return { att: att, p: pDoc.exists ? pDoc.data() : {} };
        });

        const records = await Promise.all(promises);
        let finalHtml = "";

        records.forEach(({ att, p }) => {
          const isP = att.status === "present";
          const statusText = isP ? "حاضر" : att.status === "excused" ? "إذن" : "غائب";
          const statusColor = isP ? "text-emerald-400" : att.status === "excused" ? "text-yellow-400" : "text-red-400";
          const statusBg = isP ? "bg-emerald-500/10 border-emerald-500/20" : att.status === "excused" ? "bg-yellow-500/10 border-yellow-500/20" : "bg-red-500/10 border-red-500/20";

          // Check for Qaida Record
          if (p.isQaida) {
            const scores = p.scores || { input1: 0, input2: 0 };
            const totalScore = scores.input1 + scores.input2;
            const lessonName = p.texts?.lessonName || `درس ${p.currentLevel}`;
            const notes = p.texts?.notes || "";

            // New: From/To Badges
            const gridData = p.grid || {};
            const fromVal = gridData.doneFrom || "بداية";
            const toVal = gridData.doneTo || "نهاية";

            finalHtml += `
                 <div class="bg-slate-950 border border-slate-800 rounded-2xl p-4 mb-3 hover:border-emerald-500/30 transition-all shadow-sm group">
                    <div class="flex justify-between items-center mb-3 pb-2 border-b border-slate-800/50">
                        <div class="flex items-center gap-2">
                            <span class="text-xs text-white font-mono bg-slate-800 px-2 py-1 rounded">${att.date}</span>
                            ${p.hasStar ? '<span class="text-[10px] bg-yellow-500/10 text-yellow-400 px-2 py-0.5 rounded-full border border-yellow-500/20">⭐</span>' : ""}
                        </div>
                        <span class="text-[10px] font-bold text-emerald-400 bg-emerald-500/10 px-3 py-1 rounded-lg border border-emerald-500/20">حلقة نورانية</span>
                    </div>
                    
                    ${isP ? `
                    <div class="flex justify-between items-start mb-3">
                        <div>
                            <span class="text-xs font-bold text-white block mb-1">${lessonName}</span>
                            <div class="flex items-center gap-2">
                                <span class="bg-slate-800 text-[9px] text-slate-300 px-1.5 py-0.5 rounded border border-slate-700">من: ${fromVal}</span>
                                <span class="bg-slate-800 text-[9px] text-slate-300 px-1.5 py-0.5 rounded border border-slate-700">إلى: ${toVal}</span>
                            </div>
                        </div>
                        <div class="text-center">
                             <span class="block text-2xl font-black text-emerald-400 leading-none">${totalScore}<span class="text-[10px] text-slate-500">/12</span></span>
                             <span class="text-[8px] text-slate-500 font-bold">المجموع</span>
                        </div>
                    </div>
                    
                    ${notes ? `<div class="mt-2 text-[10px] text-slate-400 border-t border-slate-800 pt-2"><span class="text-blue-400 font-bold">✍️ ملاحظات:</span> ${Utils.escapeHTML(notes)}</div>` : ''}
                    ` : `<div class="text-center py-2 text-red-400 font-bold text-xs">${statusText}</div>`}
                 </div>
              `;
          } else {
            // ... (Existing Logic for General Halaqa) ...
            // 🔥🔥🔥 التصحيح الأمني: تعقيم الملاحظات والنصوص
            const safeNotes = p.notes ? Utils.escapeHTML(p.notes) : "";
            const safeLesson = p.nextLesson ? Utils.escapeHTML(p.nextLesson) : "";
            const safeRev = p.nextRevision
              ? Utils.escapeHTML(p.nextRevision)
              : "";
            const safeHw = p.nextHomework ? Utils.escapeHTML(p.nextHomework) : "";

            finalHtml += `
            <div class="bg-slate-950 border border-slate-800 rounded-2xl p-4 mb-3 hover:border-slate-700 transition-all shadow-sm">
                <div class="flex justify-between items-center mb-3 pb-2 border-b border-slate-800/50">
                    <div class="flex items-center gap-2">
                        <span class="text-xs text-white font-mono bg-slate-800 px-2 py-1 rounded">${att.date
              }</span>
                        ${p.hasStar
                ? '<span class="text-[10px] bg-yellow-500/10 text-yellow-400 px-2 py-0.5 rounded-full border border-yellow-500/20">⭐</span>'
                : ""
              }
                    </div>
                    <span class="text-[10px] font-bold ${statusColor} ${statusBg} px-3 py-1 rounded-lg border">${statusText}</span>
                </div>
                ${isP
                ? `
                <div class="grid grid-cols-4 gap-2 text-center mb-3">
                    <div class="bg-slate-900/50 p-2 rounded-lg border border-slate-800/50"><span class="block text-[9px] text-slate-500 mb-1">حفظ</span><span class="font-bold text-emerald-400 text-sm">${getScoreLabel(
                  p.lessonScore
                )}</span></div>
                    <div class="bg-slate-900/50 p-2 rounded-lg border border-slate-800/50"><span class="block text-[9px] text-slate-500 mb-1">مراجعة</span><span class="font-bold text-blue-400 text-sm">${getScoreLabel(
                  p.revisionScore
                )}</span></div>
                    <div class="bg-slate-900/50 p-2 rounded-lg border border-slate-800/50"><span class="block text-[9px] text-slate-500 mb-1">تلاوة</span><span class="font-bold text-purple-400 text-sm">${getScoreLabel(
                  p.tilawaScore
                )}</span></div>
                    <div class="bg-slate-900/50 p-2 rounded-lg border border-slate-800/50"><span class="block text-[9px] text-slate-500 mb-1">واجب</span><span class="font-bold text-amber-400 text-sm">${getScoreLabel(
                  p.homeworkScore
                )}</span></div>
                </div>
                <div class="space-y-2 text-[11px] bg-slate-900/30 p-3 rounded-xl border border-slate-800/30">
                    ${safeLesson
                  ? `<div class="flex"><span class="text-slate-500 w-20">الدرس القادم:</span><span class="text-white font-medium flex-1">${safeLesson}</span></div>`
                  : ""
                }
                    ${safeRev
                  ? `<div class="flex"><span class="text-slate-500 w-20">المراجعة:</span><span class="text-white font-medium flex-1">${safeRev}</span></div>`
                  : ""
                }
                    ${safeHw
                  ? `<div class="flex"><span class="text-amber-500/80 w-20 font-bold">الواجب القادم:</span><span class="text-amber-100 font-bold flex-1">${safeHw}</span></div>`
                  : ""
                }
                    ${safeNotes
                  ? `<div class="flex border-t border-slate-800/50 pt-2 mt-2"><span class="text-blue-400 w-20">ملاحظات:</span><span class="text-slate-300 flex-1 italic">"${safeNotes}"</span></div>`
                  : ""
                }
                </div>`
                : ""
              }
            </div>`;
          } // End Else
        }); // End ForEach
        list.innerHTML = finalHtml;
      }
    });

  activeListeners.push(unsubHistory);
  // ... (Store & Exams Logic) ...
}


// 🔥 Qaida Helper Functions
function renderParentQaidaGrid(currentLevel) {
  const gridContainer = document.getElementById("parent-qaida-grid");
  if (!gridContainer) return;
  gridContainer.innerHTML = "";
  for (let i = 1; i <= 17; i++) {
    let statusClass = "bg-slate-900/50 border-slate-800 text-slate-600 opacity-50";
    let icon = "";

    if (i < currentLevel) {
      statusClass = "bg-emerald-600 text-white border-emerald-500 shadow-sm";
      icon = "✅";
    } else if (i == currentLevel) {
      statusClass = "bg-amber-500 text-slate-900 border-amber-400 font-black animate-pulse shadow-md";
      icon = "📍";
    }

    gridContainer.innerHTML += `
            <div class="aspect-square ${statusClass} rounded-lg flex flex-col items-center justify-center text-[10px] font-bold border transition-all">
                ${icon ? `<span class="mb-0.5 text-[8px]">${icon}</span>` : ''}
                <span>${i}</span>
            </div>`;
  }
}

function loadParentQaidaHistory(sid) {
  const container = document.getElementById("parent-qaida-history");
  if (!container) return;
  db.collection("progress")
    .where("studentId", "==", sid)
    .where("isQaida", "==", true)
    .orderBy("date", "desc")
    .limit(20)
    .get()
    .then(snap => {
      if (snap.empty) {
        container.innerHTML = '<div class="text-center text-slate-500 text-[10px] py-4">لا يوجد تقييمات</div>';
        return;
      }
      container.innerHTML = "";
      snap.forEach(doc => {
        const d = doc.data();
        const scores = d.scores || { input1: 0, input2: 0 };
        const total = scores.input1 + scores.input2;
        const level = d.currentLevel || 1;

        // New: Squares
        const grid = d.grid || {};
        const f = grid.doneFrom || "بدء";
        const t = grid.doneTo || "نهاية";

        const color = total >= 11 ? "text-emerald-400" : (total >= 8 ? "text-blue-400" : "text-amber-400");

        container.innerHTML += `
            <div class="bg-slate-950/40 p-3 rounded-xl border border-white/5 flex flex-col gap-2">
                <div class="flex justify-between items-center">
                    <span class="text-[10px] font-bold text-white flex gap-1 items-center">
                        <span class="bg-slate-700 px-1.5 py-0.5 rounded text-white">درس ${level}</span>
                        <span class="opacity-50">${d.date}</span>
                    </span>
                    <span class="text-sm font-black ${color}">${total}/12</span>
                </div>
                 <div class="flex items-center gap-1 mt-1">
                    <span class="flex-1 bg-slate-900 border border-slate-700 rounded px-1 py-0.5 text-[9px] text-center text-slate-300">من: ${f}</span>
                    <span class="flex-1 bg-slate-900 border border-slate-700 rounded px-1 py-0.5 text-[9px] text-center text-slate-300">إلى: ${t}</span>
                 </div>
            </div>`;
      });
    });
}

function loadParentSardHistory(sid) {
  const container = document.getElementById("parent-sard-history");
  const unsubSard = db
    .collection("sard_history")
    .where("studentId", "==", sid)
    .orderBy("createdAt", "desc")
    .limit(10)
    .onSnapshot((snap) => {
      if (snap.empty) {
        container.innerHTML =
          '<div class="text-center text-slate-500 text-xs py-4">لا يوجد سجل سرد سابق</div>';
        return;
      }
      container.innerHTML = "";
      snap.forEach((doc) => {
        const d = doc.data();
        const isApproved = d.status === "approved";
        const borderColor = isApproved
          ? "border-slate-800"
          : "border-red-900/30";
        const statusIcon = isApproved ? "✅" : "❌";
        const dateStr = d.createdAt
          ? new Date(d.createdAt.seconds * 1000).toLocaleDateString("ar-EG")
          : d.date;

        // 🔥 تعقيم ملاحظات السرد
        const safeSardNotes = d.notes ? Utils.escapeHTML(d.notes) : "";

        container.innerHTML += `<div class="bg-slate-950/50 border ${borderColor} p-3 rounded-xl hover:bg-slate-950 transition-colors group"><div class="flex justify-between items-start mb-2"><span class="text-xs font-bold text-white flex items-center gap-1">${dateStr} <span class="text-[9px] opacity-70">${statusIcon}</span></span>${d.duration
          ? `<span class="text-[10px] bg-blue-500/10 text-blue-400 px-2 py-0.5 rounded border border-blue-500/20">⏱️ ${d.duration} د</span>`
          : ""
          }</div><div class="grid grid-cols-2 gap-2 text-[10px]"><div class="bg-slate-900 p-1.5 rounded border border-slate-800 text-center"><span class="text-slate-500 block">أخطاء</span><span class="text-red-400 font-bold">${d.mistakes || 0
          }</span></div><div class="bg-slate-900 p-1.5 rounded border border-slate-800 text-center"><span class="text-slate-500 block">ترددات</span><span class="text-yellow-400 font-bold">${d.hesitations || 0
          }</span></div></div>${safeSardNotes
            ? `<div class="mt-2 text-[10px] text-slate-400 border-t border-slate-800 pt-1">📝 ${safeSardNotes}</div>`
            : ""
          }</div>`;
      });
    });
  activeListeners.push(unsubSard);
}

function getScoreLabel(score) {
  if (score == 3) return "3 (ممتاز)";
  if (score == 2) return "2 (جيد جداً)";
  if (score == 1) return "1 (ضعيف)";
  return "0";
}

async function loadGeneralAnnouncement() {
  const data = await ReportService.getGeneralAnnouncement();
  if (data && data.isVisible && data.message) {
    const container = document.getElementById("general-announcement-container");
    const box = document.getElementById("general-announcement-box");
    const text = document.getElementById("general-announcement-text");
    if (container && box && text) {
      container.classList.remove("hidden");
      // 🔥 تعقيم التنويه العام (احتياطياً)
      text.textContent = data.message;
      const typeClass = data.type || "bg-blue-900/50 border-blue-500";
      box.className = `rounded-2xl p-4 border flex items-start sm:items-center gap-4 shadow-lg relative overflow-hidden ${typeClass}`;
    }
  }
}

// --- Unified Chat Logic ---

let activeChatTab = "ai";
let isChatOpen = false;
let chatUnsub = null;
let currentTeacherId = null;
let currentStudentId = null;

function toggleUnifiedChat() {
  const win = document.getElementById("unified-chat-window");
  isChatOpen = !isChatOpen;
  if (isChatOpen) {
    win.classList.remove("hidden");
    const aiList = document.getElementById("ai-messages-list");
    if (aiList) aiList.scrollTop = aiList.scrollHeight;
  } else {
    win.classList.add("hidden");
  }
}

// Teacher Chat Logic Removed



// AI Chat Logic (kept similar but updated IDs)
document.getElementById("ai-form").onsubmit = async (e) => {
  e.preventDefault();
  const input = document.getElementById("ai-user-input");
  const btn = document.getElementById("ai-send-btn");
  const msgList = document.getElementById("ai-messages-list");

  const text = input.value.trim();
  if (!text) return;

  // 1. User Msg
  appendMsg("user", text);
  input.value = "";
  btn.disabled = true;

  // 2. Typing
  const typing = appendMsg("ai", "جاري التفكير... ⏳");

  // 3. Context
  const userRole = "parent";
  const userName = document.getElementById("parent-welcome-name").textContent;

  // 4. Call Groq
  // Ensure GroqService is loaded in parent.html
  if (window.GroqService) {
    const response = await GroqService.ask(text, userRole, userName);
    typing.innerText = response;
  } else {
    typing.innerText = "عذراً، خدمة الذكاء الاصطناعي غير متوفرة حالياً.";
  }

  btn.disabled = false;
  msgList.scrollTop = msgList.scrollHeight;
};

function appendMsg(role, text) {
  const list = document.getElementById("ai-messages-list");
  const div = document.createElement("div");
  div.className =
    role === "user"
      ? "bg-emerald-600 text-white p-3 rounded-2xl rounded-bl-none text-[11px] self-end max-w-[85%] animate-fade-in"
      : "bg-slate-800 text-slate-200 p-3 rounded-2xl rounded-tr-none text-[11px] self-start max-w-[85%] animate-fade-in";
  div.innerText = text;
  list.appendChild(div);
  list.scrollTop = list.scrollHeight;
  return div;
}

document
  .getElementById("logout-btn")
  .addEventListener("click", () => AuthService.logout());
// --- 3. Leaderboard Logic (Mirrored from Student Page) ---
let currentLbTab = "stars";

window.switchLeaderboard = (type) => {
  currentLbTab = type;
  ["stars", "sard", "elite"].forEach((t) => {
    const btn = document.getElementById(`lb-tab-${t}`);
    if (btn) {
      if (t === type)
        btn.className = "px-3 py-1 text-[9px] rounded-lg font-black transition-all bg-slate-800 text-yellow-400 shadow scale-105";
      else
        btn.className = "px-3 py-1 text-[9px] rounded-lg font-black transition-all text-slate-500 hover:text-white";
    }
  });
  loadLeaderboard();
};

async function loadLeaderboard() {
  const list = document.getElementById("leaderboard-list");
  if (!list) return;

  list.innerHTML = `
    <div class="flex justify-center py-10">
        <div class="w-8 h-8 border-4 border-emerald-500/20 border-t-emerald-500 rounded-full animate-spin"></div>
    </div>`;

  try {
    let rankData = [];

    if (currentLbTab === "stars") {
      const snap = await db.collection("students").where("stars", ">", 0).orderBy("stars", "desc").limit(10).get();
      snap.forEach((doc) => {
        const s = doc.data();
        rankData.push({
          name: s.fullName,
          value: s.stars || 0,
          suffix: "⭐",
          color: "text-yellow-400",
          borderColor: "border-yellow-500/10",
          bgColor: "bg-yellow-500/5",
        });
      });
    } else if (currentLbTab === "sard") {
      const snap = await db.collection("students").get();
      let tempSard = [];
      snap.forEach((doc) => {
        const s = doc.data();
        const sardCount = s.sard && Array.isArray(s.sard) ? s.sard.length : 0;
        if (sardCount > 0) {
          tempSard.push({
            name: s.fullName,
            value: sardCount,
            suffix: "جزء",
            color: "text-emerald-400",
            borderColor: "border-emerald-500/10",
            bgColor: "bg-emerald-500/5",
          });
        }
      });
      tempSard.sort((a, b) => b.value - a.value);
      rankData = tempSard.slice(0, 10);
    } else if (currentLbTab === "elite") {
      const snap = await db.collection("students").where("stars", ">=", 5).get();
      let tempElite = [];
      snap.forEach((doc) => {
        const s = doc.data();
        const sardCount = s.sard && Array.isArray(s.sard) ? s.sard.length : 0;
        if (sardCount > 0) {
          tempElite.push({
            name: s.fullName,
            value: `${s.stars}⭐ + ${sardCount}📖`,
            suffix: "🏆",
            color: "text-purple-400",
            borderColor: "border-purple-500/20",
            bgColor: "bg-purple-500/10",
            weight: s.stars + sardCount * 10,
          });
        }
      });
      tempElite.sort((a, b) => b.weight - a.weight);
      rankData = tempElite.slice(0, 10);
    }

    list.innerHTML = "";
    if (rankData.length === 0) {
      let emptyMsg = "لا توجد بيانات مسجلة حالياً";
      list.innerHTML = `<div class="flex flex-col items-center justify-center py-10 opacity-50 animate-fade-in"><span class="text-4xl mb-2 grayscale">🍃</span><p class="text-[10px] font-bold text-slate-500">${emptyMsg}</p></div>`;
      return;
    }

    rankData.forEach((item, index) => {
      let rankBadge = `<span class="text-slate-500 font-mono font-bold w-6 text-center text-xs">#${index + 1}</span>`;
      if (index === 0) rankBadge = `<span class="text-lg w-6 text-center">🥇</span>`;
      if (index === 1) rankBadge = `<span class="text-lg w-6 text-center">🥈</span>`;
      if (index === 2) rankBadge = `<span class="text-lg w-6 text-center">🥉</span>`;

      const safeName = Utils.escapeHTML(item.name);
      list.innerHTML += `
        <div class="flex justify-between items-center p-2 bg-slate-950/40 border border-slate-800/60 rounded-xl mb-1.5 hover:bg-slate-900 hover:border-slate-700 transition-all group animate-fade-in">
            <div class="flex items-center gap-2 flex-1 overflow-hidden">
                ${rankBadge}
                <span class="text-slate-200 font-bold text-[10px] truncate group-hover:text-white transition-colors">${safeName}</span>
            </div>
            <div class="flex items-center gap-1 ${item.bgColor} px-2 py-0.5 rounded-lg border ${item.borderColor} shadow-sm">
                <span class="${item.color} font-mono text-[10px] font-bold whitespace-nowrap">${item.value}</span>
            </div>
        </div>`;
    });
  } catch (error) {
    console.error("Leaderboard Error:", error);
    list.innerHTML = '<div class="text-center text-red-400 text-[10px] py-4">⚠️ فشل التحميل</div>';
  }
}

// Initial Call
loadLeaderboard();
