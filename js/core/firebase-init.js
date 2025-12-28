// js/core/firebase-init.js

const firebaseConfig = {
  apiKey: "AIzaSyC6wsnMTw4QjnQhK0XHonpNK9fnqvBkL0Q",
  authDomain: "darbw-7fa2c.firebaseapp.com",
  projectId: "darbw-7fa2c",
  messagingSenderId: "643248540482",
  appId: "1:643248540482:web:db5f1ef60c64f0efabd6db",
  measurementId: "G-3MGG4L08EE",
};

// 🔥 هذا هو السطر الناقص (تصدير الإعدادات لتراها باقي الملفات)
window.firebaseConfig = firebaseConfig;

// 1. تهيئة الفايربيس
if (!firebase.apps.length) {
  firebase.initializeApp(firebaseConfig);
} else {
  firebase.app();
}

// 2. تصدير المتغيرات العامة
window.db = firebase.firestore();
window.auth = firebase.auth();
window.messaging = null;

// تفعيل العمل بدون إنترنت
db.enablePersistence({ synchronizeTabs: true }).catch((err) => {
  if (err.code == "failed-precondition") {
    console.warn(
      "⚠️ تنبيه: تم فتح الموقع في عدة تبويبات، قد يتم تعطيل الكاش في بعضها."
    );
  } else if (err.code == "unimplemented") {
    console.warn("⚠️ المتصفح لا يدعم التخزين المحلي.");
  }
});

// تهيئة الإشعارات
try {
  if (firebase.messaging.isSupported()) {
    window.messaging = firebase.messaging();
  }
} catch (e) {
  console.warn("Messaging not supported in this environment");
}

window.DOMAIN_SUFFIX = "@bar-parents.com";

async function requestNotificationPermission() {
  if (!window.messaging) return;
  try {
    const permission = await Notification.requestPermission();
    if (permission === "granted") {
      console.log("Notification permission granted.");
    }
  } catch (e) {
    console.error("Notification permission error:", e);
  }
}

auth.onAuthStateChanged((user) => {
  if (user) requestNotificationPermission();
});

console.log("✅ Firebase Initialized Correctly (Storage Disabled)");
