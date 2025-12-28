// js/pages/admin/admin-store.js

// ==========================================
//  1. إدارة المتجر (الجوائز والنقاط)
// ==========================================

async function loadStoreItems() {
  const l = document.getElementById("store-items-list");
  if (!l) return;
  const i = await AdminService.getStoreItems();
  l.innerHTML = i
    .map(
      (x) =>
        `<div class="bg-slate-950 p-3 rounded border border-slate-800 flex justify-between"><span>${x.name} (${x.price}⭐)</span><button onclick="deleteStoreItem('${x.id}')" class="text-red-400 text-xs">حذف</button></div>`
    )
    .join("");
}

async function loadStoreRequests() {
  const l = document.getElementById("store-requests-list");
  if (!l) return;
  const r = await AdminService.getPendingRedemptions();
  l.innerHTML = r.length
    ? r
        .map(
          (x) =>
            `<div class="bg-slate-950 p-3 rounded border border-slate-800 flex justify-between"><span>${x.studentName} يريد ${x.itemName}</span><div><button onclick="approveReq('${x.id}')" class="text-green-400 mx-1">قبول</button><button onclick="rejectReq('${x.id}','${x.studentId}',${x.cost})" class="text-red-400">رفض</button></div></div>`
        )
        .join("")
    : '<div class="text-center text-xs text-slate-500">لا توجد طلبات</div>';
}

document.addEventListener("DOMContentLoaded", () => {
  document
    .getElementById("store-item-form")
    ?.addEventListener("submit", async (e) => {
      e.preventDefault();
      await AdminService.addStoreItem({
        name: document.getElementById("item-name").value,
        price: Number(document.getElementById("item-price").value),
      });
      e.target.reset();
      loadStoreItems();
    });
});

window.deleteStoreItem = (id) => {
  // استخدام النظام الجديد
  ui.confirm(
    "حذف من المتجر 🛍️",
    "هل أنت متأكد من حذف هذا العنصر؟ لن يظهر للطلاب بعد الآن.",
    async () => {
      // --- كود التنفيذ عند الموافقة ---
      try {
        await AdminService.deleteStoreItem(id);

        ui.toast("تم الحذف", "تم حذف العنصر من المتجر بنجاح ✅", "success");

        // تحديث قائمة المتجر
        loadStoreItems();
      } catch (e) {
        console.error(e);
        ui.toast("خطأ", "فشل حذف العنصر، حاول مرة أخرى", "error");
      }
    },
    null, // دالة الإلغاء
    "🗑️" // أيقونة السلة
  );
};

window.approveReq = async (rid) => {
  await AdminService.approveRedemption(rid);
  loadStoreRequests();
};

window.rejectReq = async (rid, sid, cost) => {
  await AdminService.rejectRedemption(rid, sid, cost);
  loadStoreRequests();
};

// ==========================================
//  2. المستودع (Warehouse)
// ==========================================

async function loadWarehouseFiles() {
  const container = document.getElementById("warehouse-list");
  if (!container) return;

  container.innerHTML =
    '<div class="text-center text-slate-500 py-4">جاري التحميل...</div>';

  const files = await AdminService.getWarehouseFiles();

  if (files.length === 0) {
    container.innerHTML =
      '<div class="text-center text-slate-500 py-10 flex flex-col items-center"><span class="text-4xl mb-2">📭</span><span>المستودع فارغ</span></div>';
    return;
  }

  container.innerHTML = "";
  files.forEach((f) => {
    const date = f.createdAt
      ? new Date(f.createdAt.seconds * 1000).toLocaleDateString("ar-EG")
      : "-";
    const sizeKB = (f.size / 1024).toFixed(1) + " KB";

    // 🔥 إضافة fl_attachment لإجبار التنزيل
    let downloadUrl = f.url;
    if (downloadUrl.includes("/upload/"))
      downloadUrl = downloadUrl.replace("/upload/", "/upload/fl_attachment/");

    container.innerHTML += `
        <div class="bg-slate-950 p-3 rounded-xl border border-slate-800 hover:border-sky-500/30 transition-all flex justify-between items-center group">
            <div class="flex items-center gap-3">
                <div class="w-10 h-10 rounded-lg bg-sky-900/20 text-sky-400 flex items-center justify-center text-lg">📄</div>
                <div>
                    <h4 class="font-bold text-white text-xs sm:text-sm">${f.name}</h4>
                    <p class="text-[10px] text-slate-500 font-mono">${date} • ${sizeKB}</p>
                </div>
            </div>
            <div class="flex gap-2">
                <a href="${downloadUrl}" class="bg-emerald-600/20 text-emerald-400 hover:bg-emerald-600 hover:text-white p-2 rounded-lg text-xs transition-colors flex items-center gap-1" title="تحميل" download>⬇️</a>
                <button onclick="deleteWhFile('${f.id}', '${f.storagePath}')" class="bg-red-600/20 text-red-400 hover:bg-red-600 hover:text-white p-2 rounded-lg text-xs transition-colors" title="حذف">🗑️</button>
            </div>
        </div>`;
  });
}

