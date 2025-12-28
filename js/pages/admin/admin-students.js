// js/pages/admin/admin-students.js

// ==========================================
//  1. عرض وتحميل الطلاب (نظام الحلقات المطوية)
// ==========================================

async function loadStudents() {
  const container = document.getElementById("student-list-container");
  if (!container) return;
  container.innerHTML =
    '<div class="text-center text-slate-500 py-4">جاري التحميل...</div>';
  allStudents = await AdminService.getAllStudents();
  renderStudentsByHalaqa(allStudents);
}

function renderStudentsByHalaqa(students) {
  const container = document.getElementById("student-list-container");
  if (!container) return;
  container.innerHTML = "";

  if (students.length === 0) {
    container.innerHTML =
      '<div class="text-center text-slate-500 py-6">لا يوجد طلاب مطابقين</div>';
    return;
  }

  const grouped = students.reduce((acc, s) => {
    const hName = s.halaqaName || "بدون حلقة";
    if (!acc[hName]) acc[hName] = [];
    acc[hName].push(s);
    return acc;
  }, {});

  Object.keys(grouped).forEach((hName, idx) => {
    const safeHalaqaName = hName.replace(/'/g, "\\'").replace(/"/g, "&quot;");

    // 🔥 التعديل هنا: إضافة class "hidden" لتكون القائمة مغلقة افتراضياً
    const groupDiv = document.createElement("div");
    groupDiv.className =
      "bg-slate-900/50 border border-slate-800 rounded-xl overflow-hidden mb-3";
    groupDiv.innerHTML = `
            <div class="w-full flex justify-between items-center p-4 bg-slate-900 hover:bg-slate-800 transition select-none border-b border-slate-800/50">
                <div class="flex items-center gap-3 cursor-pointer flex-1" onclick="toggleGroup('group-${idx}')">
                    <span class="bg-emerald-500/10 text-emerald-400 text-xs font-bold px-2 py-1 rounded-lg">${grouped[hName].length
      }</span>
                    <span class="font-bold text-slate-200 text-sm">${hName}</span>
                    <span id="icon-group-${idx}" class="text-slate-500 transition-transform transform duration-300 text-xs">▼</span>
                </div>
                <button type="button" onclick="openAdminQuickAttendance('${safeHalaqaName}')" class="bg-purple-600 hover:bg-purple-500 text-white text-[10px] px-3 py-1.5 rounded-lg font-bold shadow-lg flex items-center gap-1 transition-colors">
                    <span>📋</span> تحضير
                </button>
            </div>
            <div id="group-${idx}" class="group-content hidden p-3 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                ${grouped[hName].map((s) => renderStudentCardHTML(s)).join("")}
            </div>`;
    container.appendChild(groupDiv);
  });
}

function renderStudentCardHTML(s) {
  const isExpat = s.residency === "expat";

  // التحقق من اكتمال الملف (اسم، رقم قومي، تاريخ ميلاد، عنوان، وظيفة، هاتف)
  const isComplete = s.fullName && s.nationalId && s.birthDate && s.address && s.job && s.parentPhone;

  return `
    <div onclick="viewStudentProfile('${s.id}')" class="bg-slate-950 p-3 rounded-xl border ${isExpat ? "border-purple-500/30" : "border-slate-800"
    } hover:border-emerald-500/50 cursor-pointer group transition-all relative shadow-sm hover:shadow-md">
        <div class="flex justify-between items-start mb-2">
            <div>
                <h5 class="font-bold text-white text-sm group-hover:text-emerald-400 transition-colors flex items-center gap-1">
                    ${s.fullName}
                    ${isComplete ? '<span title="ملف مكتمل" class="text-[10px] text-emerald-500">✅</span>' : ''}
                </h5>
                <div class="flex items-center gap-1 mt-0.5">
                    <p class="text-[10px] text-slate-500 font-mono">${s.code}</p>
                    ${isExpat
      ? '<span title="مغترب" class="text-[8px] bg-purple-500/10 text-purple-300 px-1.5 py-0.5 rounded border border-purple-500/20">✈️ مغترب</span>'
      : '<span title="مقيم" class="text-[8px] bg-slate-800 text-slate-400 px-1.5 py-0.5 rounded border border-slate-700">🏠 مقيم</span>'
    }
                </div>
            </div>
            <span class="text-[9px] ${s.type === "reserve"
      ? "bg-amber-500/10 text-amber-500"
      : "bg-blue-500/10 text-blue-500"
    } px-2 py-0.5 rounded font-bold">
                ${s.type === "reserve" ? "احتياطي" : "أساسي"}
            </span>
        </div>
        <div class="flex gap-2 text-[10px] text-slate-400 items-center">
            ${s.receivedMushaf
      ? '<span title="استلم المصحف" class="text-emerald-400">📖</span>'
      : '<span class="opacity-30">📖</span>'
    }
            ${s.receivedPlan
      ? '<span title="استلم السجل" class="text-blue-400">📝</span>'
      : '<span class="opacity-30">📝</span>'
    }
            <span class="mr-auto text-slate-600 bg-slate-900 px-2 py-0.5 rounded border border-slate-800">${s.educationType === "azhari" ? "أزهري" : "عام"
    }</span>
        </div>
        <div class="absolute bottom-2 left-2 flex gap-1 transform translate-y-2 opacity-0 group-hover:translate-y-0 group-hover:opacity-100 transition-all duration-300" onclick="event.stopPropagation()">
            <button type="button" onclick="prepareEditStudent('${s.id
    }')" class="bg-blue-600 hover:bg-blue-500 text-white p-1.5 rounded-lg text-[10px] shadow-lg" title="تعديل">✏️</button>
            <button type="button" onclick="deleteUser('${s.id
    }', 'students')" class="bg-red-600 hover:bg-red-500 text-white p-1.5 rounded-lg text-[10px] shadow-lg" title="حذف">🗑️</button>
        </div>
    </div>`;
}

// دالة التبديل (الفتح والإغلاق)
window.toggleGroup = (id) => {
  const el = document.getElementById(id);
  const icon = document.getElementById(`icon-${id}`);
  el.classList.toggle("hidden");
  // تدوير الأيقونة عند الفتح
  if (el.classList.contains("hidden")) icon.style.transform = "rotate(0deg)";
  else icon.style.transform = "rotate(180deg)";
};

// ==========================================
//  2. بروفايل الطالب
// ==========================================

