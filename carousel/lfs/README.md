# LFS Shanghai контент фабрик

0₮ зардлаар LFS Shanghai-ийн Facebook Page болон Instagram-д контент үүсгэж нийтэлдэг хоёр хөдөлгүүр.

| Хөдөлгүүр | Гаралт | Хаана рендерлэх |
|---|---|---|
| **Carousel Engine** (`lfs/`) | 1080x1350 PNG, 4-7 слайд | Локал (системийн Chrome) эсвэл CI |
| **3D Reel Engine** (`reel/`) | 1080x1920 MP4, 15-30 сек | GitHub Actions (ubuntu-latest) |

---

## 1. Хамгийн чухал дүрэм: баримт нь зохиогддоггүй

Үнэ, багц, нөхцөлийг **хэзээ ч гараар эсвэл AI-аар бичихгүй**. Бүгд дараах хоёр эх сурвалжаас уншигдана:

| Юу | Хаанаас | Хэрхэн |
|---|---|---|
| Багц, үнэ, хөтөлбөр, шинжилгээний тоо | `lfsshanghai.com/js/packages.js` | `lfs/facts.js` локал файл → сайт → cache гэсэн дарааллаар уншина |
| Үйлчлүүлэгчийн сэтгэгдэл | `lfsshanghai.com/js/reviews.js` | Зөвшөөрөл авсан нь байхгүй бол сэтгэгдлийн слайд **огт гарахгүй** |
| Зөвлөгөө, оюутны гарын авлага, байрны мэдээлэл | `lfs/data/facts.json` | Сайтын блог хуудаснаас гаргасан. Мөр бүрт `source` бий |
| Зураг | `packages.js` дотор бүртгэлтэй бодит зургууд | Шинэ зам зохиовол автоматаар буцаана |

Gemini-д **үнэ огт дамждаггүй**. Тэр зөвхөн `facts.json`-оос өгсөн мөрүүдийг хураангуйлж бичнэ. Багцын слайдыг Gemini биш, `packages.js` өөрөө бөглөнө.

`lfs/verify.js` нь текст дэх **бүх тоог** эх сурвалжийн жагсаалттай тулгана. Байхгүй тоо олдвол нийтлэхээ зогсооно.

---

## 2. Хурдан эхлэх

```bash
npm ci                                  # puppeteer-core (carousel-д)
export GEMINI_API_KEY=...               # байхгүй бол баримтаас шууд угсарна
```

### Carousel
```bash
node lfs/generate.js --kind carousel    # lfs/post.json үүснэ
node lfs/render.js                      # output/<slug>/*.png
node lfs/verify.js                      # шалгалт
node lfs/publish.js                     # DRY RUN
node lfs/publish.js --yes               # жинхэнээсээ
```

### 3D Reel
```bash
npm run reel:install                    # Remotion сангууд (зөвхөн нэг удаа)
node lfs/generate.js --kind reel
node reel/scripts/render.js             # output/<slug>/reel.mp4
node lfs/verify.js
node lfs/publish.js --yes
```

Богино хувилбар: `npm run lfs:carousel`, `npm run lfs:reel`.

Жишээ файлууд repo дотор бэлэн байна: `lfs/post.json` (carousel), `lfs/post.reel.json` (reel).
Тэднийг Gemini-гүйгээр шууд рендерлэж үзэж болно:

```bash
node lfs/render.js lfs/post.json
node reel/scripts/render.js --post lfs/post.reel.json
```

---

## 3. Юу хаана байдаг вэ

```
lfs/
  facts.js            packages.js + reviews.js + facts.json уншигч
  data/facts.json     сайтаас гаргасан бодит зөвлөгөөний баримтууд
  brand.css           navy + алт дизайн систем (1080x1350)
  templates/          lfs_cover, lfs_tips, lfs_checklist, lfs_package, lfs_review, lfs_cta
  generate.js         Gemini -> post.json (carousel эсвэл reel)
  render.js           PNG рендер (src/render.js-ийг дахин ашиглана)
  verify.js           6 төрлийн шалгалт
  publish.js          FB + IG, carousel ба reel хоёуланд
reel/
  src/                Remotion + Three.js композиц
  scripts/make-audio.js   хөгжим, эффектийг кодоор үүсгэнэ (татаж авах зүйлгүй)
  scripts/render.js   MP4 рендер
```

KHAN AI-аас дахин ашигласан хэсгүүд: `src/browser.js` (системийн Chrome), `src/text.js` (`noEmDash`), `src/render.js` (autofit + screenshot), `src/meta.js` (Graph API).

---

## 4. 3D Reel яаж ажилладаг вэ

