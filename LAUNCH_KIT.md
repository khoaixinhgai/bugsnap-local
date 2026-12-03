# BugSnap Local — Bộ Kế Hoạch Ra Mắt & Kiếm 20+ USD/Tháng (Ngân sách 5 USD)

Tài liệu này gom đủ từng bước thực tế (tốn **0 đồng** trước khi test xong, chỉ chi đúng **5 USD** khi bạn hài lòng với extension và sẵn sàng publish).

---

## Phần 1: Test thử trên máy bạn ngay bây giờ (0 đồng — 2 phút)

1. Mở Chrome -> gõ `chrome://extensions`
2. Bật **Developer mode** (góc trên bên phải)
3. Bấm **Load unpacked** -> chọn thư mục `extension/` trong repo này
4. Ghim icon **BugSnap Local** lên thanh toolbar Chrome
5. Mở bất kỳ trang web nào -> bấm **Record Logs** -> click vài nút / mở DevTools gõ `console.error("Test bug")` -> bấm **Snap Bug Now** (hoặc `Alt+Shift+B`) -> trải nghiệm **BugSnap Studio**!

---

## Phần 2: Setup nhận tiền về ngân hàng Việt Nam (0 đồng — 10 phút)

### Bước 1: Tạo sản phẩm Pro 9 USD trên Gumroad
1. Đăng ký tài khoản tại https://gumroad.com
2. Vào **Settings -> Payouts** -> chọn quốc gia **Vietnam**, nhập tài khoản ngân hàng VN (**lưu ý: tên chủ tài khoản viết tiếng Việt không dấu** theo yêu cầu Gumroad).
3. Vào **Products -> New Product**:
   - **Name**: `BugSnap Local Pro — Lifetime License`
   - **Type**: `Digital product`
   - **Price**: `$9` (Early Bird Lifetime — sau khi bán được 20 bản đầu có thể tăng lên `$14` hoặc `$19`)
4. Trong tab **Content**, bật tùy chọn **Generate a unique license key per sale**.
5. Publish sản phẩm -> copy **Product ID** (mục Share/API, dạng `WJ3xqLN8aPbnaTRsSrU8oA==`) và **Product URL** (dạng `https://tenban.gumroad.com/l/bugsnap-pro`).
6. Mở file `extension/src/shared/config.js` -> dán vào:
   - `APP_CONFIG.gumroad.productId`
   - `APP_CONFIG.gumroad.checkoutUrl`
   - Cập nhật luôn link mua hàng trong `site/index.html`.

### Bước 2: Deploy Landing Page & Privacy Policy miễn phí (0 đồng — 3 phút)
Chrome Web Store yêu cầu link **Privacy Policy** sống (HTTP 200).
- **Cách nhanh nhất (GitHub Pages)**: Push repo lên GitHub -> Settings -> Pages -> Deploy thư mục `site/` (hoặc deploy `site/` lên **Cloudflare Pages** kéo thả 30 giây).
- Lấy link sống (VD: `https://<username>.github.io/bugsnap-local/privacy.html`) -> cập nhật vào `extension/src/shared/config.js` và `CHROMEWEBSTORE.md`.

---

## Phần 3: Publish lên 3 chợ Extension (Tổng chi phí: 5 USD duy nhất)

Chạy lệnh đóng gói bản sạch (đã loại bỏ file dev, test, git):
```bash
bash scripts/package-extension.sh
```
File ZIP đầu ra nằm tại `dist/bugsnap-local-v1.0.0.zip`.

1. **Chrome Web Store (5 USD trọn đời — ưu tiên số 1)**:
   - Vào https://chrome.google.com/webstore/devconsole -> nạp phí 5 USD 1 lần duy nhất.
   - Upload `dist/bugsnap-local-v1.0.0.zip`.
   - Copy toàn bộ nội dung mô tả, giải trình quyền (`Permissions Justification`), bảng Privacy và upload hình từ `store-assets/` theo đúng hướng dẫn trong `CHROMEWEBSTORE.md`.
2. **Microsoft Edge Add-ons (0 USD — miễn phí)**:
   - Vào https://partner.microsoft.com/dashboard/microsoftedge -> upload chính file ZIP đó! (Dân văn phòng & doanh nghiệp dùng Edge rất nhiều, cạnh tranh thấp hơn Chrome Store).
3. **Firefox Add-ons (0 USD — miễn phí)** *(tùy chọn sau khi ổn định bản Chrome)*.

---

## Phần 4: Bộ bài đăng kéo khách 0 đồng (Copy & Paste ngày Launch)

Mục tiêu chỉ cần **3 người mua / tháng** (3 × 9 USD ≈ 27 USD gross -> ~24 USD net sau phí Gumroad) là **vượt KPI 20 USD/tháng**. Đăng lần lượt vào 5 kênh sau:

### 1. Reddit (`r/webdev`, `r/QualityAssurance`, `r/SideProject`)
**Title:**
> I built a 100% local alternative to Jam.dev — 1-click screenshot annotation + console/network errors to GitHub/Jira Markdown (no cloud, no login)