window.viewStudentProfile = async function (id) {
  const s = allStudents.find((x) => x.id === id);
  if (!s) return;

  const modal = document.getElementById("student-detail-modal");
  const content = document.getElementById("modal-content");

  document.querySelector(
    "#student-detail-modal h3"
  ).textContent = `\uD83D\uDC64 بيانات الطالب: ${s.fullName}`;
  modal.classList.remove("hidden");

  content.innerHTML =
    '<div class="flex flex-col items-center py-10 space-y-4"><div class="w-12 h-12 border-4 border-blue-500 border-t-transparent rounded-full animate-spin"></div><p class="text-slate-400">جاري جلب البيانات...</p></div>';

  try {
    const [attSnap, progSnap, examSnap, rewards] = await Promise.all([
      db.collection("attendance").where("studentId", "==", id).get(),
      db
        .collection("progress")
        .where("studentId", "==", id)
        .orderBy("date", "desc")
        .limit(1)
        .get(),
      db
        .collection("exams")
        .where("studentId", "==", id)
        .orderBy("createdAt", "desc")
        .limit(5)
        .get(),
      AdminService.getStudentRewards(id),
    ]);

    const atts = attSnap.docs.map((d) => d.data());
    let totalDays = atts.length;
    let presentDays = atts.filter((a) => a.status === "present").length;
    let attendanceRate = totalDays
      ? Math.round((presentDays / totalDays) * 100)
      : 0;

    let lastDate = new Date().toLocaleDateString("ar-EG");
    let lessonScore = "-",
      revScore = "-",
      tilawaScore = "-",
      hwScore = "-";
    let lastNote = "لا توجد ملاحظات جديدة.";

    if (!progSnap.empty) {
      const p = progSnap.docs[0].data();
      lastDate = p.date;
      lessonScore = getScoreLabel(p.lessonScore);
      revScore = getScoreLabel(p.revisionScore);
      tilawaScore = getScoreLabel(p.tilawaScore);
      hwScore = getScoreLabel(p.homeworkScore);
      if (p.notes && p.notes.trim() !== "") lastNote = p.notes;
    }

    let examListText = "لا يوجد اختبارات حديثة.";
    if (!examSnap.empty) {
      examListText = examSnap.docs
        .map((doc) => {
          const e = doc.data();
          return `\u25AA ${e.title}: (${e.score} درجة)`;
        })
        .join("\n");
    }

    const whatsappMessage = `
\uD83D\uDC4B *السلام عليكم ورحمة الله وبركاته*
السيد ولي أمر الطالب: *${s.fullName}*

يسعدنا في *دار بر الوالدين* إطلاعكم على تقرير المستوى:

\uD83D\uDCCA *الإحصائيات:*
\u2705 نسبة الحضور: *${attendanceRate}%*
\u2B50 الرصيد: *${s.stars || 0} نجمة*

\uD83D\uDCDD *تقرير حصة (${lastDate}):*
\uD83D\uDCD6 الحفظ: *${lessonScore}*
\uD83D\uDD04 المراجعة: *${revScore}*
\uD83D\uDDE3\uFE0F التلاوة: *${tilawaScore}*
\uD83C\uDFE0 الواجب: *${hwScore}*

\uD83C\uDFC6 *آخر الاختبارات:*
${examListText}

\uD83D\uDCAC *ملاحظات:*
_${lastNote}_

\uD83D\uDD17 التفاصيل عبر المنصة.
    `.trim();

    const typeBadge =
      s.type === "reserve"
        ? '<span class="bg-amber-500/10 text-amber-500 px-2 py-0.5 rounded border border-amber-500/20 text-[10px]">احتياطي</span>'
        : '<span class="bg-blue-500/10 text-blue-500 px-2 py-0.5 rounded border border-blue-500/20 text-[10px]">أساسي</span>';

    const residencyHtml =
      s.residency === "expat"
        ? '<span class="text-purple-400">✈️ مغترب</span>'
        : '<span class="text-slate-400">🏠 مقيم</span>';

    const mushafStatus = s.receivedMushaf
      ? '<span class="text-emerald-400 font-bold flex items-center gap-1">✅ تم الاستلام</span>'
      : '<span class="text-red-400 font-bold flex items-center gap-1">❌ لم يستلم</span>';

    const planStatus = s.receivedPlan
      ? '<span class="text-blue-400 font-bold flex items-center gap-1">✅ تم الاستلام</span>'
      : '<span class="text-red-400 font-bold flex items-center gap-1">❌ لم تستلم</span>';

    const birthDate = s.birthDate || "غير محدد";
    const joinDate = s.createdAt
      ? new Date(s.createdAt.seconds * 1000).toLocaleDateString("ar-EG")
      : "-";

    content.innerHTML = `
        <div class="space-y-4 animate-fade-in">
            <div class="flex justify-between items-start bg-slate-950 p-4 rounded-2xl border border-slate-800">
                <div class="w-full">
                    <h2 class="text-lg font-bold text-white mb-1 flex items-center gap-2">
                        ${s.fullName} ${typeBadge}
                    </h2>
                    <div class="flex items-center gap-3 text-xs text-slate-400">
                        <span class="font-mono bg-slate-900 px-2 py-0.5 rounded border border-slate-800">Code: ${s.code
      }</span>
                        ${residencyHtml}
                    </div>
                </div>
            </div>

            <div class="bg-slate-900/50 p-4 rounded-2xl border border-slate-800">
                <h4 class="text-xs font-bold text-slate-500 mb-3 border-b border-slate-800 pb-2">📋 البيانات الشخصية والدراسية</h4>
                <div class="grid grid-cols-2 gap-y-4 gap-x-2 text-sm">
                    <div><span class="block text-[10px] text-slate-500 mb-0.5">الحلقة والمعلم</span><span class="text-white font-medium">${s.halaqaName || "-"
      }</span></div>
                    <div><span class="block text-[10px] text-slate-500 mb-0.5">نوع التعليم</span><span class="text-white font-medium">${s.educationType === "azhari"
        ? "تعليم أزهري 🕌"
        : "تعليم عام 🏫"
      }</span></div>
                    <div><span class="block text-[10px] text-slate-500 mb-0.5">المرحلة الدراسية</span><span class="text-slate-300">${s.studyStage || "-"
      }</span></div>
                    <div><span class="block text-[10px] text-slate-500 mb-0.5">العمل / الكلية</span><span class="text-slate-300">${s.workPlace || s.job || "-"
      }</span></div>
                    <div><span class="block text-[10px] text-slate-500 mb-0.5">تاريخ الميلاد</span><span class="text-slate-300 font-mono">${birthDate}</span></div>
                    <div><span class="block text-[10px] text-slate-500 mb-0.5">تاريخ الانضمام</span><span class="text-slate-300 font-mono">${joinDate}</span></div>
                </div>
            </div>

            <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div class="bg-slate-900/50 p-3 rounded-xl border border-slate-800 space-y-2">
                    <div class="flex justify-between items-center border-b border-slate-800 pb-2 mb-2"><span class="text-xs text-slate-400">حالة التسليمات</span></div>
                    <div class="flex justify-between items-center text-xs"><span class="text-slate-400">📖 المصحف</span>${mushafStatus}</div>
                    <div class="flex justify-between items-center text-xs"><span class="text-slate-400">📝 السجل</span>${planStatus}</div>
                </div>
                <div class="bg-slate-900/50 p-3 rounded-xl border border-slate-800 space-y-2">
                    <div class="flex justify-between items-center border-b border-slate-800 pb-2 mb-2"><span class="text-xs text-slate-400">أرقام التواصل</span></div>
                    <div class="flex justify-between items-center text-xs"><span class="text-slate-400">📱 ولي الأمر</span><a href="tel:${s.parentPhone
      }" class="text-white hover:text-emerald-400 font-mono">${s.parentPhone || "-"
      }</a></div>
                    <div class="flex justify-between items-center text-xs"><span class="text-slate-400">📱 الطالب</span><a href="tel:${s.studentPhone
      }" class="text-white hover:text-emerald-400 font-mono">${s.studentPhone || "-"
      }</a></div>
                </div>
            </div>

            <div class="mt-4 pt-4 border-t border-slate-800 flex flex-col gap-2">
                <button onclick="openSmartWhatsApp('${s.parentPhone
      }', \`${whatsappMessage}\`)" class="w-full bg-green-600 hover:bg-green-500 text-white py-3 rounded-xl text-sm font-bold flex items-center justify-center gap-2 shadow-lg shadow-green-900/20 transition-all hover:scale-[1.02]">
                    <span>📱</span> إرسال تقرير المستوى (واتساب)
                </button>
                <div class="flex gap-2">
                    <button onclick="openChangePassword('${s.id}', '${s.fullName
      }')" class="flex-1 bg-amber-600/20 text-amber-400 hover:bg-amber-600 hover:text-white py-2.5 rounded-xl text-xs font-bold transition-colors border border-amber-600/30">تغيير الرمز 🔑</button>
                    
                    <button onclick="prepareEditStudent('${s.id
      }'); document.getElementById('student-detail-modal').classList.add('hidden')" class="flex-1 bg-blue-600/20 text-blue-400 hover:bg-blue-600 hover:text-white py-2.5 rounded-xl text-xs font-bold transition-colors border border-blue-600/30">تعديل</button>
                    <button onclick="exportSingleStudentReport('${s.id}', '${s.fullName
      }')" class="flex-1 bg-slate-800 text-slate-300 hover:text-white py-2.5 rounded-xl text-xs font-bold transition-colors border border-slate-700">إكسل</button>
                    <button onclick="deleteUser('${s.id
      }', 'students'); document.getElementById('student-detail-modal').classList.add('hidden')" class="bg-red-600/20 text-red-400 hover:bg-red-600 hover:text-white px-4 py-2.5 rounded-xl text-xs font-bold transition-colors border border-red-600/30">🗑️</button>
                </div>
            </div>
        </div>`;
  } catch (e) {
    console.error(e);
    content.innerHTML =
      '<div class="text-center text-red-500 py-10">حدث خطأ في جلب البيانات</div>';
  }
};

