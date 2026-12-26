# تشغيل برنامج البليسيه — خطوة بخطوة

المشروع ده 3 أجزاء:
- **التطبيق** (index.html + js/): بيشتغل على الموبايل والكمبيوتر، ومن غير نت.
- **مركز المعلومات**: فولدر `Plissé` في Google Drive بتاعك (orders.json + prices.json + expertise.json).
- **الـ AI** (ai/learn.js): برنامج منفصل على اللاب، بيقرا السجل ويكتب expertise.json.

---

## 1) Google Cloud — مرة واحدة (حوالي 20 دقيقة)
1. افتح https://console.cloud.google.com وادخل بحسابك.
2. فوق: **Select a project → New Project** → الاسم: `plisse` → Create.
3. من القايمة: **APIs & Services → Library** → دوّر على **Google Drive API** → **Enable**.
4. **APIs & Services → OAuth consent screen**:
   - User type: **External** → Create.
   - App name: `Plissé`، والإيميل بتاعك → Save and continue.
   - Scopes: كمّل من غير ما تضيف حاجة.
   - **Test users**: ضيف إيميلك وإيميل بابا (لو هيدخل بحسابه) → Save.
5. **APIs & Services → Credentials → Create credentials → OAuth client ID**:
   - Application type: **Web application**.
   - **Authorized JavaScript origins**: ضيف اللينك بتاع التطبيق من خطوة 2 (مثلاً `https://اسمك.github.io`) و `http://localhost:8080` للتجربة.
   - Create → انسخ الـ **Client ID** (شكله `xxxx.apps.googleusercontent.com`).
6. افتح `js/config.js` وحطه:
   ```js
   export const GOOGLE_CLIENT_ID = 'xxxx.apps.googleusercontent.com';
   ```

> التطبيق بيطلب صلاحية الدرايف كلها عشان يقدر يقرا ملف الخبرة اللي الـ AI بيكتبه. جوجل هتقول "التطبيق ده مش متحقق منه" → دوس **Advanced → Go to Plissé**. ده طبيعي لأنه تطبيقك إنت.

## 2) GitHub Pages — اللينك الثابت (حوالي 15 دقيقة)
1. اعمل حساب على https://github.com.
2. **New repository** → الاسم `plisse` → Public → Create.
3. **Add file → Upload files** → ارفع كل محتوى الفولدر ده (مش الفولدر نفسه) → Commit.
4. **Settings → Pages** → Source: **Deploy from a branch** → Branch: `main` / `(root)` → Save.
5. بعد دقيقة اللينك هيبقى: `https://اسمك.github.io/plisse/` — ده اللي تحطه في خطوة 1.5.

## 3) على موبايل بابا
1. افتح اللينك في **Chrome** (أندرويد) أو **Safari** (آيفون).
2. القايمة ⋮ → **Add to Home screen / إضافة للشاشة الرئيسية**.
3. افتح التطبيق → **سجّل دخول بجوجل** مرة واحدة.
   - بحسابك إنت: هيشوف نفس الفولدر على طول.
   - بحسابه هو: اعمل له **Share** على فولدر `Plissé` في الدرايف (Editor)، وضيفه في Test users.

## 4) على اللاب بتاعك
1. نزّل **Google Drive for Desktop** وسجّل دخول. هيظهر لك فولدر `Plissé` زي أي فولدر.
2. نزّل **Node.js** (LTS) من https://nodejs.org.
3. عشان الـ AI يتعلم من التعديلات (مرة في الأسبوع مثلاً):
   ```
   node ai/learn.js "G:\My Drive\Plissé"
   ```
   (على الماك: `node ai/learn.js "$HOME/Library/CloudStorage/GoogleDrive-إيميلك/My Drive/Plissé"`)
   بيكتب `expertise.json` في الدرايف، والتطبيق بياخده في المزامنة الجاية.

## 5) تجربة على اللاب قبل الرفع
```
npx serve -l 8080 .
```
وافتح http://localhost:8080 — واختبار المعادلات: `node tests/engine.test.js`

## النسخ الاحتياطي
- الدرايف نفسه بيحتفظ بنسخ قديمة من كل ملف (كليك يمين → Manage versions).
- كل جهاز عنده نسخة كاملة كمان، فلو النت قطع الشغل مش بيقف.

## لما تغيّر حاجة في الكود
زوّد رقم النسخة في أول سطر في `sw.js` (`plisse-v2`…) عشان الموبايلات تاخد التحديث.
