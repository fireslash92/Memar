# نشر قواعد منصة مِعمار

تعمل المنصة على خطة Firebase المجانية. يكفي نشر قواعد قاعدة البيانات مرة واحدة، ثم كلما تغيّر الملف `firestore.rules`.

## الطريقة الأسهل: من لوحة Firebase

1. افتح console.firebase.google.com واختر المشروع، ثم Firestore Database.
2. إذا ظهر زر Create database فاضغطه، واختر Production mode ثم الموقع، ثم Enable.
3. افتح تبويب Rules، واحذف ما فيه، والصق محتوى الملف `firestore.rules` كاملًا، ثم اضغط Publish.

## أو من الطرفية (Cloud Shell)

```sh
bash deploy.sh
```

إذا طُلب تسجيل الدخول، افتح الرابط ووافق بحسابك، ثم انسخ الرمز والصقه في الطرفية.

## تعيين المسؤول الأول

في Firestore Database → Data اضغط Start collection:

- Collection ID: `staff`
- Document ID: بريد المسؤول بأحرف صغيرة
- حقل `email` (string): البريد نفسه
- حقل `role` (string): `admin`

ثم حدّث صفحة المنصة وسجّل الدخول في بوابة مهندس البلدية. تظهر «الإدارة والصلاحيات» في القائمة الجانبية.