// ==========================================
//  3. أدوات مساعدة (واتساب، كلمة المرور، السرد)
// ==========================================

function getScoreLabel(score) {
  if (score == 3) return "ممتاز (3/3) 🥇";
  if (score == 2) return "جيد (2/3) 🥈";
  if (score == 1) return "ضعيف (1/3) 🥉";
  if (score == 0) return "لم يحفظ (0/3) ⚠️";
  return "-";
}

window.openSmartWhatsApp = (phone, message) => {
  if (!phone) return ui.toast("لا يوجد رقم هاتف مسجل لولي الأمر", "error");
  let p = phone.replace(/\D/g, "");
  if (p.startsWith("0")) p = "20" + p.substring(1);
  const url = `https://wa.me/${p}?text=${encodeURIComponent(message)}`;
  window.open(url, "_blank");
};

window.openChangePassword = (uid, name) => {
  const modal = document.getElementById("password-modal");
  if (modal) {
    modal.classList.remove("hidden");
    document.getElementById("pwd-user-name").textContent = name;
    document.getElementById("pwd-user-id").value = uid;
    const input = document.getElementById("new-user-password");
    input.value = "";
    input.focus();
  } else {
    console.error("لم يتم العثور على عنصر password-modal في HTML");
  }
};

window.closePasswordModal = () => {
  document.getElementById("password-modal").classList.add("hidden");
};

window.saveNewPassword = () => {
  const uid = document.getElementById("pwd-user-id").value;
  const newPass = document.getElementById("new-user-password").value;
  const API_URL = "https://dbwback2.vercel.app/api/reset-password";

  // 1. التحقق من صحة البيانات
  if (newPass.length < 6) {
    return ui.toast(
      "تنبيه",
      "كلمة المرور يجب أن تكون 6 أحرف على الأقل 🔒",
      "warning"
    );
  }

  // 2. طلب التأكيد بالنظام الجديد
  ui.confirm(
    "تغيير كلمة المرور 🔑",
    "هل أنت متأكد من تعيين كلمة المرور الجديدة لهذا المستخدم؟",
    async () => {
      // --- كود التنفيذ (داخل الـ Callback) ---

      const btn = document.querySelector(
        "#password-modal button[onclick='saveNewPassword()']"
      );
      let originalText = "";

      if (btn) {
        originalText = btn.innerHTML;
        btn.innerHTML = "⏳ جاري التغيير...";
        btn.disabled = true;
      }

      try {
        const response = await fetch(API_URL, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ uid: uid, newPassword: newPass }),
        });

        const result = await response.json();

        if (response.ok) {
          ui.toast("تم بنجاح", "✅ تم تغيير كلمة المرور بنجاح!", "success");
          closePasswordModal();
        } else {
          throw new Error(result.error || "فشل التغيير");
        }
      } catch (e) {
        console.error(e);
        ui.toast("خطأ", "❌ فشل التغيير: " + e.message, "error");
      } finally {
        // إعادة الزر لوضعه الطبيعي
        if (btn) {
          btn.innerHTML = originalText;
          btn.disabled = false;
        }
      }
    },
    null,
    "🔑" // أيقونة المفتاح
  );
};

window.adminToggleSard = async function (sid, partNum, newState) {
  try {
    const ref = db.collection("students").doc(sid);
    if (newState)
      await ref.update({
        sard: firebase.firestore.FieldValue.arrayUnion(partNum),
      });
    else
      await ref.update({
        sard: firebase.firestore.FieldValue.arrayRemove(partNum),
      });
    viewStudentReportDetails(
      sid,
      allStudents.find((x) => x.id === sid)?.fullName
    );
  } catch (e) {
    ui.toast("خطأ", "error");
  }
};

// ==========================================
//  4. نماذج الطلاب (Pop-up Modal Edit)
// ==========================================

// 🚀 هذا الجزء تم تعديله بالكامل ليعمل مع النافذة المنبثقة (Modal)
window.prepareEditStudent = async (id) => {
  const s = allStudents.find((x) => x.id === id);
  if (!s) return;

  // 1. ملء بيانات المودال بدلاً من الفورم الرئيسي
  document.getElementById("edit-student-id").value = id;
  document.getElementById("edit-student-name").value = s.fullName;
  document.getElementById("edit-student-code").value = s.code;
  document.getElementById("edit-student-national-id").value =
    s.nationalId || "";
  document.getElementById("edit-student-birth").value = s.birthDate || "";
  document.getElementById("edit-student-study").value = s.studyStage || "";
  document.getElementById("edit-student-work").value =
    s.workPlace || s.job || "";
  document.getElementById("edit-student-residency").value =
    s.residency || "resident";
  document.getElementById("edit-student-phone").value = s.studentPhone || "";
  document.getElementById("edit-student-education-type").value =
    s.educationType || "general";

  // تعبئة قائمة الحلقات في المودال
  const hSelect = document.getElementById("edit-student-halaqa");
  hSelect.innerHTML = document.getElementById("student-halaqa").innerHTML; // نسخ الخيارات من الفورم الرئيسي
  hSelect.value = s.halaqaId;

  // تعبئة قائمة أولياء الأمور في المودال
  const pSelect = document.getElementById("edit-student-parent");
  pSelect.innerHTML = document.getElementById("student-parent").innerHTML;
  pSelect.value = s.parentId || "";

  document.getElementById("edit-student-parent-phone").value =
    s.parentPhone || "";
  document.getElementById("edit-student-type").value = s.type;
  document.getElementById("edit-student-mushaf").checked = s.receivedMushaf;
  document.getElementById("edit-student-plan").checked = s.receivedPlan;

  // 2. إظهار المودال
  document.getElementById("student-detail-modal").classList.add("hidden"); // إغلاق التفاصيل إن وجدت
  document.getElementById("edit-student-modal").classList.remove("hidden"); // فتح التعديل
};

