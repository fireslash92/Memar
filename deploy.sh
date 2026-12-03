#!/usr/bin/env bash
# Deploys the Mimar server (Cloud Functions), Firestore rules and indexes, and Storage rules.
# Run from Cloud Shell or any machine with Node.js: bash deploy.sh
set -euo pipefail
cd "$(dirname "$0")"
PROJECT="${1:-memar-b1359}"
FIREBASE="npx -y firebase-tools@14.26.0"
echo "== [1/3] تثبيت تبعيات الخادم"
npm ci --prefix functions --no-audit --no-fund
echo
echo "== [2/3] تسجيل الدخول إلى Firebase"
if $FIREBASE projects:list >/dev/null 2>&1; then
  echo "   أنت مسجّل الدخول مسبقًا."
else
  rm -f "$HOME/.config/configstore/firebase-tools.json"
  echo "   ١) انسخ الرابط الذي سيظهر وافتحه في المتصفح، واختر حسابك ثم Allow."
  echo "   ٢) ستظهر صفحة فيها رمز طويل داخل مربع مع زر نسخ. انسخ هذا الرمز."
  echo "   ٣) ارجع هنا والصقه بعد Enter authorization code ثم اضغط Enter."
  echo "   (اكتب n إذا سُئلت عن Gemini أو جمع البيانات)"
  $FIREBASE login --no-localhost
fi
echo
echo "== [3/3] النشر على المشروع $PROJECT (من ٣ إلى ٥ دقائق)"
$FIREBASE deploy --project "$PROJECT" --only functions,firestore:rules,firestore:indexes,storage
echo
echo "== تم. حدّث صفحة المنصة وسجّل الدخول من جديد."
