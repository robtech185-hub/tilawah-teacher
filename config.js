// ضع هنا بيانات مشروعك في Supabase + رابط إشعارات GitHub لتطبيق المعلم
// المفتاح المطلوب هو anon / publishable فقط. لا تضع service_role أبدًا.
window.TILAWA_CONFIG = {
  SUPABASE_URL: "https://fvydecjoebdihtgiteka.supabase.co",
  SUPABASE_ANON_KEY: "sb_publishable_boW5ygRV5k_DQKBv9nnYRQ_rW1WQhSK",
  EMAIL: "tilawa601@gmail.com",
  // ضع رابط raw.githubusercontent.com لملف notifications.json في مستودعك على GitHub لنشر الإشعارات العامة لجميع الطلاب
  GITHUB_NOTIFICATIONS_URL: "./notifications.json",
  // اتركه false إلا بعد إضافة google-services.json من Firebase، وإلا يتوقف التطبيق عند تفعيل الإشعارات البعيدة
  ENABLE_PUSH: false,
  // جداول نتائج الألعاب التي يقرأها المعلم في ملف الطالب (كل صف فيه student_id, game, score, total, xp, played_at)
  GAME_TABLES: ["tl_game_results"],
  // فصل تلاوة الذكي: خوادم STUN مجانية مضمّنة. لو واجه بعض الطلاب (شبكات المحمول) صعوبة في الاتصال أضف خادم TURN هنا، مثال:
  // ICE_SERVERS: [{ urls: "stun:stun.l.google.com:19302" }, { urls: ["turn:YOUR_TURN_HOST:3478?transport=udp", "turns:YOUR_TURN_HOST:443?transport=tcp"], username: "USER", credential: "PASS" }]
  // ملف الأذان: الأولوية لإعداد الإدارة (لوحة الإدارة ← إعدادات الحصة)، ثم هذا الرابط، ثم assets/adhan.mp3
  ADHAN_URL: "assets/adhan.mp3",
  ICE_SERVERS: []
};