window.saveEditedStudent = async (e) => {
  e.preventDefault();

  // 1. جلب البيانات من الحقول
  const id = document.getElementById("edit-student-id").value;
  const name = document.getElementById("edit-student-name").value;
  const code = document.getElementById("edit-student-code").value;

  const nationalId = document.getElementById("edit-student-national-id").value;
  const birthDate = document.getElementById("edit-student-birth").value;
  const residency = document.getElementById("edit-student-residency").value;
  const halaqaId = document.getElementById("edit-student-halaqa").value; // الحلقة الجديدة
  const educationType = document.getElementById(
    "edit-student-education-type"
  ).value;
  const studyStage = document.getElementById("edit-student-study").value;
  const parentId = document.getElementById("edit-student-parent").value;
  const phone = document.getElementById("edit-student-phone").value;
  const parentPhone = document.getElementById(
    "edit-student-parent-phone"
  ).value;
  const type = document.getElementById("edit-student-type").value;
  const receivedMushaf = document.getElementById("edit-student-mushaf").checked;
  const receivedPlan = document.getElementById("edit-student-plan").checked;
  const workPlace = document.getElementById("edit-student-work").value;

  // جلب النصوص للقوائم
  const halaqaText =
    document.getElementById("edit-student-halaqa").options[
      document.getElementById("edit-student-halaqa").selectedIndex
    ]?.text || "";
  const parentText =
    document.getElementById("edit-student-parent").options[
      document.getElementById("edit-student-parent").selectedIndex
    ]?.text || "";

  const btn = document.getElementById("btn-update-student");
  let originalText = "";
  if (btn) {
    originalText = btn.innerHTML;
    btn.innerHTML = "⏳ جاري المعالجة والحفظ...";
    btn.disabled = true;
  }

  try {
    // 🔥 خطوة جديدة 1: جلب البيانات القديمة قبل التحديث للمقارنة
    const oldDoc = await db.collection("students").doc(id).get();
    const oldData = oldDoc.data();

    // 🔥 خطوة جديدة 2: التحقق هل تغيرت الحلقة؟ وتسجيل النقل
    if (oldData && oldData.halaqaId !== halaqaId) {
      // ننتظر تسجيل السجل لكن لا نوقف العملية إذا فشل السجل فقط
      logStudentTransfer(id, name, oldData.halaqaId, halaqaId).catch((err) =>
        console.error("فشل تسجيل السجل", err)
      );
    }

    // 3. تحديث قاعدة البيانات (Firestore) - البيانات الظاهرة
    await db.collection("students").doc(id).update({
      fullName: name,
      code: code,
      nationalId: nationalId,
      birthDate: birthDate,
      residency: residency,
      halaqaId: halaqaId,
      halaqaName: halaqaText,
      educationType: educationType,
      studyStage: studyStage,
      parentId: parentId,
      parentName: parentText,
      studentPhone: phone,
      parentPhone: parentPhone,
      type: type,
      receivedMushaf: receivedMushaf,
      receivedPlan: receivedPlan,
      workPlace: workPlace,
      searchKey: name.toLowerCase(),
      updatedAt: firebase.firestore.FieldValue.serverTimestamp(),
    });

    // 4. استدعاء الباك اند لتحديث الإيميل (Login)
    // نفترض أن الدومين هو @bar-parents.com
    // ملاحظة: إذا لم يتغير الكود، قد لا تحتاج لاستدعاء الـ API، لكن تركه لا يضر
    const newEmail = `${code}@bar-parents.com`;
    const API_URL = "https://dbwback2.vercel.app/api/update-email";

    // نجعل الـ API call عملية جانبية لا توقف التطبيق إذا تأخرت قليلاً
    fetch(API_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ uid: id, newEmail: newEmail }),
    })
      .then((res) => res.json())
      .then((result) => {
        if (!result.success && result.error) {
          console.warn("Auth Update Warning:", result);
        }
      })
      .catch((err) => console.error("Auth API Error:", err));

    ui.toast("تم التحديث بنجاح ✅", "success");

    // إغلاق وتحديث
    document.getElementById("edit-student-modal").classList.add("hidden");
    loadStudents();
  } catch (error) {
    console.error("Error updating student:", error);
    ui.toast("حدث خطأ أثناء التحديث", "error");
  } finally {
    if (btn) {
      btn.innerHTML = originalText;
      btn.disabled = false;
    }
  }
};

// 🆕 هذا النموذج خاص بالإضافة الجديدة فقط (أعلى الصفحة)
document.addEventListener("DOMContentLoaded", () => {
  const studentForm = document.getElementById("student-form");
  if (studentForm) {
    studentForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      const h = document.getElementById("student-halaqa");
      const data = {
        fullName: document.getElementById("student-name").value,
        code: document.getElementById("student-code").value,
        birthDate: document.getElementById("student-birth").value,
        studyStage: document.getElementById("student-study").value,
        workPlace: document.getElementById("student-work").value,
        residency: document.getElementById("student-residency").value,
        studentPhone: document.getElementById("student-phone").value,
        educationType: document.getElementById("student-education-type").value,
        halaqaId: h.value,
        halaqaName: h.options[h.selectedIndex].text,
        parentId: document.getElementById("student-parent").value,
        parentPhone: document.getElementById("student-parent-phone").value,
        type: document.getElementById("student-type").value,
        receivedMushaf: document.getElementById("student-mushaf").checked,
        receivedPlan: document.getElementById("student-plan").checked,
      };

      const btn = document.getElementById("btn-save-student");
      const originalText = btn.textContent;
      btn.disabled = true;
      btn.textContent = "جاري الحفظ...";

      try {
        await AdminService.createStudent(data);
        ui.toast("تمت إضافة الطالب الجديد بنجاح ✅", "success");
        studentForm.reset();
        loadStudents();
        loadStats();
      } catch (error) {
        console.error("❌ حدث خطأ أثناء الحفظ:", error);
        ui.toast("⚠️ خطأ: " + error.message);
      } finally {
        btn.disabled = false;
        btn.textContent = originalText;
      }
    });
  }
});

// دالة مسح النموذج (لم تعد ضرورية للتعديل لكن مفيدة للإضافة)
window.resetStudentForm = () => {
  document.getElementById("student-form").reset();
  // إخفاء زر الإلغاء إن وجد
  const cancelBtn = document.getElementById("btn-cancel-student");
  if (cancelBtn) cancelBtn.classList.add("hidden");
};

