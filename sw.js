/* 앱 설치용 서비스 워커. 일부러 아무것도 저장하지 않음: 항상 새 버전을 인터넷에서 받음 */
self.addEventListener("install", function () { self.skipWaiting(); });
self.addEventListener("activate", function (e) { e.waitUntil(self.clients.claim()); });
self.addEventListener("fetch", function () {});