function setupWarehouseForm() {
  const form = document.getElementById("warehouse-upload-form");
  if (!form) return;

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const nameInput = document.getElementById("wh-file-name");
    const fileInput = document.getElementById("wh-file-input");
    const btn = document.getElementById("btn-upload-file");
    const progressContainer = document.getElementById(
      "upload-progress-container"
    );
    const progressBar = document.getElementById("upload-progress-bar");

    const file = fileInput.files[0];
    const displayName = nameInput.value.trim();

    if (!file || !displayName)
      return ui.toast("املأ البيانات واختر ملفاً", "error");
    if (CLOUDINARY_CLOUD_NAME === "YOUR_CLOUD_NAME")
      return ui.toast("⚠️ خطأ في التهيئة: يرجى وضع Cloud Name الخاص بك.");

    const formData = new FormData();
    formData.append("file", file);
    formData.append("upload_preset", CLOUDINARY_UPLOAD_PRESET);
    formData.append("folder", "darbw_warehouse");

    btn.disabled = true;
    btn.innerHTML = "⏳ جاري الرفع (انتظر)...";
    progressContainer.classList.remove("hidden");
    progressBar.style.width = "5%";

    try {
      const response = await fetch(
        `https://api.cloudinary.com/v1_1/${CLOUDINARY_CLOUD_NAME}/upload`,
        {
          method: "POST",
          body: formData,
        }
      );

      const result = await response.json();

      if (result.error || response.status !== 200) {
        throw new Error(
          result.error?.message || `Cloudinary Error: ${response.status}`
        );
      }

      const metadata = {
        name: displayName,
        url: result.secure_url,
        storagePath: result.public_id,
        type: result.resource_type,
        size: result.bytes,
      };

      await AdminService.saveWarehouseMetadata(metadata);

      progressBar.style.width = "100%";
      ui.toast("تم الرفع والحفظ بنجاح ✅", "success");

      form.reset();
      loadWarehouseFiles();
    } catch (error) {
      console.error(error);
      ui.toast("فشل الرفع أو الحفظ. راجع الكونسول", "error");
    } finally {
      setTimeout(() => {
        btn.disabled = false;
        btn.innerHTML = "رفع للمستودع";
        progressContainer.classList.add("hidden");
        progressBar.style.width = "0%";
      }, 1000);
    }
  });
}

window.deleteWhFile = (id, path) => {
  // استخدام النظام الجديد
  ui.confirm(
    "حذف ملف من المستودع 🗑️",
    "⚠️ تنبيه: سيتم حذف السجل من قاعدة البيانات فقط. \n(لن يتم حذف الملف الفعلي من Cloudinary إلا يدوياً). هل أنت متأكد؟",
    async () => {
      // --- كود التنفيذ عند الموافقة ---
      try {
        await db.collection("warehouse_files").doc(id).delete();

        ui.toast("تم الحذف", "تم حذف سجل الملف بنجاح ✅", "success");

        // تحديث الجدول
        if (typeof loadWarehouseFiles === "function") {
          loadWarehouseFiles();
        }
      } catch (e) {
        console.error(e);
        ui.toast("خطأ", "فشل حذف السجل، حاول مرة أخرى", "error");
      }
    },
    null, // دالة الإلغاء
    "🗑️" // أيقونة السلة
  );
};
