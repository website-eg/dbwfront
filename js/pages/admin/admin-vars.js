// ==========================================
// 🌍 المتغيرات العامة للنظام (Global Vars)
// ==========================================

// 1. إعدادات السحابة (Cloudinary)
window.CLOUDINARY_CLOUD_NAME = "dhjtkag3x";
window.CLOUDINARY_UPLOAD_PRESET = "darbw_preset";

// 2. مصفوفات البيانات الرئيسية (يجب أن تكون window)
window.allStudents = []; // لتخزين كل الطلاب
window.allTeachers = []; // لتخزين كل المعلمين
window.allHalaqat = []; // لتخزين كل الحلقات
window.allRequests = []; // لطلبات التسجيل
window.warehouseFiles = []; // لملفات المستودع

// 3. متغيرات التشغيل والتقارير
window.currentReportMode = "daily";
window.currentReportData = [];
window.reportChart = null;

// 4. متغيرات الماسح الضوئي (QR Code)
window.html5QrcodeScanner = null;
window.scannedStudentId = null;

// 5. متغيرات المجموعات والتحرير
window.currentGroupStudents = [];
window.currentEditId = null;

// 6. دالة تحديث عامة (للتأكد من التحديث)
window.updateGlobalVar = (key, value) => {
  window[key] = value;
  console.log(`🔄 Updated Global: ${key}`, value);
};

console.log("✅ Admin Variables Initialized Successfully on Window Object");
