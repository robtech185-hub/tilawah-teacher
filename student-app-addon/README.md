# ربط «المعلم مشغول» بتطبيق الطالب

1. شغّل `supabase-teacher-v2.sql` في مشروع Supabase المشترك.
2. انسخ `busy-guard.js` إلى تطبيق الطالب وحمّله بعد `accounts.js`.
3. في شاشة اختيار موعد الحصة/البحث عن معلم:

```js
const busy = await TilawaBusy.busyTeachers(sb, selectedDateTime, 30);   // Set
cards = teachers.map(t => TilawaBusy.wrapCard(teacherCardHtml(t), busy.has(t.user_id)));
// وقبل تأكيد الحجز:
if (!(await TilawaBusy.canBook(sb, teacherId, selectedDateTime, 30))) return alert("المعلم مشغول في هذا الموعد");
```
المعلم المشغول تظهر بطاقته باهتة وعليها شارة «المعلم مشغول في هذا الموعد» ولا يمكن الضغط عليها.
الحماية الفعلية أيضًا في قاعدة البيانات (Trigger) فلا يمكن حجز موعد متداخل حتى لو تجاوز أحد الواجهة.