window.printAllStudentCards = async () => {
  const container = document.getElementById("print-cards-container");
  if (!container) return;

  if (!allStudents || allStudents.length === 0) {
    ui.toast("تنبيه", "لا يوجد طلاب في القائمة للطباعة 🖨️", "warning");
    return;
  }

  // 1. طلب التأكيد
  ui.confirm(
    "طباعة البطاقات 🖨️",
    `سيتم تجهيز وطباعة بطاقات لـ ${allStudents.length} طالب. هل تريد المتابعة؟`,
    () => {
      ui.toast("جاري التجهيز...", "يتم الآن إعداد البطاقات للطباعة ⏳", "info");

      container.innerHTML = "";
      const academicYear = "1447 هـ - 2026 م";
      const logoUrl = "img/logo.png";
      const logoUrl1 = "img/logo1.png";

      const style = document.createElement("style");
      style.innerHTML = `
        /* استدعاء خط النسخ (Amiri) */
        @import url('https://fonts.googleapis.com/css2?family=Amiri:wght@400;700&display=swap');

        @page { size: A5; margin: 0 !important; }
        @media print {
            html, body { margin: 0 !important; padding: 0 !important; -webkit-print-color-adjust: exact; font-family: 'Cairo', sans-serif; }
            .empty-page-start { page-break-after: always; height: 1px; width: 100%; background: white; }
            
            .a5-card-wrapper {
                width: 147mm; height: 208mm;
                page-break-after: always; page-break-inside: avoid !important;
                overflow: hidden; background: white; margin: 0 auto;
                position: relative; border: 1px solid #eee;
            }

            /* تنسيق صف البيانات */
            .info-row {
                display: flex;
                align-items: flex-end;
                margin-bottom: 15px;
                width: 100%;
            }
            .info-label {
                font-weight: 800;
                color: #064e3b;
                font-size: 15pt;
                min-width: 95px;
                padding-left: 10px;
                font-family: 'Cairo', sans-serif; /* العناوين تبقى بالكايور */
            }
            .info-value-container {
                flex: 1;
                border-bottom: 2px dotted #10b981;
                text-align: center;
                padding-bottom: 2px;
            }
            .info-value {
                font-weight: 700;
                color: #065f46;
                font-size: 19pt; /* تكبير الخط قليلاً ليناسب النسخ */
                line-height: 1;
                font-family: 'Amiri', serif; /* 🔥 هنا تم تطبيق خط النسخ */
            }
            
            .outer-frame {
                border: 4px double #047857;
                border-radius: 15px;
                height: 100%;
                padding: 5px;
            }
            .inner-frame {
                border: 1px solid #10b981;
                border-radius: 10px;
                height: 100%;
                padding: 15px;
                display: flex;
                flex-direction: column;
                justify-content: flex-start; 
                gap: 10px; 
                position: relative;
            }
        }
      `;
      container.appendChild(style);

      const emptyPage = document.createElement("div");
      emptyPage.className = "empty-page-start";
      container.appendChild(emptyPage);

      // ترتيب الطلاب حسب الحلقة
      const sortedStudents = [...allStudents].sort((a, b) =>
        (a.halaqaName || "").localeCompare(b.halaqaName || "")
      );

      sortedStudents.forEach((s) => {
        const card = document.createElement("div");
        card.className = "a5-card-wrapper p-2";

        card.innerHTML = `
            <div class="outer-frame">
                <div class="inner-frame">
                    
                    <div class="absolute inset-0 opacity-5 pointer-events-none" 
                            style="background-image: url('https://www.transparenttextures.com/patterns/arabesque.png'); z-index: 0;">
                    </div>

                    <div class="relative z-10 flex flex-col h-full" dir="rtl">
                        
                        <div class="flex justify-between items-center h-32 mb-1">
                            <div class="w-36 h-36 -mr-6 flex items-center justify-center z-20">
                                <img src="${logoUrl}" class="w-full h-full object-contain" onerror="this.style.display='none'">
                            </div>
                            
                            <div class="text-center pt-2 flex-1">
                                <h2 class="text-6xl font-extrabold text-emerald-800 leading-none mb-1" style="font-family: serif;">سجل</h2>
                            </div>
                            
                            <div class="w-36 h-36 -ml-6 flex items-center justify-center z-20">
                                <img src="${logoUrl1}" class="w-full h-full object-contain" onerror="this.style.display='none'">
                            </div>
                        </div>

                        <div class="text-center -mt-6 mb-4">
                            <h1 class="text-5xl font-black text-emerald-700 whitespace-nowrap" style="font-family: serif;">تَعَاهَدُوا القُرآن</h1>
                        </div>

                        <div class="text-center mb-6">
                            <div class="inline-block border-y-2 border-red-200 bg-red-50/80 text-red-700 px-4 py-1.5 font-bold text-lg shadow-sm w-full">
                                لمتابعة ورصد الأداء القرآني وضبط المستوى
                            </div>
                        </div>

                        <div class="flex-1 px-2 flex flex-col justify-center">
                            
                            <div class="info-row">
                                <div class="info-label">الاســـــــم :</div>
                                <div class="info-value-container">
                                    <span class="info-value">${s.fullName
          }</span>
                                </div>
                            </div>

                            <div class="info-row">
                                <div class="info-label">الحلـقـــــة :</div>
                                <div class="info-value-container">
                                    <span class="info-value">${s.halaqaName || "---"
          }</span>
                                </div>
                            </div>

                            <div class="flex gap-4 mb-2">
                                <div class="info-row flex-1">
                                    <div class="info-label" style="min-width: 60px;">رقم العضوية :</div>
                                    <div class="info-value-container">
                                        <span class="info-value font-mono tracking-widest" style="font-family: 'Cairo', sans-serif;">${s.code
          }</span>
                                    </div>
                                </div>
                            </div>

                            <div class="info-row">
                                <div class="info-label" style="min-width: 130px; font-size: 14pt;">العام الدراسي :</div>
                                <div class="info-value-container">
                                    <span class="info-value" style="font-family: 'Cairo', sans-serif;">${academicYear}</span>
                                </div>
                            </div>

                        </div>

                        <div class="mt-4 pt-4 border-t-2 border-emerald-100">
                            <div class="flex justify-between items-end">
                                
                                <div class="text-center w-1/4">
                                    <div class="bg-white border-2 border-emerald-500 p-1 rounded-lg inline-block shadow-sm">
                                        <div id="qr-login-${s.id}"></div>
                                    </div>
                                    <p class="text-[10px] font-bold text-emerald-800 mt-1">📱 دخول التطبيق</p>
                                </div>

                                <div class="text-center w-2/4 pb-2">
                                    <p class="text-sm font-bold text-emerald-600 mb-2 border-b border-emerald-200 inline-block px-4">الإشراف العام</p>
                                    
                                    <p class="text-xl font-black text-emerald-900 font-serif whitespace-nowrap" style="font-family: 'Amiri', serif;">الشيخ/ محمد يسري آل كيوان</p>
                                    
                                    <p class="text-[16px] text-emerald-700 mt-0.5 font-serif opacity-90" style="font-family: 'Amiri', serif;">غفر اللّٰهُ له ولوالديه</p>
                                </div>

                                <div class="text-center w-1/4">
                                    <div class="bg-white border-2 border-emerald-900 p-1 rounded-lg inline-block shadow-sm">
                                        <div id="qr-attend-${s.id}"></div>
                                    </div>
                                    <p class="text-[10px] font-bold text-emerald-800 mt-1">📋 كود التحضير</p>
                                </div>

                            </div>
                        </div>

                    </div>
                </div>
            </div>
        `;

        container.appendChild(card);

        // توليد QR Codes
        const loginData = `${s.code}:::dbw2025`;
        new QRCode(document.getElementById(`qr-login-${s.id}`), {
          text: loginData,
          width: 80,
          height: 80,
          colorDark: "#047857",
          colorLight: "#ffffff",
          correctLevel: QRCode.CorrectLevel.L,
        });

        new QRCode(document.getElementById(`qr-attend-${s.id}`), {
          text: s.id,
          width: 80,
          height: 80,
          colorDark: "#000000",
          colorLight: "#ffffff",
          correctLevel: QRCode.CorrectLevel.L,
        });
      });

      // تأخير بسيط لضمان تحميل الصور والخطوط
      setTimeout(() => {
        window.print();
      }, 1500);
    },
    null,
    "🖨️"
  );
};