**Body:**
> I got tired of paying $19+/month for cloud bug-reporting tools (and wasn't allowed to upload internal staging screenshots to third-party servers anyway).
>
> So I built **BugSnap Local**, a lightweight Manifest V3 Chrome extension that runs 100% locally in your browser:
> - **1-click capture** (or `Alt+Shift+B`): grabs screenshot + viewport/OS/browser/timings
> - **Optional live log recorder**: captures Console errors (with stack traces), failed `fetch`/XHR requests (4xx/5xx), and auto-generated click repro steps
> - **Built-in editor**: arrows, boxes, step numbers, text callouts, crop, and pixelate/blur for PII & tokens
> - **Zero-friction export**: Copy annotated PNG (`Cmd+V` into Jira/GitHub/Slack), copy clean Markdown, or export a single offline interactive HTML bug report
> - **Minimal permissions**: uses `activeTab` only — no `<all_urls>`, no account required, auto-masks URL tokens & secrets
>
> Core features are completely free forever. There's an optional **$9 one-time lifetime Pro key** if you want Blur redaction, Jira/Linear/Slack templates, unlimited log exports, and offline HTML reports.
>
> Chrome Web Store: https://chromewebstore.google.com/detail/blalcgpaphpkmnpamhipbjanbcnegedb
> Would love brutal feedback from other devs & QA engineers!

### 2. Hacker News (`Show HN`)
**Title:**
> Show HN: BugSnap Local – Local-first bug reporter (annotations + console/network logs to Markdown)

**First comment:**
> Hi HN, I built BugSnap Local because every visual bug reporter I tried wanted $15–$59/mo per seat and uploaded staging screenshots + network payloads to their cloud.
>
> BugSnap Local is a Manifest V3 extension that keeps everything on-device (no `<all_urls>`, no `storage.sync`, no analytics). You click once to arm a lightweight MAIN-world recorder on the active tab (console errors, failed fetch/XHR, privacy-safe click breadcrumbs), then press Alt+Shift+B to open a local annotation studio and copy clean Markdown + PNG straight to GitHub/Jira/Linear or export a single self-contained HTML file.
>
> Free core tier with no login; $9 one-time Pro license for redaction blur + full templates/offline HTML. Happy to answer any technical questions on the MV3 capture design!

### 3. X / Twitter (Build-in-public hook)
> Cloud bug reporters charge $19/month per seat AND upload your staging data to their servers.
>
> I spent 1 day building **BugSnap Local**:
> 📸 1-click annotated screenshot + Blur PII
> 🐛 Auto Console errors & failed API calls (4xx/5xx)
> 📋 1-click copy GitHub / Jira / Slack Markdown
> 🔒 100% local · No login · $9 once (free tier included)
>
> Try it here: https://chromewebstore.google.com/detail/blalcgpaphpkmnpamhipbjanbcnegedb
> *(Đính kèm ảnh `store-assets/screenshot-1-1280x800.png` hoặc video quay màn hình 20 giây!)*

### 4. Cộng đồng Dev / QA Việt Nam (Facebook Groups / Threads / Viblo)
> Mình mới làm xong extension **BugSnap Local** cho anh em Dev/QA đỡ cảnh chụp màn hình xong mở Paint vẽ mũi tên rồi lại mở F12 copy từng dòng lỗi dán vào Jira/GitLab 😅
>
> Điểm khác biệt:
> - **100% chạy local**, không đẩy ảnh màn hình hệ thống nội bộ lên cloud bên thứ 3
> - Bấm 1 phát (hoặc `Alt+Shift+B`) -> vẽ mũi tên, đánh số bước 1-2-3, che thông tin nhạy cảm
> - Tự gom **Console errors, API lỗi 4xx/5xx, thông số màn hình/trình duyệt và các bước thao tác**
> - Copy thẳng ảnh PNG (`Ctrl+V` vào Slack/Jira) hoặc Copy Markdown sạch đẹp dán vào GitHub/GitLab/Jira
> - Bản Free dùng thoải mái không bắt đăng nhập!
>
> Link cài thử Chrome Web Store: https://chromewebstore.google.com/detail/blalcgpaphpkmnpamhipbjanbcnegedb
> Anh em QA/Dev dùng thử góp ý giúp mình cải thiện thêm nhé!

---

## Phần 5: Lộ trình tối ưu để giữ dòng tiền >20 USD/tháng
- **Tuần 1**: Publish lên Chrome Store + Edge Add-ons -> đăng 4 kênh trên -> xin 5 người bạn dev/QA cài thử và để lại review thật 5 sao (rất quan trọng để Chrome Web Store SEO kéo traffic tự nhiên!).
- **Tuần 2–3**: Lắng nghe feedback (VD: thêm nút xuất thẳng `.har` / chụp toàn trang cuộn full-page) -> ra bản v1.1.0 -> đăng update trên r/SideProject & X.
- **Tăng trưởng tự nhiên (Viral Loop)**: Mỗi báo cáo bản Free đều có dòng footer nhẹ `_Captured 100% locally with BugSnap Local_` -> đồng nghiệp trong team thấy gọn đẹp sẽ tự click cài và nâng cấp Pro!