- Хоёр монгол дүр (**А** ба **Б**) voxel хэлбэртэй, box-оос бүтсэн. Гаднаас 3D модел татдаггүй.
- Дүр зураг 3: `airport` (Пудун), `city` (Шанхайн цамхгууд), `room` (түрээсийн өрөө).
- Ярьж байгаа дүрийн хөл дор алтан цагираг гарч, камер тийш нь бага зэрэг эргэнэ.
- **Хадмал**: А цагаан, Б тод шар. Хар контуртай тул ямар ч дэвсгэр дээр уншигдана. Бүгд `noEmDash()`-ээр дамжина.
- **Дуу**: Монгол TTS **ОГТ АШИГЛАХГҮЙ**. Арын хөгжим, pop, whoosh эффектийг `make-audio.js` синус долгионоор үүсгэнэ. Лицензийн асуудалгүй, 0₮.
- Урт нь 15-30 секундэд автоматаар багтана (`timeLines()`).

Рендер нь Three.js тул GPU backend хэрэгтэй: Linux дээр `swangle`, macOS дээр `angle` (`REMOTION_GL`-ээр солино).

### Windows дээр

Windows дээр Remotion шууд MP4 гаргана, ямар ч тойруу зам хэрэггүй. Шаардлагатай зүйлс:

```
winget install --id Git.Git -e
winget install --id OpenJS.NodeJS.LTS -e
winget install --id Gyan.FFmpeg -e
```

Суулгасны дараа **PowerShell-ээ хаагаад дахин нээнэ**, эс бөгөөс PATH шинэчлэгдэхгүй.

Chrome аль хэдийн суусан байх ёстой. Байхгүй бол `winget install --id Google.Chrome -e`.

ffmpeg нь зөвхөн `lfs/verify.js`-ийн видео шалгалтад хэрэгтэй. Рендерт шаардлагагүй.

### 2015 MacBook дээр (macOS 12)

Remotion-ийн дотоод MP4 кодлогч **macOS 15 (Sequoia)** шаарддаг. Гэхдээ энэ Mac дээр ч
бүтэн видео гаргах арга бий: кадрыг PNG болгон зураад, **системийн ffmpeg**-ээр видео
болгоно. Энэ нь хуучин macOS дээр автоматаар сонгогдоно, тусад нь юу ч бичих шаардлагагүй:

```bash
node reel/scripts/render.js --post lfs/post.reel.json --concurrency 2
```

```
горим: PNG дараалал + системийн ffmpeg
```

Юу болдог вэ:
1. Remotion кадрыг `output/<slug>/frames/element-NNN.png` болгож зурна (дуугүй).
2. Арын хөгжим, мөр бүрийн "поп", outro-гийн "вүүш"-ийг ffmpeg нэг замд холино.
3. H.264 + AAC, `yuv420p`, `+faststart` болгож `reel.mp4` үүсгээд кадруудыг устгана.

897 кадар (30 сек) нь энэ машин дээр ойролцоогоор 20-25 минут авна. Кадруудыг үлдээх
бол `--keep-frames`, хурдан ноорог гаргах бол `--scale 0.5`.

Зөвхөн нэг кадар хурдан харах:

```bash
node reel/scripts/render.js --still        # output/<slug>/preview-<кадр>.png
node reel/scripts/render.js --still 120    # тодорхой кадр
```

GitHub Actions (ubuntu-latest) дээр энэ тойрох арга хэрэггүй: Remotion шууд MP4 гаргана.

Гурван дүр зургийг бүгдийг нь локалаар шалгасан: `airport`, `city`, `room`.

---

## 5. Шалгалт (`verify.js`)

1. Урт зураас (—, –) хаана ч үлдээгүй эсэх
2. Хориотой, баталгаажаагүй хэллэг (`facts.json` дотор `guards.banned_phrases`)
3. Текст дэх бүх тоо бодит эх сурвалжид байгаа эсэх
4. Текст халилт (рендерийн autofit анхааруулга)
5. PNG: 1080x1350, хоосон/хар биш
6. MP4: 1080x1920, 15-30 сек, 4 still frame гарган хар дэлгэц ба хөдөлгөөнгүй байдлыг шалгана (`output/<slug>/stills/`)

Алдаа гарвал `exit 1`. GitHub Actions тэр дор нь зогсож, нийтлэхгүй.

---

## 6. GitHub Actions

`.github/workflows/lfs-auto-post.yml`

- Өдөр бүр 11:00 UTC (УБ-ын 19:00). Тэгш өдөр carousel, сондгой өдөр reel.
- **Анхдагчаар юу ч нийтлэхгүй (dry run).**
  - Гараар: `publish = true` сонгоно.
  - Автоматаар: repo Variables дотор `LFS_AUTOPUBLISH = true` нэмнэ.
- Шаардлагатай Secrets (jarvis repo дээрхтэй ижил нэртэй):