window.printIntroPage = () => {
  const container = document.getElementById("print-cards-container");
  if (!container) return;

  container.innerHTML = "";

  const logoUrl = "img/logo.png";
  const logoUrl1 = "img/logo1.png";

  const style = document.createElement("style");
  style.innerHTML = `
    @import url('https://fonts.googleapis.com/css2?family=Amiri:ital,wght@0,400;0,700;1,400&family=Cairo:wght@400;600;800&display=swap');
    
    @page { size: A5; margin: 0; }
    @media print {
        body { -webkit-print-color-adjust: exact; print-color-adjust: exact; margin: 0; padding: 0; background: white; }
        
        /* كلاس الصفحة الفارغة */
        .blank-start-page {
            width: 147mm;
            height: 208mm;
            page-break-after: always; /* يجبر الطابعة على الانتقال للصفحة التالية */
            background: white;
        }

        .page-container {
            width: 147mm;
            height: 208mm;
            padding: 5mm;
            margin: 0 auto;
            background-color: white;
            position: relative;
            overflow: hidden;
            box-sizing: border-box;
            page-break-inside: avoid;
        }
        
        .border-frame {
            border: 3px double #047857;
            border-radius: 12px;
            height: 100%;
            padding: 10px;
            position: relative;
            background: linear-gradient(to bottom, #ffffff, #f0fdf4);
            display: flex;
            flex-direction: column;
        }

        .header-section {
            display: flex;
            justify-content: space-between;
            align-items: center;
            margin-bottom: 10px;
            border-bottom: 1px solid #d1fae5;
            padding-bottom: 5px;
        }

        .header-logo {
            width: 110px;
            height: 110px;
            object-fit: contain;
        }

        .title-main {
            font-family: 'Amiri', serif;
            color: #064e3b;
            text-align: center;
            flex: 1;
        }

        .content-body {
            font-family: 'Cairo', sans-serif;
            text-align: right;
            direction: rtl;
            line-height: 1.4;
            color: #1f2937;
            font-size: 9pt;
            flex: 1;
        }

        .basmala {
            text-align: center;
            font-family: 'Amiri', serif;
            font-size: 14pt;
            color: #059669;
            margin-bottom: 8px;
        }

        .hadith-box {
            background-color: #ecfdf5;
            border: 1px solid #10b981;
            border-radius: 10px;
            padding: 8px;
            margin: 10px 0;
            text-align: center;
            position: relative;
        }
        .hadith-icon {
            position: absolute;
            top: -12px;
            left: 50%;
            transform: translateX(-50%);
            background: #fff;
            padding: 0 5px;
            color: #059669;
            font-size: 16px;
        }
        .hadith-text {
            font-family: 'Amiri', serif;
            font-size: 12pt;
            font-weight: bold;
            color: #065f46;
            line-height: 1.6;
        }

        .vocab-list {
            margin: 10px 0;
            display: flex;
            flex-direction: column;
            gap: 5px;
        }
        .vocab-item {
            background: white;
            border-right: 3px solid #d97706;
            padding: 4px 8px;
            border-radius: 4px;
            box-shadow: 0 1px 2px rgba(0,0,0,0.05);
            font-size: 8pt;
        }
        .vocab-word {
            color: #b45309;
            font-weight: 800;
            font-family: 'Amiri', serif;
            font-size: 10pt;
            margin-left: 5px;
        }

        .explanation-box {
            margin-top: 10px;
            padding: 8px;
            border-top: 1px dashed #10b981;
            font-size: 8.5pt;
        }
        
        .footer-note {
            text-align: center;
            font-size: 7pt;
            color: #6b7280;
            margin-top: auto;
            padding-top: 5px;
        }
    }
  `;
  container.appendChild(style);

  // 1. إضافة الصفحة الفارغة أولاً
  const blankPage = document.createElement("div");
  blankPage.className = "blank-start-page";
  blankPage.innerHTML = "&nbsp;"; // محتوى مخفي لضمان حجز المكان
  container.appendChild(blankPage);

  // 2. إضافة صفحة التصميم (ستكون الصفحة رقم 2)
  const contentPage = document.createElement("div");
  contentPage.className = "page-container";
  contentPage.innerHTML = `
        <div class="border-frame">
            
            <div style="position: absolute; inset: 0; opacity: 0.04; background-image: url('https://www.transparenttextures.com/patterns/arabesque.png'); pointer-events: none;"></div>

            <div class="header-section">
                <img src="${logoUrl}" class="header-logo">
                <div class="title-main">
                    <h1 style="font-size: 20pt; font-weight: 900; margin: 0; line-height: 1;">دار بر الوالدين</h1>
                    <p style="font-size: 10pt; color: #059669; margin: 2px 0;">لتحفيظ القرآن الكريم وتجويده</p>
                </div>
                <img src="${logoUrl1}" class="header-logo">
            </div>

            <div class="content-body">
                
                <div class="basmala">بسم الله الرحمن الرحيم</div>
                
                <p style="text-align: center; font-weight: 600; margin-bottom: 8px; font-size: 9pt;">
                    ٱلۡحَمۡدُ لِلَّهِ، وَٱلصَّلَاةُ وَٱلسَّلَامُ عَلَىٰ رَسُولِ ٱللَّهِ، وَعَلَىٰ آلِهِ وَصَحۡبِهِ وَمَنۡ وَالَاهُ، أَمَّا بَعۡدُ:
                </p>

                <p style="margin-bottom: 5px;">
                    بين أيديكم الآن سجل: <span style="color: #059669; font-weight: bold; font-family: 'Amiri'; font-size: 11pt;">تَعَاهَدُوا القُرْآنَ</span>؛ لمتابعة حفظ ومراجعة القرآن الكريم.
                    وسمّيناها بهذا الاسم لقولـه ﷺ:
                </p>

                <div class="hadith-box">
                    <div class="hadith-icon">۞</div>
                    <div class="hadith-text">
                        «تَعَاهَدُوا القُرْآنَ، فَوَالَّذِي نَفْسِي بِيَدِهِ، لَهُوَ أَشَدُّ تَفَصِّيًا مِنَ الإِبِلِ فِي عُقُلِهَا»
                        <br>
                        <span style="font-size: 8pt; font-weight: normal; color: #666;">(البخاري 5033)</span>
                    </div>
                    <div style="margin-top: 5px; font-size: 8pt; color: #444;">
                       ولفظ مسلم: «تَعَاهَدُوا هَذَا القُرْآنَ، فَوَالَّذِي نَفْسُ مُحَمَّدٍ بِيَدِهِ، لَهُوَ أَشَدُّ تَفَلُّتًا مِنَ الإِبِلِ فِي عُقُلِهَا»
                    </div>
                </div>

                <h3 style="color: #064e3b; border-bottom: 1px solid #f59e0b; display: inline-block; padding-bottom: 2px; margin-bottom: 5px; font-size: 10pt;">📖 معاني المفردات:</h3>
                
                <div class="vocab-list">
                    <div class="vocab-item">
                        <span class="vocab-word">"تَعَاهَدُوا القُرْآنَ":</span> واظبوا عليه بالتلاوة والحفظ، وداوموا على تكراره ودَرْسِه؛ كَيْلا يُنسى.
                    </div>
                    <div class="vocab-item">
                        <span class="vocab-word">"لَهُوَ":</span> أي القرآن. <span class="vocab-word" style="margin-right:10px">"أَشَدُّ تَفَصِّيًا":</span> أي: ذهابًا وانفلاتًا.
                    </div>
                    <div class="vocab-item">
                        <span class="vocab-word">"أَشَدُّ تَفَلُّتًا":</span> أي: أسرع انصرافًا عن الذاكرة.
                    </div>
                    <div class="vocab-item">
                        <span class="vocab-word">"عُقُلِهَا":</span> جمع عِقال، وهو ما يُربط به البعير.
                    </div>
                </div>

                <div class="explanation-box">
                    <p style="text-align: justify; margin-bottom:5px;">
                        شبَّه النبي ﷺ تفلت القرآن بتفلت الإبل من عُقُلِها، وهو تشبيهٌ مُنتزَعٌ من الواقع المُشاهَد عندهم في الجزيرة العربية، والتشبيه يُجَسِّدُ المعاني، ويبرزها في صورٍ محسوسة حتى تتضح غاية الإيضاح.
                    </p>
                    
                    <p style="margin-top: 5px; font-weight: bold; color: #064e3b;"> والمعنى العام للحديث:</p>
                    <p style="text-align: justify;">
                        أن الإنسان إذا لم يُداوِم على مُراجعة القرآن، فإنه يَنفلِتُ من صدره، كما تَهرُبُ الإبلُ إذا فُكَّ وِثاقُها، وهي أسرعُ الحيواناتِ نُفورًا.
                    </p>
                    
                    <div style="background: #fef3c7; padding: 5px; border-radius: 6px; margin-top: 8px; text-align: center; border: 1px solid #fbbf24;">
                        <span style="font-weight: bold; color: #92400e;">💡 خلاصة:</span> 
                        فالقرآن هو نعمة من أجلِّ النِّعَم، والنِّعمة تستدعي المحافظة عليها؛ باستذكارها وتركِ التَّغافل عنها.
                    </div>
                </div>

            </div>

            <div class="footer-note">
                 دار بر الوالدين 
            </div>

        </div>
  `;
  container.appendChild(contentPage);

  setTimeout(() => {
    window.print();
  }, 1000);
};

