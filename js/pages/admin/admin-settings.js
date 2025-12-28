// js/pages/admin/admin-settings.js

// ==========================================
//  إدارة إعدادات النظام (Admin System Settings)
// ==========================================

window.currentSystemSettings = null;

// تحميل وعرض الإعدادات عند فتح التبويب
window.loadSystemSettingsUI = async function () {
    console.log("⚙️ Loading System Settings UI...");

    // إظهار Loading بسيط في الحقول
    const residentAbsenceEl = document.getElementById("setting-resident-max-absence");
    const expatAbsenceEl = document.getElementById("setting-expat-max-absence");

    if (residentAbsenceEl) residentAbsenceEl.value = "...";
    if (expatAbsenceEl) expatAbsenceEl.value = "...";

    try {
        const settings = await DataService.getSystemSettings();
        window.currentSystemSettings = settings;

        // 1. إعدادات المقيمين
        if (residentAbsenceEl) residentAbsenceEl.value = settings.resident?.maxAbsenceDays || 12;
        populateDaysCheckboxes("setting-resident-days", settings.resident?.requiredDays || []);
        populateSardDaysCheckboxes("setting-resident-sard-days", settings.resident?.sardDays || []);

        // 2. إعدادات المغتربين
        if (expatAbsenceEl) expatAbsenceEl.value = settings.expat?.maxAbsenceDays || 30;
        populateDaysCheckboxes("setting-expat-days", settings.expat?.requiredDays || []);
        populateSardDaysCheckboxes("setting-expat-sard-days", settings.expat?.sardDays || []);

    } catch (error) {
        console.error("Failed to load settings:", error);
        ui.toast("فشل تحميل إعدادات النظام", "error");
    }
};

// حفظ الإعدادات
window.saveAdminSystemSettings = async function () {
    const btn = document.querySelector('button[onclick="saveAdminSystemSettings()"]');
    const originalText = btn.innerHTML;

    try {
        btn.disabled = true;
        btn.innerHTML = "⏳ جاري الحفظ...";

        // تجميع البيانات
        const residentMax = parseInt(document.getElementById("setting-resident-max-absence")?.value) || 12;
        const residentDays = getCheckedDays("setting-resident-days");
        const residentSardDays = getCheckedSardDays("setting-resident-sard-days");

        const expatMax = parseInt(document.getElementById("setting-expat-max-absence")?.value) || 30;
        const expatDays = getCheckedDays("setting-expat-days");
        const expatSardDays = getCheckedSardDays("setting-expat-sard-days");

        const newSettings = {
            resident: {
                maxAbsenceDays: residentMax,
                requiredDays: residentDays,
                sardDays: residentSardDays
            },
            expat: {
                maxAbsenceDays: expatMax,
                requiredDays: expatDays,
                sardDays: expatSardDays
            },
            updatedAt: firebase.firestore.FieldValue.serverTimestamp()
        };

        await DataService.saveSystemSettings(newSettings);

        // تحديث الكاش المحلي
        window.currentSystemSettings = newSettings;

        ui.toast("تم حفظ إعدادات النظام وتحديث القواعد ✅", "success");

    } catch (error) {
        console.error("Save Settings Error:", error);
        ui.toast("فشل حفظ الإعدادات", "error");
    } finally {
        btn.disabled = false;
        btn.innerHTML = originalText;
    }
};

// Helper: تحديد الـ Checkboxes بناءً على المصفوفة (للأيام النصية)
function populateDaysCheckboxes(containerId, activeDays) {
    const container = document.getElementById(containerId);
    if (!container) return;

    const checkboxes = container.querySelectorAll('input[type="checkbox"]');
    checkboxes.forEach(cb => {
        cb.checked = activeDays.includes(cb.value);
    });
}

// Helper: تحديد الـ Checkboxes بناءً على المصفوفة (للسرد - أرقام)
function populateSardDaysCheckboxes(containerId, activeDays) {
    const container = document.getElementById(containerId);
    if (!container) return;

    const checkboxes = container.querySelectorAll('input[type="checkbox"]');
    checkboxes.forEach(cb => {
        cb.checked = activeDays.includes(parseInt(cb.value));
    });
}

// Helper: جلب القيم المختارة من الـ Checkboxes (نصية)
function getCheckedDays(containerId) {
    const container = document.getElementById(containerId);
    if (!container) return [];

    return Array.from(container.querySelectorAll('input[type="checkbox"]:checked'))
        .map(cb => cb.value);
}

// Helper: جلب القيم المختارة من الـ Checkboxes (أرقام للسرد)
function getCheckedSardDays(containerId) {
    const container = document.getElementById(containerId);
    if (!container) return [];

    return Array.from(container.querySelectorAll('input[type="checkbox"]:checked'))
        .map(cb => parseInt(cb.value));
}
