#!/usr/bin/env bash
# Marks a user's email as verified when the verification message never arrived.
# Run in Cloud Shell as a project owner, after confirming with the person that the address is theirs:
#   bash verify-user.sh name@example.com
set -euo pipefail
EMAIL="${1:-}"
PROJECT="${2:-memar-b1359}"
API="${MIMAR_AUTH_API:-https://identitytoolkit.googleapis.com}/v1/projects/$PROJECT"
if [ -z "$EMAIL" ]; then echo "اكتب البريد بعد الأمر، مثل: bash verify-user.sh name@example.com"; exit 1; fi
TOKEN="${MIMAR_TOKEN:-$(gcloud auth print-access-token)}"
call() { curl -sS -X POST "$API/$1" -H "Authorization: Bearer $TOKEN" -H "x-goog-user-project: $PROJECT" -H "Content-Type: application/json" -d "$2"; }
BODY=$(python3 -c 'import json,sys; print(json.dumps({"email": [sys.argv[1].strip().lower()]}))' "$EMAIL")
USER_ID=$(call accounts:lookup "$BODY" | python3 -c '
import json, sys
try: d = json.load(sys.stdin)
except ValueError: sys.exit("تعذّر الاتصال بخدمة Firebase. تأكد أنك في Cloud Shell وأنك مسجّل الدخول بحساب مالك المشروع.")
if d.get("users"): print(d["users"][0]["localId"])
else: sys.exit("لم يُعثر على حساب بهذا البريد. " + d.get("error", {}).get("message", ""))')
BODY=$(python3 -c 'import json,sys; print(json.dumps({"localId": sys.argv[1], "emailVerified": True}))' "$USER_ID")
call accounts:update "$BODY" | python3 -c '
import json, sys
try: d = json.load(sys.stdin)
except ValueError: sys.exit("تعذّر الاتصال بخدمة Firebase. تأكد أنك في Cloud Shell وأنك مسجّل الدخول بحساب مالك المشروع.")
if d.get("emailVerified"): print("تم تأكيد البريد " + d.get("email", "") + ". يطلب من صاحبه تحديث الصفحة ثم الضغط على «تحقّقت من بريدي».")
else: sys.exit("لم يتم التأكيد: " + json.dumps(d.get("error", d), ensure_ascii=False))'