window.printWeeklyPlan = () => {
  const container = document.getElementById("print-cards-container");
  if (!container) return;

  container.innerHTML = "";

  const logoUrl = "img/logo.png";
  const logoUrl1 = "img/logo1.png";

  const style = document.createElement("style");
  style.innerHTML = `
    @import url('https://fonts.googleapis.com/css2?family=Cairo:wght@400;500;600;700;800&display=swap');
    
    @page { size: A4; margin: 0; }
    
    @media print {
        body { margin: 0; padding: 0; background: white; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
        
        .blank-start-page { width: 210mm; height: 297mm; page-break-after: always; }

        .a4-sheet {
            width: 210mm;
            height: 296mm;
            margin: 0 auto;
            background: white;
            position: relative;
            display: flex;
            flex-direction: column;
            justify-content: space-between;
            padding: 5mm; 
            box-sizing: border-box;
            overflow: hidden;
        }

        .cut-line {
            width: 100%;
            border-bottom: 1px dashed #bbb;
            position: absolute;
            top: 50%;
            left: 0;
            z-index: 10;
        }
        .cut-icon {
            position: absolute;
            top: 50%;
            left: 50%;
            transform: translate(-50%, -50%);
            background: white;
            padding: 0 8px;
            color: #555;
            font-size: 10pt;
            border: 1px solid #ddd;
            border-radius: 10px;
        }

        .half-page {
            height: 49.5%;
            width: 100%;
            display: flex;
            flex-direction: column;
            font-family: 'Cairo', sans-serif;
            direction: rtl;
            border: 2px solid #064e3b;
            border-radius: 10px;
            padding: 5px;
            box-sizing: border-box;
        }

        /* الهيدر */
        .header {
            display: flex;
            justify-content: space-between;
            align-items: center;
            border-bottom: 2px solid #064e3b;
            padding-bottom: 5px;
            margin-bottom: 5px;
            height: 40px;
        }
        .logo { width: 40px; height: 40px; object-fit: contain; }
        .header-center { text-align: center; line-height: 1; }
        .title { font-size: 14pt; font-weight: 800; color: #064e3b; margin: 0; }
        .subtitle { font-size: 8pt; color: #059669; font-weight: bold; margin: 0; }
        .plan-title { 
            background: #064e3b; color: white; 
            font-size: 8pt; padding: 1px 8px; 
            border-radius: 4px; display: inline-block; margin-top: 2px;
        }

        /* الجدول الرئيسي */
        .main-table {
            width: 100%;
            border-collapse: collapse;
            flex: 1;
            font-size: 9pt;
        }
        .main-table th {
            background-color: #064e3b;
            color: white;
            border: 1px solid #000;
            padding: 4px;
            font-weight: bold;
            font-size: 9pt;
            text-align: center;
            height: 25px;
        }
        .main-table td {
            border: 1px solid #000;
            vertical-align: top;
            padding: 5px;
            height: 30%; /* تقسيم الارتفاع بالتساوي */
        }

        /* عمود اليوم */
        .day-col {
            background-color: #f0fdf4;
            text-align: center;
            vertical-align: middle !important;
            width: 50px;
        }
        .day-name { font-size: 12pt; font-weight: 900; color: #000; display: block; margin-bottom: 8px; }
        .date-placeholder { font-size: 8pt; color: #555; font-family: monospace; font-weight: bold; }

        /* تنسيق المحتوى الداخلي للخلية */
        .content-cell {
            display: flex;
            flex-direction: column;
            justify-content: space-between; /* هذا يجعل العناصر تبتعد عن بعضها لأقصى حد */
            height: 100%;
            min-height: 110px; /* ضمان ارتفاع أدنى */
        }

        /* منطقة الكتابة (من / إلى) */
        .writing-area {
            display: flex;
            flex-direction: column;
            gap: 15px; /* مسافة كبيرة بين سطر من وسطر إلى */
            padding-top: 5px;
        }
        
        .input-group {
            display: flex;
            align-items: flex-end;
            width: 100%;
        }
        
        .input-label {
            font-size: 9pt;
            font-weight: bold;
            color: #000;
            white-space: nowrap;
            margin-left: 5px;
            width: 20px;
        }
        
        .input-line {
            flex: 1;
            border-bottom: 1.5px dotted #000;
            height: 18px;
        }

        /* صندوق التقييم في الأسفل */
        .rating-box {
            display: flex;
            justify-content: space-between;
            padding-top: 8px;
            border-top: 1px solid #ddd;
            margin-top: auto; /* يدفع الصندوق للأسفل تماماً */
        }
        .rate-item {
            display: flex;
            flex-direction: column;
            align-items: center;
            font-size: 7pt;
            font-weight: bold;
            color: #000;
            flex: 1;
        }
        .square {
            width: 12px; height: 12px;
            border: 1px solid #000;
            display: inline-block;
            background: white;
            margin-bottom: 3px;
            border-radius: 2px;
        }

        /* الملاحظات */
        .notes-cell {
            display: flex;
            flex-direction: column;
            justify-content: space-between;
            height: 100%;
            padding: 2px;
        }
        .note-row {
            display: flex;
            align-items: flex-end;
            margin-bottom: 8px;
            flex: 1;
        }
        .note-label { font-size: 8pt; font-weight: bold; width: 40px; }
        .note-line { flex: 1; border-bottom: 1.5px dotted #000; margin-bottom: 4px; }

        /* الفوتر */
        .footer {
            display: flex;
            justify-content: space-between;
            padding: 10px 40px 0;
            margin-top: 5px;
            border-top: 2px solid #064e3b;
        }
        .sig-block { text-align: center; width: 30%; }
        .sig-title { font-size: 9pt; font-weight: bold; color: #064e3b; margin-bottom: 15px; }
        .sig-space { border-bottom: 1px solid #000; height: 1px; width: 100%; }
    }
  `;
  container.appendChild(style);

  const blankPage = document.createElement("div");
  blankPage.className = "blank-start-page";
  blankPage.innerHTML = "&nbsp;";
  container.appendChild(blankPage);

  const allRatings = `
    <div class="rating-box">
        <div class="rate-item"><span class="square"></span>ممتاز</div>
        <div class="rate-item"><span class="square"></span>جيد</div>
        <div class="rate-item"><span class="square"></span>ضعيف</div>
        <div class="rate-item"><span class="square"></span>إعادة</div>
    </div>
  `;

  const getTable = () => {
    const row = (dayName) => `
        <tr>
            <td class="day-col">
                <span class="day-name">${dayName}</span>
                <span class="date-placeholder">..../....</span>
            </td>
            
            <td><div class="content-cell">
                <div class="writing-area">
                </div>
                ${allRatings}
            </div></td>

            <td><div class="content-cell">
                <div class="writing-area">
                </div>
                ${allRatings}
            </div></td>

            <td><div class="content-cell">
                <div class="writing-area">
                </div>
                ${allRatings}
            </div></td>

            <td><div class="content-cell">
                <div class="writing-area">
                </div>
                ${allRatings}
            </div></td>

            <td><div class="notes-cell">
                <div class="note-row"><span class="note-label">أخطاء:</span><div class="note-line"></div></div>
                <div class="note-row"><span class="note-label">ترددات:</span><div class="note-line"></div></div>
                <div class="note-row"><span class="note-label">سلوك:</span><div class="note-line"></div></div>
            </div></td>
        </tr>
      `;

    return `
        <div class="half-page">
            <div class="header">
                <img src="${logoUrl}" class="logo">
                <div class="header-center">
                    <h1 class="title">أكاديمية بر الوالدين</h1>
                    <span class="plan-title">سجل المتابعة الأسبوعية</span>
                </div>
                <img src="${logoUrl1}" class="logo">
            </div>

            <table class="main-table">
                <thead>
                    <tr>
                        <th width="8%">اليوم</th>
                        <th width="20%">مقدار الدرس الجديد</th>
                        <th width="20%">مقدار المراجعة</th>
                        <th width="15%">ورد التلاوة</th>
                        <th width="15%">الواجب</th>
                        <th width="22%">الملاحظات</th>
                    </tr>
                </thead>
                <tbody>
                    ${row("السبت")}
                    ${row("الإثنين")}
                    ${row("الأربعاء")}
                </tbody>
            </table>

            <div class="footer">
                <div class="sig-block">
                    <div class="sig-title">معلم الحلقة</div>
                    <div class="sig-space"></div>
                </div>
                <div class="sig-block">
                    <div class="sig-title">توقيع ولي الأمر</div>
                    <div class="sig-space"></div>
                </div>
                <div class="sig-block">
                    <div class="sig-title">إدارة الدار</div>
                    <div class="sig-space"></div>
                </div>
            </div>
        </div>
      `;
  };

  const sheet = document.createElement("div");
  sheet.className = "a4-sheet";
  sheet.innerHTML = `
    ${getTable()}
    <div class="cut-line"></div>
    ${getTable()}
  `;

  container.appendChild(sheet);

  setTimeout(() => {
    window.print();
  }, 1000);
};

