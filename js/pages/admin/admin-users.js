// js/pages/admin/admin-users.js

// ==========================================
//  1. إدارة المعلمين
// ==========================================

async function loadTeachers() {
  const l = document.getElementById("teachers-list");
  if (!l) return;
  const t = await AdminService.getUsersByRole("teacher");
  l.innerHTML = t.length
    ? t
        .map(
          (x) =>
            `<div class="flex justify-between items-center p-3 bg-slate-950 rounded mb-2 text-xs text-white border border-slate-800 hover:border-slate-700 transition-colors"><div class="flex flex-col"><span class="font-bold">${
              x.fullName
            }</span><span class="text-[10px] text-slate-500 font-mono">${
              x.code
            }</span></div><div class="flex gap-2"><button onclick="editTeacher('${
              x.id
            }', '${x.fullName}', '${x.code}', '${
              x.phone || ""
            }')" class="bg-blue-600/20 text-blue-400 hover:bg-blue-600 hover:text-white p-1.5 rounded transition-all" title="تعديل">✏️</button><button onclick="deleteUser('${
              x.id
            }','teacher')" class="bg-red-600/20 text-red-400 hover:bg-red-600 hover:text-white p-1.5 rounded transition-all" title="حذف">🗑️</button></div></div>`
        )
        .join("")
    : '<div class="text-center text-xs text-slate-500 py-2">لا يوجد معلمون</div>';
}

window.editTeacher = (id, name, code, phone) => {
  document.getElementById("teacher-edit-id").value = id;
  document.getElementById("teacher-fullName").value = name;
  document.getElementById("teacher-code").value = code;
  document.getElementById("teacher-phone").value = phone;
  document.getElementById("btn-save-teacher").textContent = "تحديث البيانات";
  document.getElementById("btn-cancel-teacher").classList.remove("hidden");
};

window.resetTeacherForm = () => {
  document.getElementById("teacher-form").reset();
  document.getElementById("teacher-edit-id").value = "";
  document.getElementById("btn-save-teacher").textContent = "حفظ";
  document.getElementById("btn-cancel-teacher").classList.add("hidden");
};

// ==========================================
//  2. إدارة أولياء الأمور
// ==========================================

async function loadParents() {
  const l = document.getElementById("parents-list");
  if (!l) return;
  const p = await AdminService.getUsersByRole("parent");
  const sel = document.getElementById("student-parent");
  if (sel)
    sel.innerHTML =
      '<option value="">-- اختر ولي الأمر --</option>' +
      p.map((x) => `<option value="${x.id}">${x.fullName}</option>`).join("");
  l.innerHTML = p.length
    ? p
        .map(
          (x) =>
            `<div class="flex justify-between items-center p-3 bg-slate-950 rounded mb-2 text-xs text-white border border-slate-800 hover:border-slate-700 transition-colors"><div class="flex flex-col"><span class="font-bold">${
              x.fullName
            }</span><span class="text-[10px] text-slate-500 font-mono">${
              x.code
            }</span></div><div class="flex gap-2"><button onclick="editParent('${
              x.id
            }', '${x.fullName}', '${x.code}', '${
              x.phone || ""
            }')" class="bg-purple-600/20 text-purple-400 hover:bg-purple-600 hover:text-white p-1.5 rounded transition-all" title="تعديل">✏️</button><button onclick="deleteUser('${
              x.id
            }','parent')" class="bg-red-600/20 text-red-400 hover:bg-red-600 hover:text-white p-1.5 rounded transition-all" title="حذف">🗑️</button></div></div>`
        )
        .join("")
    : '<div class="text-center text-xs text-slate-500 py-2">لا يوجد أولياء أمور</div>';
}

window.editParent = (id, name, code, phone) => {
  document.getElementById("parent-edit-id").value = id;
  document.getElementById("parent-fullName").value = name;
  document.getElementById("parent-code").value = code;
  document.getElementById("parent-phone").value = phone;
  document.getElementById("btn-save-parent").textContent = "تحديث البيانات";
  document.getElementById("btn-cancel-parent").classList.remove("hidden");
};

