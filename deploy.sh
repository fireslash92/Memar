#!/usr/bin/env bash
# Deploys the Mimar server (Cloud Functions), Firestore rules and indexes, and Storage rules.
# Run from Cloud Shell or any machine with Node.js: bash deploy.sh
set -euo pipefail
cd "$(dirname "$0")"
PROJECT="${1:-memar-b1359}"
FIREBASE="npx -y firebase-tools@14.26.0"
echo "== تثبيت تبعيات الخادم"
npm ci --prefix functions
echo "== تسجيل الدخول إلى Firebase (افتح الرابط ثم الصق الرمز)"
$FIREBASE login --no-localhost
echo "== النشر على المشروع $PROJECT"
$FIREBASE deploy --project "$PROJECT" --only functions,firestore:rules,firestore:indexes,storage
echo "== تم. حدّث صفحة المنصة وسجّل الدخول من جديد."