// ==========================================
// 🛠️ دالة تسجيل حركة تنقل الطالب (Log Transfer)
// ==========================================
async function logStudentTransfer(
  studentId,
  studentName,
  oldHalaqaId,
  newHalaqaId
) {
  if (oldHalaqaId === newHalaqaId) return; // لم يتغير شيء

  try {
    // جلب أسماء الحلقات للعرض
    let oldHalaqaName = "غير محدد";
    let newHalaqaName = "غير محدد";

    if (oldHalaqaId) {
      const oldDoc = await db.collection("halaqat").doc(oldHalaqaId).get();
      if (oldDoc.exists) oldHalaqaName = oldDoc.data().name;
    }

    if (newHalaqaId) {
      const newDoc = await db.collection("halaqat").doc(newHalaqaId).get();
      if (newDoc.exists) newHalaqaName = newDoc.data().name;
    }

    // حفظ السجل
    await db.collection("transfer_logs").add({
      studentId: studentId,
      studentName: studentName,
      fromId: oldHalaqaId || null,
      fromName: oldHalaqaName,
      toId: newHalaqaId,
      toName: newHalaqaName,
      date: firebase.firestore.FieldValue.serverTimestamp(),
      adminId: auth.currentUser.uid, // من قام بالنقل
      type: "transfer", // نوع الحركة
    });

    console.log("✅ تم تسجيل حركة النقل بنجاح");
  } catch (e) {
    console.error("خطأ في تسجيل النقل:", e);
  }
}
// ==========================================
//  عرض سجل التنقلات (داخل التبويب)
// ==========================================
window.loadTransferLogsSection = async function () {
  const container = document.getElementById("transfer-logs-table-body");
  if (!container) return;

  // مؤشر تحميل
  container.innerHTML = `
        <tr>
            <td colspan="5" class="p-12 text-center">
                <div class="inline-block w-10 h-10 border-4 border-emerald-500 border-t-transparent rounded-full animate-spin mb-3"></div>
                <p class="text-slate-500 text-sm font-medium">جاري تحميل السجلات...</p>
            </td>
        </tr>`;

  try {
    // جلب آخر 100 حركة (يمكنك زيادة العدد)
    const snapshot = await db
      .collection("transfer_logs")
      .orderBy("date", "desc")
      .limit(100)
      .get();

    if (snapshot.empty) {
      container.innerHTML = `
                <tr>
                    <td colspan="5" class="p-12 text-center">
                        <div class="text-4xl mb-2">📭</div>
                        <p class="text-slate-500">لا توجد سجلات تنقل حتى الآن</p>
                    </td>
                </tr>`;
      return;
    }

    let html = "";

    snapshot.forEach((doc) => {
      const log = doc.data();
      const dateObj = log.date ? log.date.toDate() : new Date();

      // تنسيق التاريخ والوقت
      const dateStr = dateObj.toLocaleDateString("ar-EG");
      const timeStr = dateObj.toLocaleTimeString("ar-EG", {
        hour: "2-digit",
        minute: "2-digit",
      });

      html += `
                <tr class="hover:bg-slate-800/40 transition-colors group">
                    <td class="p-4 whitespace-nowrap">
                        <div class="flex items-center gap-2">
                            <span class="text-lg bg-slate-800 p-1.5 rounded-lg">📅</span>
                            <div>
                                <div class="font-bold text-white text-xs sm:text-sm">${dateStr}</div>
                                <div class="text-[10px] text-slate-500 font-mono">${timeStr}</div>
                            </div>
                        </div>
                    </td>
                    <td class="p-4">
                        <div class="font-bold text-white group-hover:text-emerald-400 transition-colors">
                            ${log.studentName}
                        </div>
                    </td>
                    <td class="p-4">
                        <span class="inline-flex items-center gap-1 bg-red-500/10 text-red-400 px-2.5 py-1 rounded-lg text-xs font-medium border border-red-500/20">
                            📤 ${log.fromName}
                        </span>
                    </td>
                    <td class="p-4">
                        <span class="inline-flex items-center gap-1 bg-emerald-500/10 text-emerald-400 px-2.5 py-1 rounded-lg text-xs font-medium border border-emerald-500/20">
                            📥 ${log.toName}
                        </span>
                    </td>
                    <td class="p-4">
                        <div class="flex items-center gap-2">
                            <div class="w-6 h-6 rounded-full bg-slate-800 border border-slate-700 flex items-center justify-center text-[10px]">👑</div>
                            <span class="text-xs text-slate-400">مشرف النظام</span>
                        </div>
                    </td>
                </tr>
            `;
    });

    container.innerHTML = html;
  } catch (e) {
    console.error("Error fetching logs:", e);
    container.innerHTML = `<tr><td colspan="5" class="p-8 text-center text-red-400 bg-red-500/5">❌ حدث خطأ أثناء تحميل البيانات</td></tr>`;
  }
};