window.resetParentForm = () => {
  document.getElementById("parent-form").reset();
  document.getElementById("parent-edit-id").value = "";
  document.getElementById("btn-save-parent").textContent = "حفظ";
  document.getElementById("btn-cancel-parent").classList.add("hidden");
};

// ==========================================
//  3. إدارة الحلقات
// ==========================================

async function loadHalaqat() {
  const l = document.getElementById("halaqa-list");
  const h = await AdminService.getHalaqat();
  const sel = document.getElementById("student-halaqa");
  if (sel)
    sel.innerHTML =
      '<option value="">-- اختر الحلقة --</option>' +
      h.map((x) => `<option value="${x.id}">${x.name}</option>`).join("");
  l.innerHTML = h.length
    ? h
        .map((x) => {
          const safeName = x.name.replace(/'/g, "\\'").replace(/"/g, "&quot;");
          const safeDays = (x.days || "")
            .replace(/'/g, "\\'")
            .replace(/"/g, "&quot;");
          const safeTime = (x.time || "")
            .replace(/'/g, "\\'")
            .replace(/"/g, "&quot;");
          return `<div class="flex justify-between items-center p-3 bg-slate-950 rounded mb-2 text-xs text-white border border-slate-800 hover:border-slate-700 transition-colors"><div><span class="font-bold text-emerald-400 text-sm block">${x.name}</span><span class="text-slate-400 text-[10px]">المعلم: ${x.teacherName}</span></div><div class="flex gap-2"><button onclick="editHalaqa('${x.id}','${safeName}','${safeDays}','${safeTime}','${x.teacherId}')" class="text-blue-400 hover:text-blue-300">✏️</button><button onclick="deleteHalaqa('${x.id}')" class="text-red-400 hover:text-red-300">🗑️</button></div></div>`;
        })
        .join("")
    : '<div class="text-center text-xs text-slate-500 py-4">لا توجد حلقات</div>';
}

async function loadTeacherDropdowns() {
  const t = await AdminService.getUsersByRole("teacher");
  const sel = document.getElementById("halaqa-teacher");
  if (sel)
    sel.innerHTML =
      '<option value="">اختر المعلم...</option>' +
      t.map((x) => `<option value="${x.id}">${x.fullName}</option>`).join("");
}

window.editHalaqa = (id, n, d, t, tid) => {
  document.getElementById("halaqa-edit-id").value = id;
  document.getElementById("halaqa-name").value = n;
  document.getElementById("halaqa-days").value = d;
  document.getElementById("halaqa-time").value = t;
  document.getElementById("halaqa-teacher").value = tid;
  document.getElementById("btn-save-halaqa").textContent = "تحديث الحلقة";
  document.getElementById("btn-cancel-halaqa").classList.remove("hidden");
  switchTab("halaqat");
};

window.deleteHalaqa = (id) => {
  // استخدام النظام الجديد
  ui.confirm(
    "حذف الحلقة 🗑️",
    "هل أنت متأكد من حذف هذه الحلقة نهائياً؟ لن يتمكن الطلاب من رؤيتها بعد الآن.",
    async () => {
      // --- كود التنفيذ عند الموافقة ---
      try {
        await AdminService.deleteHalaqa(id);

        ui.toast("تم الحذف", "تم حذف الحلقة بنجاح ✅", "success");

        // تحديث القائمة
        loadHalaqat();
      } catch (e) {
        console.error(e);
        ui.toast("خطأ", "فشل حذف الحلقة، حاول مرة أخرى", "error");
      }
    },
    null, // دالة الإلغاء
    "🗑️" // أيقونة السلة
  );
};

async function loadHalaqatDropdownForReports() {
  const sel = document.getElementById("periodic-filter-halaqa");
  if (sel.options.length > 1) return;
  const halaqat = await AdminService.getHalaqat();
  sel.innerHTML =
    '<option value="">كل الحلقات</option>' +
    halaqat.map((h) => `<option value="${h.id}">${h.name}</option>`).join("");
}

// ==========================================
//  4. وظائف الحذف العامة
// ==========================================

window.deleteUser = (id, type) => {
  // استخدام ui.confirm بالنظام الجديد
  ui.confirm(
    "تأكيد الحذف 🗑️",
    "هل أنت متأكد من حذف هذا المستخدم نهائياً؟ سيتم حذف جميع بياناته ولا يمكن التراجع.",
    async () => {
      // --- هذا الكود ينفذ فقط عند الضغط على "نعم" ---
      try {
        ui.toast(
          "جاري الحذف...",
          "يتم الآن حذف البيانات من السيرفر ⏳",
          "info"
        );

        // تنفيذ الحذف
        await AdminService.deleteUser(
          id,
          type === "students" ? "students" : "users"
        );

        ui.toast("تم الحذف", "تم حذف المستخدم بنجاح ✅", "success");

        // تحديث الجدول المناسب بناءً على النوع
        if (type === "teacher") {
          loadTeachers();
        } else if (type === "parent") {
          loadParents();
        } else {
          loadStudents();
          loadStats(); // تحديث الإحصائيات عند حذف طالب
        }
      } catch (e) {
        console.error(e);
        ui.toast(
          "خطأ",
          "فشل حذف المستخدم، تأكد من الصلاحيات وحاول مرة أخرى",
          "error"
        );
      }
    },
    null, // دالة الإلغاء
    "🗑️" // أيقونة سلة المهملات
  );
};

// ==========================================
//  5. مستمعات النماذج (Event Listeners)
// ==========================================

document.addEventListener("DOMContentLoaded", () => {
  // 1. معلم
  document
    .getElementById("teacher-form")
    ?.addEventListener("submit", async (e) => {
      e.preventDefault();
      const id = document.getElementById("teacher-edit-id").value;
      const data = {
        fullName: document.getElementById("teacher-fullName").value,
        code: document.getElementById("teacher-code").value,
        phone: document.getElementById("teacher-phone").value,
        role: "teacher",
      };
      if (id) {
        await AdminService.updateUser("users", id, data);
        ui.toast("تم التحديث", "success");
        resetTeacherForm();
      } else {
        await AdminService.createUser(data);
        ui.toast("تم الإضافة", "success");
        document.getElementById("teacher-form").reset();
      }
      loadTeachers();
      loadStats();
    });

  // 2. ولي أمر
  document
    .getElementById("parent-form")
    ?.addEventListener("submit", async (e) => {
      e.preventDefault();
      const id = document.getElementById("parent-edit-id").value;
      const data = {
        fullName: document.getElementById("parent-fullName").value,
        code: document.getElementById("parent-code").value,
        phone: document.getElementById("parent-phone").value,
        role: "parent",
      };
      if (id) {
        await AdminService.updateUser("users", id, data);
        ui.toast("تم التحديث", "success");
        resetParentForm();
      } else {
        await AdminService.createUser(data);
        ui.toast("تم الإضافة", "success");
        document.getElementById("parent-form").reset();
      }
      loadParents();
      loadStats();
    });

  // 3. حلقة
  document
    .getElementById("halaqa-form")
    ?.addEventListener("submit", async (e) => {
      e.preventDefault();
      const t = document.getElementById("halaqa-teacher");
      const id = document.getElementById("halaqa-edit-id").value;
      await AdminService.saveHalaqa(
        {
          name: document.getElementById("halaqa-name").value,
          teacherId: t.value,
          teacherName: t.options[t.selectedIndex].text,
          days: document.getElementById("halaqa-days").value,
          time: document.getElementById("halaqa-time").value,
        },
        id
      );
      e.target.reset();
      loadHalaqat();
      ui.toast(id ? "تم التحديث" : "تم الحفظ", "success");
      document.getElementById("halaqa-edit-id").value = "";
      document.getElementById("btn-save-halaqa").textContent = "حفظ الحلقة";
      document.getElementById("btn-cancel-halaqa").classList.add("hidden");
    });
});