```
ACCESS_TOKEN_META
FACEBOOK_PAGE_ID
INSTAGRAM_BUSINESS_ID
GEMINI_API_KEY
```

⚠️ Эдгээр secret нь одоогоор `Bileg11/jarvis` дээр байгаа. Workflow нь **энэ** repo дээр ажиллах тул ижил нэрээр энд бас нэмэх хэрэгтэй:

```bash
gh secret list -R Bileg11/jarvis
```

---

## 6b. Энэ код хаана амьдардаг вэ

Энэ систем нь `Bileg11/jarvis` repo-гийн `carousel/` хавтаст байрладаг. KHAN AI-ийн
carousel хөдөлгүүртэй нэг суурийг хуваалцана:

- `src/browser.js` системийн Chrome олох
- `src/text.js` `noEmDash()` шүүлтүүр
- `src/render.js` autofit + screenshot. `renderPost({ design })` гэж дизайн
  параметр авдаг тул KHAN AI болон LFS хоёр өөр дизайнаар нэг хөдөлгүүр ашиглана
- `src/meta.js` Meta Graph API

Workflow нь repo-гийн үндсэнд (`.github/workflows/lfs-auto-post.yml`) байх бөгөөд
`working-directory: carousel` гэж зааснаар энэ хавтсыг ажиллуулна.

Анх `money-maker-agent` дээр баригдсан ч тэр repo нь git remote-гүй тул энд зөөсөн.
Цаашид засвараа ЗӨВХӨН энд хий.

---

## 7. Hosting хэрэггүй

- **Зураг**: Facebook Page руу `published=false`-оор тавиад, буцаж ирэх `scontent.fbcdn.net` хаягийг Instagram-д дамжуулна.
- **Видео**: `rupload.facebook.com` руу шууд (resumable). IG ба FB Reel хоёулаа.
- Хэрэв resumable бүтэхгүй бол `GITHUB_TOKEN` байгаа үед MP4-г GitHub Release дээр **түр** тавиад, нийтэлсний дараа release-ийг устгана.

---

## 8. Шинэ сэдэв нэмэх

`lfs/data/facts.json` дотор `topics` массивт нэмнэ:

```json
{
  "id": "prep-metro",
  "kind": "tips",
  "series": "ШАНХАЙД БЭЛДЭХ",
  "title": "Шанхайн метро хэрхэн ашиглах вэ",
  "source": "blog/shanghai-guide/",
  "items": [{ "title": "Карт", "text": "..." }]
}
```

**Зөвхөн lfsshanghai.com дээр нийтлэгдсэн зүйлийг нэм.** `source` нь яг аль хуудаснаас болохыг заана. Дараа нь:

```bash
node lfs/generate.js --fact prep-metro --kind carousel
```

---

## 9. Анхаарах зүйлс (2026-11-29 байдлаар)

1. **`reviews.js` хоосон.** Зөвшөөрөл авсан бодит сэтгэгдэл нэг ч алга. Тиймээс сэтгэгдлийн карт
   одоогоор гарахгүй. Систем сэтгэгдэл зохиохгүй, зүгээр л слайдыг хасна. Бодит сэтгэгдэл
   нэмэхийн тулд сайтын `js/reviews.js`-д `consent: true`-тэй бичнэ.

2. **"Урьдчилгаа авахгүй, Шанхайд уулзаад төлнө" гэсэн нөхцөл сайт дээр БАЙХГҮЙ.**
   `booking/` хуудас дээр "төлбөрийн нөхцөл тохиролцоно" гэж байна. "Урьдчилан төлбөргүй"
   гэсэн үг зөвхөн Trip.com-ын зочид буудлын талаар бичигдсэн.
   Тиймээс `facts.json` дотор "урьдчилгаа" гэдэг үгийг хориглосон, `verify.js` түүнийг блоклоно.
   Хэрэв энэ нөхцөл үнэхээр хүчинтэй бол эхлээд `packages.js` эсвэл `booking/` дээр нийтэлж,
   дараа нь `facts.json`-ийн `banned_phrases`-ээс хасна.

3. **KHAN AI-ийн workflow-ийн secret давхцал.** `Bileg11/jarvis` дээрх `khan-carousel.yml` нь
   KHAN AI-ийн token (`FB_PAGE_TOKEN_AI_OFFICE`)-ийг **LFS-ийн** `FACEBOOK_PAGE_ID` ба
   `INSTAGRAM_BUSINESS_ID`-тай хамт ашиглаж байна. KHAN AI-д тусдаа Page ID хэрэгтэй
   (жишээ нь `FB_PAGE_ID_KHAN`, `IG_USER_ID_KHAN`), эс бөгөөс KHAN AI-ийн пост LFS-ийн
   хуудсан дээр буух эрсдэлтэй.
