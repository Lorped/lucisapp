/* global importScripts, firebase, clients */
// Service worker per le notifiche push di Firebase Cloud Messaging in background.
// La configurazione deve coincidere con quella in src/environments.
importScripts('https://www.gstatic.com/firebasejs/13.5.1/firebase-app-compat.js');
importScripts('https://www.gstatic.com/firebasejs/13.5.1/firebase-messaging-compat.js');

firebase.initializeApp({
  apiKey: 'AIzaSyA9mBzrWLKPGvnsYCr-USewG8CYUAJInqU',
  authDomain: 'lucis-d3b3b.firebaseapp.com',
  projectId: 'lucis-d3b3b',
  storageBucket: 'lucis-d3b3b.firebasestorage.app',
  messagingSenderId: '660365498556',
  appId: '1:660365498556:web:7328c21054d459260fd8b9',
});

const messaging = firebase.messaging();

messaging.onBackgroundMessage((payload) => {
  // I messaggi con "notification" sono già mostrati da Firebase.
  if (payload.notification) return;

  return self.registration.showNotification(payload.data?.title ?? 'LUCIS', {
    body: payload.data?.body ?? '',
    icon: '/icons/icon-192x192.png',
    data: payload.data,
  });
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  event.waitUntil(
    clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
      for (const client of clientList) {
        if ('focus' in client) {
          return client.focus();
        }
      }
      return clients.openWindow('/');
    }),
  );
});
