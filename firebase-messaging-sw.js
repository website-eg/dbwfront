// firebase-messaging-sw.js
importScripts('https://www.gstatic.com/firebasejs/10.7.1/firebase-app-compat.js');
importScripts('https://www.gstatic.com/firebasejs/10.7.1/firebase-messaging-compat.js');

// إعدادات مشروعك (تأكد أنها مطابقة لـ firebase-init.js)
const firebaseConfig = {
  apiKey: "AIzaSyC6wsnMTw4QjnQhK0XHonpNK9fnqvBkL0Q",
  authDomain: "darbw-7fa2c.firebaseapp.com",
  projectId: "darbw-7fa2c",
  storageBucket: "darbw-7fa2c.firebasestorage.app",
  messagingSenderId: "643248540482",
  appId: "1:643248540482:web:db5f1ef60c64f0efabd6db",
  measurementId: "G-3MGG4L08EE"
};

firebase.initializeApp(firebaseConfig);

const messaging = firebase.messaging();

messaging.onBackgroundMessage((payload) => {
  console.log('Received background message ', payload);
  
  const notificationTitle = payload.notification.title;
  const notificationOptions = {
    body: payload.notification.body,
    icon: '/icons/icon-192.png', // تأكد من وجود المجلد icons والصورة داخله
    badge: '/icons/icon-192.png'  
  };

  self.registration.showNotification(notificationTitle, notificationOptions);
});