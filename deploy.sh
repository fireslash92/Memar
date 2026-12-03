#!/usr/bin/env bash
# Deploys the Mimar server (Cloud Functions), Firestore rules and indexes, and Storage rules.
# Run from Cloud Shell or any machine with Node.js: bash deploy.sh
set -euo pipefail
cd "$(dirname "$0")"
PROJECT="${1:-memar-b1359}"
FIREBASE="npx -y firebase-tools@14.26.0"
echo "== تثبيت تبعيات الخادم"
npm ci --prefix functions
# Cloud Shell is already signed in with your Google account, so no login link is needed there.
if [ "${CLOUD_SHELL:-}" = "true" ]; then
  gcloud config set project "$PROJECT" >/dev/null 2>&1 || true
  # A half-finished "firebase login" leaves invalid tokens that are tried before the Cloud Shell account.
  rm -f "$HOME/.config/configstore/firebase-tools.json"
  echo "== Cloud Shell: النشر بحساب Google الحالي"
else
  echo "== تسجيل الدخول إلى Firebase (افتح الرابط ثم الصق الرمز)"
  $FIREBASE login --no-localhost
fi
echo "== النشر على المشروع $PROJECT"
if ! $FIREBASE deploy --project "$PROJECT" --only functions,firestore:rules,firestore:indexes,storage; then
  echo
  echo "== تعذّر النشر بحساب Cloud Shell. سجّل الدخول يدويًا:"
  echo "   1) افتح الرابط الذي سيظهر ووافق بحسابك"
  echo "   2) انسخ الرمز الذي يظهر في صفحة المتصفح بعد الموافقة (وليس جزءًا من الرابط)"
  $FIREBASE login --no-localhost --reauth
  $FIREBASE deploy --project "$PROJECT" --only functions,firestore:rules,firestore:indexes,storage
fi
echo "== تم. حدّث صفحة المنصة وسجّل الدخول من جديد."
