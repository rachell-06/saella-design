# PATTERNS.md: Saella Platform

Cách giải từng loại bài toán giao diện: bảng, form, số liệu, phản hồi, quyền, chữ trên màn. Quy tắc nền (quy tắc đã chốt, token, màu, chữ, component) ở `DESIGN.md`: đọc mục 2 của file đó trước. Không cần đọc hết file này: bảng "Tra nhanh" đầu `DESIGN.md` chỉ mục cần đọc cho từng việc.

Các mục giữ số 9.x (trước là mục 9 của `DESIGN.md`); code và docs trích dẫn dạng `PATTERNS.md §9.7`. **Thêm mục mới thì đánh số tiếp (9.16…), không đánh số lại.**

## 9.1 Bảng dữ liệu + bộ lọc
**Dùng cho** Leads, Templates, Recipients, Settings. Quy tắc trình bày bảng: DESIGN.md mục 2 "Bảng".
- **Cấu trúc.** `PageHeader` (tiêu đề `text-2xl` 24px, nút nhỏ bên phải) → `FilterBar` (ô tìm, menu lọc, chip giá trị như "Country: Vietnam" nền `primary-subtle` có ×; "Clear all" chỉ hiện khi đang lọc; số kết quả cập nhật ngay). Tên nút (designer 2026-11-18): dải chip và chân popover ghi "Clear all"; empty state "lọc không ra" ghi "Clear filters". → bảng.
- **Cuộn trong khung** (chốt 2026-11-14, DESIGN.md mục 2 "Bảng"): mọi bảng cuộn trong vùng riêng, tiêu đề dính; đếm và phân trang ("1–50 of N", "Show 50 more") nằm ở chân khung, ngay dưới vùng cuộn.
- **Luồng dữ liệu.** Lọc **trước** khi đưa vào bảng; bộ lọc nằm trên URL để agent và thông báo dẫn link được. Bảng chỉ sắp xếp, chọn, phân trang.
- **Chọn nhiều** (ĐX 2026-11-12, góp ý người dùng: thao tác chen vào đầu card làm rối). Thao tác hàng loạt nằm trong **thanh nổi** giữa, dưới bảng: `N selected | hành động | ✕` (✕ = Clear selection, nút icon có tooltip); nền `popover`, viền, `shadow-card`, control `size="sm"`, hiện bằng fade + trượt ngắn (tắt khi giảm chuyển động). Thanh là con flex dưới card nên bảng co lại, không che hàng phân trang, không đè nút "Ask the agent". Đầu card giữ nguyên (tiêu đề, tìm, Filter) dù có chọn hay không. Hành động chính của lựa chọn là nút cam đặc duy nhất của trang lúc đó; nếu `PageHeader` hoặc đầu card có nút cùng việc thì ẩn khi đang chọn để không lặp (vd. Export ở Leads › Unlocked, designer 2026-11-18). Bảng không còn thao tác hàng loạt thì bỏ cột checkbox và thanh. Component dùng chung: `SelectionBar` (`components/saella/selection-bar.tsx`, khe `children` cho hành động). Mẫu: Find companies `N selected | Unlock · X credits | ✕`; Unlocked `Export` (mở dialog xuất file, mục 9.14); Self-upload `Add tags | Remove tag | Delete` (Delete hỏi lại bằng `AlertDialog`). Còn lệch: `DataTable` `bulkActions` vẫn vẽ thanh trên bảng; Social › Posts có bản chép riêng, nên chuyển sang `SelectionBar`.
- **Chọn mọi kết quả qua các trang** (2026-11-14, New batch › Unlocked companies). Checkbox tiêu đề chỉ chọn **trang đang xem**. Khi cả trang đã chọn và còn kết quả ở trang khác, dòng đếm trên bảng hiện link "Select all N matching" (chọn mọi dòng khớp bộ lọc và ô tìm); có chọn thì kèm "Clear selection". Dòng đếm một dòng: "120 of 3,562 selected", không thêm ô số. Lựa chọn giữ nguyên khi đổi trang hoặc đổi bộ lọc. Leads (Find companies, Unlocked, Self-upload; designer 2026-11-18): link nằm ở chân bảng sau "1 – 20 of N"; số chỉ nói một lần: chân bảng không thêm "· N selected" (thanh chọn đã nói), đầu card không ghi số.
- **Không có cột ⋯ khi mọi thao tác dòng đã có chỗ khác** (người dùng chốt 2026-11-13): bấm dòng mở sheet, thao tác chính nằm ngay trong ô (vd. nút khoá Unlock ở Find companies) thì bỏ menu ⋯. Bảng còn thao tác chỉ có trong menu (Edit, Delete ở Self-upload) thì giữ.
- **Hình thức.** Bảng cao hết trang, tiêu đề dính khi cuộn. Mọi cột căn trái, kể cả cột số (vẫn `tabular-nums`), cả tên cột lẫn ô; mũi tên sắp xếp nằm cạnh tên cột, bên trái. Chỉ cột thao tác dòng (⋯, nút icon cuối hàng) căn phải; cột checkbox giữ nguyên (designer chốt 2026-11-13). Icon sắp xếp chỉ ở cột đang sắp xếp.
- **Bảng xếp hạng theo chỉ số** (leaderboard, người dùng yêu cầu 2026-11-12). Menu chỉ số mở đầu bằng "All metrics" và là mặc định: thứ tự mặc định, không tô cột nào. Chọn một chỉ số thì cả cột đó (tiêu đề + ô) phủ nền `primary-soft/40` (trong suốt để nền rê chuột của dòng vẫn thấy), tiêu đề chữ `primary-soft-foreground` kèm mũi tên ↓ (Highest) hoặc ↑ (Lowest), `aria-sort` trên tiêu đề. Số ở cột đó in đậm. Xếp theo đúng giá trị hiện ở cột (Highest giảm dần, Lowest tăng dần) để cột đọc theo thứ tự; dòng dưới ngưỡng mẫu không xếp hạng mà nằm trong "Not enough data to rank yet" (người dùng chốt 2026-11-12). Trên Overview chỉ hiện top 3 của thứ hạng hiện tại, thêm link "View all" (ghost, h-7) khi còn dòng; tiêu đề thẻ không có dòng chữ phụ, không giải thích ngưỡng mẫu (luật ngưỡng vẫn áp, người dùng chốt 2026-11-12); bấm cả dòng để lọc hoặc mở.
- **Một bảng chỉ ở một tab** (người dùng chốt 2026-11-12). Bảng dùng chung cho nhiều tab của cùng màn (vd. Deliverability by recipient domain ở Overview) chỉ đặt ở tab hợp nhất. Tab khác chỉ hiện một Alert `warning` ngắn (≤12 từ) khi bảng đó có dòng bị tô theo ngưỡng 9.7, kèm nút "View in <tab>" chuyển tab, giữ bộ lọc, cuộn tới bảng. Không có gì bị tô: không hiện gì.
- **Dòng có trang chi tiết thì bấm cả dòng để mở** (người dùng chốt 2026-11-11): `DataTable` `onRowClick` + `activeRowId`. Dòng có con trỏ tay và nền khi rê chuột (không gạch chân tên), dòng đang mở giữ nền chọn. Tên vẫn là nút thật cho bàn phím. Bấm vào control trong dòng (checkbox, menu, link) không mở.
- **Trạng thái: tab hay Filter** (người dùng chốt 2026-11-12). Tab khi người dùng hay chuyển giữa các trạng thái và cần thấy số của từng trạng thái ngay. Đưa vào Filter (mục đầu, một lựa chọn, mặc định All, kèm số mỗi lựa chọn) khi màn thường xem tất cả cùng lúc, như Campaigns. Status khác All thành chip như các bộ lọc khác và tính vào số trên nút Filter. Màn có mặc định khác All (Leads: Active, designer 2026-11-17): chỉ giá trị mặc định là im lặng; bỏ chip Status thì quay về mặc định, chọn "Any status" thì thành chip "Status: Any" và được đếm.
- **Bộ lọc gọn** (người dùng chốt 2026-11-12). Popover Filter mỗi mục một control có nhãn ở trên (Select cho một lựa chọn, `MultiSelect` cho nhiều lựa chọn), không trải danh sách checkbox ra, để popover chỉ vài dòng + chân Clear all / Done. Ngoại lệ: mục chỉ có **2–3 lựa chọn** thì hiện thẳng ra để bấm (checkbox hoặc chip bật/tắt), không giấu vào dropdown; từ 4 lựa chọn trở lên mới gom thành một control.
  Ô tìm không thành chip: chữ trong ô đã nói đang tìm gì (designer 2026-11-18, Leads). Spec chung (designer 2026-11-13, dựng một lần trong `components/saella/filter-popover.tsx`; màn không tự style):
  - **Nút:** `FilterPopover`, outline "Filter" + `ListFilterIcon` + badge số. Cao bằng ô tìm bên cạnh: thanh công cụ trang h-8 (`size="default"`), đầu card h-7 (`size="sm"`); chữ luôn 14px.
  - **Popover:** w-80, thân p-4, các mục cách nhau gap-4; chân Clear all (ghost, sm) trái, Done (outline, sm) phải.
  - **Mục:** nhãn ở trên (`Label`, 14px/500, `FilterField`), cách control gap-2. Mọi control h-8, chữ 14px; `FilterSelect`, `FilterMultiSelect`, `TreeSelect` có trigger giống hệt (viền, bo, chevron muted, "+N" badge brand); `MultiSelect` hiện bao nhiêu lựa chọn vừa ô thì hiện ("fair, hotel, distributor"), phần không vừa mới gom vào "+N" (2026-11-14); chưa chọn thì "Any …"/"All" màu `subtle-foreground`. Số mỗi lựa chọn là "(n)" muted (`FilterOption.count`). Dòng trong dropdown cao 28px, bo `rounded-md`.
  - **2–3 lựa chọn:** `FilterCheckList` (nhiều) hoặc `FilterRadioList` (một), xếp ngang.
  - **Thứ tự mục:** trạng thái trước, rồi các lựa chọn đơn khác, rồi chọn nhiều; danh sách checkbox ngang không phải trạng thái để cuối.
  - **Chip dưới thanh công cụ:** `FilterChips`: chip nền `primary-subtle` viền `primary-soft`, `rounded-md`, h-6, "Nhãn: giá trị ×" (nhiều giá trị: giá trị đầu + "+N", tooltip phần còn lại; nhiều chip cùng nhãn thì nhãn ghi một lần: "Tag: [fair ×] [hotel ×]", 2026-11-14). Lọc nhiều tag ở Leads › Self-upload là "có đủ tất cả tag" (2026-11-14), cách nhau gap-2, rồi Clear all (ghost, sm). Màn có điểm reset khác (New batch: "Reset to campaign") truyền `action`, cùng kiểu nút.
- **Tag trạng thái có cột riêng** (người dùng chốt 2026-11-11). Badge trạng thái (Active, Disabled, Invited, Paused…) nằm trong cột "Status" riêng, cùng vị trí ở mọi dòng, không chen cạnh tên hay email. Dòng không có trạng thái đặc biệt vẫn hiện badge mặc định (vd. "Active") để cột đồng nhất. Không lặp badge khi tab hoặc bộ lọc đang chọn đã nói trạng thái đó (vd. tab "Active" ở Campaigns: thẻ không hiện "Active"). Thẻ campaign không có badge trạng thái ở mọi chế độ xem, kể cả All (người dùng chốt 2026-11-12): trạng thái chỉ lọc qua Filter. Ngoại lệ đi cùng ô tên: tag là dữ liệu của chính tên (vd. "+3" ngành) và nhãn thuộc tính đánh dấu một dòng duy nhất, không phải trạng thái (vd. "Default" ở bảng Senders).
- **Bảng trong section card** (designer 2026-11-12, mẫu Studio Admin "Recent Leads"; đầu tiên ở template detail). Hai tầng: card có padding riêng → đầu card (tiêu đề, mô tả ≤1 dòng nếu cần; thao tác, bộ lọc, tìm ở bên phải) → bảng nằm trong khung riêng `rounded-lg border` bên trong padding của card, không tràn sát mép card. Hàng tiêu đề bảng nền token `--table-head` (`bg-table-head`, trung tính ấm theo tông primary: #f3ece3 sáng, #4a3e32 tối; đục để dòng cuộn đi dưới; không dùng `bg-muted`/xám). Mặc định cho **mọi bảng**: `TableHeader` (components/ui/table.tsx) đã có `bg-table-head` (2026-11-13). Bảng dài: khung có chiều cao tối đa, cuộn bên trong, tiêu đề dính; chân bảng "Showing N of M" là chữ nhạt dưới khung.
- **Trạng thái.**

| Trạng thái | Hiển thị |
|---|---|
| Chưa có dữ liệu | Giải thích + nút tạo |
| Lọc không ra | Nút "Clear filters" |
| Lỗi tải | Banner `destructive-soft` + "Retry" |
| Đang tải | Skeleton đúng số cột |

## 9.2 Form nhiều bước
**Dùng cho** gửi batch, sending setup (domain, DNS, sender), onboarding.
- **Khung.** `Stepper` trên cùng; bước xong có tick `success`. Đáy: "Back" (`outline`, trái) và "Continue" (`default`, phải).
- **Mỗi bước một nhóm quyết định.** Kiểm lỗi khi rời trường, câu lỗi dưới trường. Quay lại bước trước không mất dữ liệu.
- **Bước cuối là Review.** Tóm tắt + kiểm tra trước khi gửi: dữ liệu người nhận thiếu thì chọn fallback hoặc loại ra; lỗi chặn nút gửi.
- **Bước kỹ thuật** (DNS record): `CopyButton` và trạng thái xác minh riêng từng record.

## 9.3 Trình soạn email
**Dùng cho** Templates editor, Write with AI.
- **Hai khung như app thật** (2026-11-14). Trái: trình soạn (Letter: rich text TipTap; Design: khối, sửa chữ ngay trên email). Phải: xem như người nhận, luôn hiện. Không có thẻ thuộc tính khối: chữ sửa tại chỗ, ảnh chọn / kéo thả / dán ngay trên khối, alt text và link nút mở popover từ thanh nổi của khối.
- **Email trước tiên** (designer 2026-11-14). Mở trình soạn là thấy ngay email ở màn đầu (1440×900: mép trên khung email ≤ ~420px; 1366×768 vẫn thấy). Trên email chỉ còn: một dòng tóm tắt campaign · sender (Details để mở tên, campaign, sender), dòng Subject, Preheader, kiểm subject một dòng, thanh công cụ. Kiểm nội dung là nút "N to fix before Mark active" trên dòng trạng thái dưới tiêu đề, mở danh sách; chọn một mục thì nhảy tới trường hoặc khối. Không đặt khối nào đẩy email xuống khi chọn khối.
- **Thứ tự và thêm khối** (2026-11-14). Kéo bằng tay nắm trên thanh nổi của khối đang chọn (không kéo từ chữ đang sửa), vạch cam ở chỗ thả, Undo trong toast; Alt+↑/↓ cũng di chuyển và đọc vị trí mới. Thêm khối: nút "Add block" trên thanh công cụ (sau khối đang chọn hoặc cuối), "+" ở khe giữa hai khối, "Add a block below" trên thanh nổi; khối chữ mới nhận con trỏ ngay.
- **Merge tag** hiện dạng chip, kể cả ngoài trình soạn (subject ở báo cáo batch và New batch, `SubjectText`). Tag lạ viền `destructive` và chặn "Mark active".
- **Kiểm subject** chấm ngay khi gõ, không chặn lưu. Chỉ liệt kê mục chưa đạt; mục đạt gộp thành "6 of 6 look good". Kiểm nội dung không lặp các mục này; nó chỉ giữ phần chặn Mark active (thiếu subject, merge tag lạ) và nội dung email (2026-11-18). Ảnh trong danh sách đánh số theo thứ tự giữa các ảnh ("Image 2", một ảnh thì "The image"); chọn mục là chọn đúng ảnh đó, cả ở Letter.
- **Write with Saella.** Một lối vào: nút trên thanh công cụ trình soạn, mở hộp thoại (một ô nhập mỗi lúc, ảnh tham khảo trong ô). Bản nháp hiện trong hộp; người dùng chọn "Use this draft" / "Try again", không ghi đè thẳng; Undo trong toast.
- **Màu email tách khỏi màu UI.** Màu template do người dùng chọn. Khung email luôn dùng bảng màu sáng `.email-canvas` (token `--email-*`, cố ý không có bản `.dark`), kể cả khi app ở dark: hiện đúng thứ người nhận thấy.

## 9.4 Agent đề xuất → người dùng duyệt
Theo PRD-03 (https://pgg-prd-lib.vercel.app/docs/saella-prd-aiagent).

| Phần | Thiết kế |
|---|---|
| **Lối vào** | Hai lối (2026-11-26): trang `/agent` (mục Agent trên sidebar) để giao trọn một việc từ một câu lệnh (mục 9.19), và panel trên mọi trang để hỏi tại chỗ. Tên gọi trên mọi nút, mục menu: "Ask the agent" (không "Ask Saella"); icon là Saella mini, không ✨. Nút nổi "Ask the agent" trên mọi trang (kiểu nút: `DESIGN.md` mục 8, `AgentPanel`). Màn khác mở panel kèm câu hỏi đầu bằng `openAgent({ prompt })` (`features/agent-chat`), không dẫn link. Mở cửa sổ chat nổi góc phải dưới thay chỗ nút (400px, cao từ dưới thanh trên 0,5rem tới cách đáy 1rem; Expand lên 560px; `rounded-card`, viền, `shadow-float`, nền `popover`; Esc đóng; trang không co), bản panel ghim phải kéo 320–900px xem bằng `?agent=dock` (đang thử, `decisions.md` Chưa chốt) |
| **Đầu panel** | Saella mini + "Agent" + tiêu đề thread (14px `muted-foreground`; tên ngắn agent đặt khi trả lời xong lượt đầu, không phải nguyên câu hỏi đầu; chưa có tên thì không hiện dòng này, designer 2026-11-18) · Chat history · New chat · Expand (cửa sổ nổi) · Close. Không có menu Approvals (bỏ 2026-11-13): duyệt ở thẻ trong hội thoại. Chat history: mọi thread mới nhất trước, tối đa 50, mỗi dòng tiêu đề + Private/Company · thời gian (AC-AG-T-01/02), cuộn trong menu |
| **Ô nhập** | "Ask the agent…", có đính kèm (1 ảnh + 1 tài liệu, ≤ 5 MB, chỉ lượt này). Thanh dưới: kẹp giấy, nút Gửi; đang trả lời thì Gửi thành Stop |
| **Không chip duyệt** | Ô nhập không có chip duyệt (bỏ 2026-11-12, người dùng chốt): agent tự làm các bước, chỉ dừng ở bước gửi email bằng thẻ duyệt trong chat; thẻ có "Always allow" (bật/thu hồi, chỉ cho người đó, PRD-03 AC-AG-P-01..03). Không câu trấn an tĩnh trong ô nhập hay lời chào. |
| **Tin nhắn** | Người dùng: bong bóng `muted` bên phải. Agent: không bong bóng, rộng hết để chứa bảng và thẻ duyệt. Lần đầu: Saella mini 56px + 3 gợi ý bấm được |
| **Đang làm** | `AgentSteps`: mỗi tool call một dòng (quay khi chạy, tick khi xong, đỏ khi lỗi), bấm để xem chi tiết |
| **Duyệt** | `ApprovalCard` cho bước bị chặn (chặn 2 hay 5 bước: chờ chốt, `decisions.md`). Dải "Needs your approval" nền `primary-soft`; thân = hành động + chi tiết + một dòng hệ quả; nút **Approve** / **Always allow this step** / **No**. Thu hồi bằng "Ask me again" dưới bước đã chạy tự động |
| **Gửi thật** | Tick xác nhận đúng số người nhận trước khi Approve. Từ 100 người nhận thì gửi thử 20 trước. Trang `/agent` và dock (9.19, 2026-12-02): không tick, nút gửi ghi đúng số ("Send to 20 first") và bấm là xác nhận |
| **Sau khi quyết** | Thẻ thu thành một dòng: tick + kết quả, hoặc "You said no. Nothing was changed." |
| **Always allow** | Bật bằng "Always allow this step" trên thẻ duyệt. Bước chạy tự động có dòng mờ "Ran without asking · Ask me again" dưới thẻ; "Ask me again" (link) thu hồi, agent lại hỏi (AC-AG-P-02) |
| **Dẫn bắt đầu** | Lần đầu sau onboarding: cửa sổ agent tự mở thread "Getting started" với lời chào + 2 lựa chọn (dẫn từng bước / tự dùng checklist). Mỗi bước một tin: "Step n of 6: <bước>. <một câu vì sao>" + nút làm ngay (đi tới màn của bước, hoặc hỏi agent) + "Skip for now". Lựa chọn là tin của người dùng; tin đã trả lời hoặc đã có tin mới thì mất nút. Bước sau chỉ gợi ý khi bước trước xong (dữ liệu chứng minh hoặc tick tay); bỏ qua hay đóng thì im lặng, không nhắc. Danh sách bước và tiến độ dùng chung với checklist Overview (`lib/mock/setup-progress.ts`, PRD AC-ORG-GS-08; lệch PRD: `decisions.md` "Dẫn bắt đầu") |
| **Lỗi** | Mất kết nối: bước đang chạy chuyển đỏ (status lỗi), Alert `destructive` "…Nothing was changed. 1 credit refunded." + "Try again" (số credit hoàn nằm trong Alert, designer 2026-11-18). Quá số bước: "Stopped for safety…". Giới hạn tần suất: dòng có thời gian chờ |

## 9.5 Màn trống
- **Cấu trúc.** Icon → tiêu đề một dòng → câu giải thích → một nút chính (+ link phụ). Không dùng nhân vật chibi.
- **Phân biệt bốn loại**, mỗi loại một nội dung: chưa có dữ liệu lần đầu / lọc không ra / không có quyền / lỗi tải.

## 9.6 Master–detail (dữ liệu cha–con)
**Dùng cho** Campaigns (campaign → template).
- **Bố cục.** Tab trạng thái có đếm, cùng hàng với tìm kiếm + lọc. Dưới là khung chia đôi: trái 280px danh sách cha (mục chọn nền `primary-subtle` + vạch `brand` bên trái), phải là chi tiết (đầu trang, `KpiStrip`, bảng con có hàng tiêu đề).
- **Trạng thái chọn** ghi vào URL (`?c=<id>`). Bộ lọc làm mất mục đang chọn thì tự chọn mục đầu.
- **Follow-up chỉ ở trang chi tiết template** (designer chốt 2026-11-13). Danh sách Templates và Campaigns không có dòng follow-up; xem và sửa lịch, follow-up ở thẻ Automation của trang template (hai tab Schedule / Follow-up: thẻ lịch gửi; bảng flow có dòng mở ra từng bước, đánh dấu "This template" ở bước của template đang xem). Tìm kiếm hay bộ lọc khớp một follow-up thì hiện template gốc của nó; số kết quả chỉ đếm template.
- **Automate nằm trong menu ⋯ của dòng** (designer 2026-11-16, ghi lại 2026-11-18): danh sách Templates và bảng template trong thẻ Campaigns giữ mục Automate trong menu ⋯, mở hộp Automate (cùng nội dung thẻ Automation); trên trang template, mục này cuộn tới thẻ Automation. Chỉ template active bấm được; template inactive thì mục khoá, lý do ghi ở cuối menu ("Mark it active in the editor to automate it."). Một icon cho Automate ở mọi nơi (`CalendarClock`).
- **Mở rộng dòng** (`renderExpanded`) chỉ khi dòng con ít và không cần đủ cột.

## 9.7 Số liệu
- **Dòng phụ dưới số KPI viết "X/Y đơn vị"** (người dùng chốt 2026-11-12): "8,479/8,675 sent", không "8,479 of 8,675 sent". Câu văn và tooltip vẫn viết chữ ("12 bounced of 120 sent").
- **Số dư credit chỉ ghi phần còn lại** (người dùng chốt 2026-11-12, ngoại lệ của quy tắc X/Y trên): "815 credits left", không "815/1,100", không "815 of 820". Vòng tròn ở sidebar tô phần đã dùng trong kỳ, số giữa vòng là % còn lại (khớp "N credits left"); còn dưới 20% thì vòng, số % và số dư màu `destructive` (designer 2026-11-16).
- **Dòng credit vào/ra** (người dùng chốt 2026-11-12): số dương (+1,000, hoàn credit) màu `success-soft-foreground`, số âm (−18) màu `destructive-soft-foreground`, giữ dấu +/− (dấu trừ thật "−"), `tabular-nums`. Chỉ dùng cho dòng chảy (bảng Usage, tóm tắt Credits used / added); số dư còn lại không tô màu.
Ngưỡng và màu: DESIGN.md mục 2 "Số liệu". Mục này quy định cách trình bày.

**Một nguồn dữ liệu.** KPI, biểu đồ và bảng chia nhỏ trong cùng một khối lọc tính từ cùng một tập dữ liệu đã lọc. Tỉ lệ tổng = tổng tử ÷ tổng mẫu, không lấy trung bình tỉ lệ từng dòng.

**KPI.** Luôn `KpiStrip`: tên, tỉ lệ, dòng đếm theo đúng mẫu số. Không icon trang trí.

| Tỉ lệ | Dòng đếm |
|---|---|
| Delivery, Bounce | "8,479 of 8,675 sent" |
| Open, Click, Reply, Unsub | "3,462 of 8,479 delivered" |

**Tỉ lệ trong bảng.**
- Mỗi tỉ lệ một cột số căn trái như mọi cột (9.1), `tabular-nums`, để so và sắp xếp được. Số đếm xám trong ngoặc ngay sau: "12.2% (93)" (chốt 2026-11-05).
- Mẫu số trong tooltip (không dùng `title=` native). Không cần cột Delivered riêng.
- Thanh phần trăm (vd. Links) = phần của tổng thật, in kèm %; không so với dòng cao nhất hay với ngưỡng. Sức khoẻ gửi thư dùng **vòng điểm 0–100** như app thật (công thức và dải màu theo app thật), không dùng thanh so với ngưỡng (người dùng chốt 2026-11-12).

**Tương tác.**
- Ô số liệu ở báo cáo bấm được, mở danh sách đã lọc tương ứng.
- Lọc theo sự kiện bằng **một dropdown** có đếm ("Opened · 1,266", mặc định "Everyone"), đặt cạnh Export và ô tìm; không bày hàng chip (người dùng chốt 2026-11-12, đổi từ chip).

**Biểu đồ theo thời gian.**
- Mỗi cột là một khoảng thời gian, cộng gộp mọi campaign trong phạm vi lọc; không bao giờ một cột mỗi campaign.
- Cỡ khoảng theo độ dài khoảng lọc:

| Khoảng lọc | Mỗi cột |
|---|---|
| ≤ 31 ngày | ngày |
| ≤ 120 ngày | tuần (T2–CN) |
| dài hơn | tháng |

- Tỉ lệ của một cột = tổng tử ÷ tổng mẫu của khoảng đó. Dưới 20 lượt gửi: cột xám, tooltip "too few to judge".
- Mỗi khoảng một ô chia đều bề ngang; cột rộng tối đa 48px, nằm giữa ô. Mỗi cột một nhãn ngay dưới ô của nó; theo ngày thì chỉ số ngày, kèm tháng ở cột đầu và ngày 1 ("Oct 5 6 … Nov 1 2 3"). Khoảng không gửi: vạch xám 2px ở đáy.
- Biểu đồ số lượng (vd. Send volume): ngày không gửi vẽ 0 để đường liền (người dùng chốt 2026-11-12, như app thật). Biểu đồ tỉ lệ: khoảng không có mẫu thì bỏ điểm, không vẽ về 0. Trục tự co theo chỉ số đang chọn.

**Biểu đồ theo campaign → template → batch.**
- Mỗi batch rơi vào cột của ngày gửi; open/reply về sau vẫn cộng về ngày gửi.
- Batch gửi trong 3 ngày gần nhất tô nhạt, tooltip "Still collecting".
- Rê vào cột liệt kê batch của cột (3 cái đầu + "+N more"); bấm cột mở danh sách batch.
- Bộ lọc Template phụ thuộc Campaign.

## 9.8 Thời gian và lên lịch
Bối cảnh: `PRODUCT.md` mục 2 (thị trường trải GMT+7 và GMT+8).
- **Hiển thị.** Mọi thời gian theo múi giờ của workspace, mặc định GMT+7 (`WORKSPACE_TZ`, `src/lib/time.ts`); không theo UTC hay máy người xem.
- **Ghi rõ múi giờ.** Thời gian gắn với một hành động (giờ gửi, lịch chạy, hạn) luôn kèm múi giờ: "9:00 AM GMT+7", không để "9:00 AM" trơn. Danh sách dày (log, cột thời gian trong bảng) ghi múi giờ một lần ở tiêu đề cột hoặc ⓘ.
- **Lên lịch gửi.** Một ô chọn múi giờ (app thật lưu `timezone` riêng cho từng automation). Mặc định theo nước đích của campaign khi campaign chỉ nhắm một nước, còn lại theo workspace. Không gửi theo giờ địa phương từng người nhận: trong SEA chênh lệch chỉ 1 giờ, không đáng độ phức tạp.

Các mục 9.9–9.14 viết ngày 2026-11-10 từ PRD (các module Contacts, Email Campaigns, AI Agent, Organization, Notification, Language, Billing, Onboarding) và app thật (Repo). Mỗi quy tắc ghi nguồn; chỗ PRD và app thật đều không nói thì để ở "Chưa chốt" của `decisions.md`, không tự quyết ở đây.

## 9.9 Chọn khung hiển thị

| Khung | Dùng khi | Ví dụ |
|---|---|---|
| **Trang riêng** | Đối tượng có nhiều phần hoặc tab, cần link để chia sẻ, hoặc là luồng dài | Chi tiết và trình soạn template, tạo batch, báo cáo batch, Leads (app thật: đều là trang) |
| **Sheet** (trượt bên phải) | Xem nhanh một dòng mà không rời danh sách | Chi tiết contact, công ty. PRD và app thật chưa có màn chi tiết; đây là cách của DS mới |
| **Dialog** | Tạo hoặc sửa ít trường; việc ngắn có điểm kết thúc rõ | Thêm/sửa contact, import (có bảng xem trước bên trong), tạo campaign, chọn template, share, automate, export (PRD Contacts CON-SEQ-003/004; app thật) |
| **AlertDialog** | Xác nhận trước hành động khó rút lại (mục 9.10) | Xoá, vô hiệu thành viên, chuyển admin |
| **Popover / DropdownMenu** | Lựa chọn nhỏ gắn với một nút | Thông báo, ngôn ngữ, menu ⋯ thao tác dòng, bộ lọc |
| **Màn khoá toàn trang** | Người dùng chưa được vào workspace | Domain email đã thuộc org khác: màn khoá, "không phải banner" (PRD Organization AC-ORG-J-02) |
| **Panel agent / modal giữa** | Agent | Panel phải 320–900px (AC-AG-C-02); modal giữa khi Guided start (AC-AG-GS-01) |

- Bấm dòng của đối tượng có trang riêng thì sang trang đó; thao tác phụ trên dòng nằm trong menu ⋯.
- Không mở dialog chồng dialog. Việc cần thêm bước thì chuyển thành trang hoặc dùng `Stepper` trong cùng dialog (**ĐX**).

## 9.10 Phản hồi và xác nhận

- **Màn hình thấp:** Dialog/AlertDialog cao tối đa `100dvh − 2rem`, nội dung cuộn bên trong, chân nút dính đáy nên nút luôn bấm được (`components/ui/dialog.tsx`, `alert-dialog.tsx`; lỗi người dùng báo 2026-11-12).

| Kênh | Dùng khi | Nguồn |
|---|---|---|
| **Toast** (`sonner`) | Báo kết quả ngắn của một hành động: đã lưu, đã xoá, lỗi không chặn việc khác | App thật: `message.*` là kênh chính |
| **Alert** trong trang | Tình trạng kéo dài, cần người dùng biết hoặc xử lý: chưa có sender được xác minh, vượt hạn mức gửi, không có quyền quản lý domain, tải lỗi + nút Retry | App thật: `EmailCampaignBoard`, `EmailBatchWizard`, `EmailDomainsManager`, `CompaniesTable` |
| **Lỗi dưới trường** | Giá trị nhập sai (mục 9.11) | |
| **Thông báo (chuông) + email** | Sự kiện xảy ra khi người dùng không ở màn đó: tự dừng gửi, domain lỗi hoặc xác minh xong | PRD Master v1.3.9, v1.4.8; app thật `domain-recheck.ts` |

**Câu chữ.** Lỗi nói chuyện gì xảy ra và cách sửa, không chung chung (PRD AC-EC-I-04); bị giới hạn tần suất thì nói rõ và cho biết thử lại khi nào (AC-CON-B-04, AC-AG-W-05); không đổ lỗi cho người dùng (BR-RULE-EM-16).

**Xác nhận trước khi làm** (`AlertDialog`, nút xác nhận `destructive`, nút huỷ `outline`). Câu hỏi nêu đúng hệ quả, không chỉ "Are you sure?":
- Xoá contact (PRD AC-CON-D-01), template, schedule hoặc flow.
- Xoá campaign: nói rõ template của nó bị xoá theo.
- Gỡ lời mời, vô hiệu thành viên (vô hiệu rút lại được, AC-ORG-U-04).
- Gỡ domain: liệt kê sender bị ảnh hưởng, nút "Remove anyway" / "Keep it" (app thật `EmailDomainsManager.tsx`).
- Chuyển quyền admin: gõ lại tên để xác nhận, kiểu GitHub (AC-ORG-U-06).
- Duyệt yêu cầu tham gia: nhắc lại dữ liệu nào sẽ bị xoá (AC-ORG-U-03).
- Gửi batch: bước Review nêu số người nhận cuối cùng và chi phí trước khi gửi (PRD Master v1.1.9, BAT-CREATE-001).

**Hoàn tác (undo).** PRD và app thật đều chưa có cho dữ liệu, nên không hứa "Undo" trong toast. Xoá campaign là xoá mềm (AC-EC-C-03) nhưng chưa có giao diện khôi phục.

**Thay đổi chưa lưu.** Rời trình soạn hoặc Settings khi còn thay đổi: hỏi **Save** / **Discard** / **Keep editing** (app thật `EmailDomainsManager.tsx`, `EmailTemplateEditor.tsx`). Dùng `UnsavedDialog` + `useLeaveGuard` (`lib/leave-guard.ts`): chặn mọi đường rời trang (link, nút ← trên thanh trên, Back của trình duyệt, đóng tab). Thứ tự nút (chốt 2026-11-14): **Discard** đứng riêng bên trái; **Keep editing** + **Save** đứng cạnh nhau bên phải, Save là nút chính; mở hộp không hiện viền focus trên nút nào.

- **Chân hộp có từ 3 nút** (người dùng chốt 2026-11-11): Cancel tách sát mép trái (`sm:mr-auto`), các nút hành động gom bên phải, nút mạnh nhất ngoài cùng. **Ngoại lệ** (2026-11-18): hộp có một nút làm mất dữ liệu (Discard, Delete…) thì nút đó tách bên trái, Cancel/Keep editing đứng cạnh nút chính bên phải (như `UnsavedDialog`, Delete follow-up). Hộp 2 nút giữ nguyên: Cancel cạnh nút chính, cả hai bên phải.
- **Bấm ra ngoài là đóng** (người dùng chốt 2026-11-11): mọi Dialog và AlertDialog đóng khi bấm nền mờ hoặc Esc, tính như Cancel. Vì vậy "đóng" không bao giờ được làm thay đổi dữ liệu. **Ngoại lệ** (2026-11-18): đang lưu hoặc đang import thì chặn đóng (Esc, bấm ngoài, nút X) cho tới khi xong (9.14).

## 9.11 Form và kiểm lỗi

- **Khi nào kiểm.** Kiểm khi rời trường (như 9.2) và khi bấm lưu; lỗi hiện ngay dưới trường, viền `destructive`. Bấm lưu khi còn lỗi thì đưa focus về trường lỗi đầu tiên (**ĐX**; app thật kiểm khi gõ, mặc định của antd).
- **Giới hạn độ dài.** Trường ngắn (tên, tiêu đề) dùng giới hạn cứng. Trường dài (hướng dẫn agent, 4,000 ký tự, AC-AG-I-01) **không cắt ngầm**: hiện bộ đếm "n / 4,000", vượt thì báo lỗi và khoá nút lưu (app thật `AgentSettingsSection.tsx`).
- **Giới hạn số lượng** (số domain, sender, thành viên, dòng import, dung lượng file): nói trước khi người dùng chạm tới, vd. "Up to 1,000 rows, 5 MB" ngay ở ô chọn file. Khi đã đầy, nút thêm khoá kèm tooltip nói lý do (app thật: nút Add domain).
- **Trùng lặp.** Contact trùng email + công ty thì **cập nhật** bản cũ, không tạo bản mới (PRD AC-CON-M-02, AC-CON-I-04); giao diện nói rõ điều này ở bước xem trước import và khi lưu.
- **Import.** Luôn có bước xem trước trước khi ghi (AC-CON-I-02); dòng lỗi hoặc bị bỏ qua được liệt kê kèm lý do. Bước review (2026-11-12): số đếm nói một lần ở mô tả hộp (mới + cập nhật), lỗi là một cảnh báo có số dòng + tải file lỗi, lý do từng dòng nằm ở cột Result của bảng, dòng lỗi xếp lên đầu; không thêm dải số liệu hay chú thích cuối hộp. Dòng trùng trong file gọi một tên "Merged" ở cả bước review và màn kết quả; màn kết quả nói số lỗi một lần (ô Errors) + một dòng ngắn kèm "Download error file" (designer 2026-11-18).
- **Lưu lỗi.** Giữ nguyên dữ liệu đã nhập và ở lại bước hiện tại (PRD Onboarding AC-ONB-W-04).

- **Lỗi không đổi màu nhãn** (người dùng chốt 2026-11-11): chỉ viền ô nhập và dòng lỗi (`FieldError`) đỏ; nhãn giữ màu chữ thường.

## 9.12 Quyền và giới hạn

**Vai trò** (PRD Organization; app thật `UsersSection.tsx`, `template-permissions.ts`):
- Workspace: một **Admin** (BR-RULE-ORG-03) và các **Member**. Trạng thái thành viên: Invited, Requested, Active, Disabled.
- Template: **Owner**, **Admin** (mọi quyền, kể cả chuyển owner), **Shared** (sửa, lên lịch, gửi, copy), **Viewer** (xem và copy).

**Không được làm thì khoá, không ẩn** (PRD Master v1.3.2: "shown disabled, never hidden"; app thật cũng ghi rõ quy tắc này):
- Nút khoá (`disabled`) kèm tooltip nói **lý do và ai làm được**: "Only the owner (linh@…) can share", "Admin only". Nút `disabled` không nhận rê chuột, nên bọc nó trong một `span` để tooltip vẫn hiện.
- Viewer vẫn mở được template và các dialog liên quan, mọi chỗ ghi đều khoá, có nút **Copy** (AC-EC-TO-03).
- **Ngoại lệ được ẩn:** cả khu vực chỉ dành cho admin, vd. tab Users trong Settings (AC-ORG-U-01). Thay vì để trống, khu vực bị ẩn có một `Alert` nói vì sao (app thật: quản lý domain khi không có quyền).

**Giới hạn gói, credit, hạn mức gửi:**
- Hiện phần còn lại trước khi chạm giới hạn. Khi chạm: `Alert` nói chuyện gì xảy ra và cách mở khoá, vd. "Shared-domain monthly limit reached. Verify your own domain to send more." (app thật `api/email/send/route.ts`).
- Gửi vượt hạn mức ngày: phần dư dời sang ngày sau, không tính là lỗi (AC-EC-W-03); giao diện ghi rõ "deferred", không tô đỏ.
- **Seat** (designer 2026-11-18): 10 mỗi workspace, tính người active + invited (PRD Master v1.1.7; app thật `MAX_MEMBERS_PER_ORG`). Mọi hành động chiếm seat (Invite, Approve, Enable) khoá khi đủ, tooltip "All 10 seats are used."; yêu cầu tham gia chưa duyệt không chiếm seat.
- **Chưa có admin** (domain chưa ai claim, designer 2026-11-18): khu vực admin vẫn hiện, mọi quyết định cần admin khoá kèm "No admin yet. Verify the domain to become admin.", trên cùng là `Alert` dẫn sang Domain.
- **Lý do đúng nguyên nhân** (2026-11-18): khi việc bị chặn vì cấu hình (domain chưa xác minh), câu báo nói cấu hình đó và dẫn tới chỗ sửa ("Domain not verified: sending is off." + Go to Domain), không mượn câu của nguyên nhân khác (tỉ lệ bounce) và không đưa nút không sửa được (Resume).
- Hết credit: mục 9.18.

## 9.13 Định dạng, cắt chữ, ngôn ngữ

- **Tiêu đề trang luôn có dòng mô tả** (người dùng chốt 2026-11-12): `PageHeader` bắt buộc một dòng dưới tiêu đề: `description` (một câu ≤12 từ nói trang này để làm gì) hoặc, ở trang chi tiết, dòng thông tin riêng (badge trạng thái, chiến dịch…) qua `children`. Không thêm dòng chỉ lặp thứ đã có trên trang (vd. subject đã ở thẻ Content). Thẻ (card) bên trong thì không bắt buộc.
- **Không lặp thông tin:** breadcrumb chỉ liệt kê trang cha; tên trang đã là tiêu đề ngay dưới nên không lặp lại trong breadcrumb (`PageHeader`, người dùng chốt 2026-11-12).

**Ngôn ngữ** (PRD Language):
- Thứ tự chọn: cài đặt của người dùng → ngôn ngữ trình duyệt → English (BR-RULE-LNG-01). Chuỗi chưa dịch rơi về English (BR-RULE-LNG-04).
- Nội dung campaign và email **không bao giờ tự dịch** (BR-LNG-02). Agent trả lời theo ngôn ngữ tin nhắn gần nhất của người dùng (EC-LNG-01).
- Thiết kế cho chữ dài hơn tiếng Anh: tiếng Việt thường dài hơn. Nút, tab, cột không đặt bề rộng cố định theo chữ tiếng Anh; nhãn dài thì xuống dòng hoặc cắt theo quy tắc dưới đây, không chồng lên nhau.

**Ngày giờ.** Theo mục 9.8. Chỉ format qua helper chung (`src/lib/time.ts`), không tự viết format trong màn; app thật dùng 5 kiểu format khác nhau, DS mới chỉ một bộ. Thông báo và thread agent dùng thời gian tương đối ("7 h ago", PRD Notification, AC-AG-T-02).

**Số.** Dấu phẩy ngăn nghìn: "2,500". Tiền: USD, hai chữ số thập phân (PRD Billing). Badge đếm quá 9 hiện "9+" (PRD Notification).

**Chưa biết, chưa có.** Không bao giờ hiện "0" cho thứ chưa biết (PRD Master v1.6.8; DESIGN.md mục 2 "Bảng"). DNS chưa kiểm hiện "Unknown", không hiện "Missing" (EC-EC-33). Dưới 20 lượt gửi: DESIGN.md mục 2 "Số liệu".

**Che thông tin.** Email, số điện thoại, website của công ty bị che đến khi mở khoá (PRD Contacts AC-CON-B-02). Việc che làm ở server (BR-RULE-CON-01); giao diện chỉ hiện chuỗi đã che, kèm hành động Unlock và chi phí.

**Cắt chữ.**
- Một dòng, "…" ở cuối, tooltip hiện đủ khi rê chuột hoặc Tab tới (app thật `CompaniesTable.tsx`).
- **Tooltip luôn dùng `Hint`** (`components/saella/hint.tsx`, bọc Tooltip của shadcn), không dùng `title=` native: nó hiện chậm, không theo token, không mở bằng bàn phím. Hint mang thông tin cần thiết trên phần tử không bấm được (vd. icon "Email on file") thì thêm `tabIndex={0}`. Ngoại lệ duy nhất: chữ bị cắt dùng `title=` lặp lại đủ chữ.
- **Mục trong menu luôn một dòng** (người dùng chốt 2026-11-11): `DropdownMenuContent` rộng theo nội dung (`w-max`, tối đa 320px), không theo nút mở; nhãn mục ngắn để không phải xuống dòng.
- **Tooltip và ⓘ phải ngắn: người dùng không đọc đoạn dài** (người dùng chốt 2026-11-11). Tooltip (`Hint`): một câu, tối đa ~12 từ. ⓘ: tối đa 3 gạch, mỗi gạch một dòng ngắn (~6 từ), tổng ~20 từ; không tiêu đề lặp lại nhãn đã có. Chỉ giữ điều người dùng cần để quyết định hoặc tránh lỗi; bỏ cách hệ thống chạy, ngoại lệ hiếm, lịch sử. Dài hơn thì cắt bớt, đưa vào trang con hoặc link "Learn more", không nhồi vào ⓘ.
- Cột tên chính không bị bóp khi thêm cột; dòng phụ trong bảng cắt trước, tên cắt sau.
- URL dài cắt ở giữa, giữ tên miền và phần cuối (**ĐX**). Email cắt ở phần tên, luôn giữ "@tên miền" (designer 2026-11-18, bảng Leads). Ô bảng không đặt `max-w` cố định cho chữ: bảng `table-fixed` chia bề rộng cột, chữ lấp đầy cột rồi mới cắt.

## 9.14 Việc chạy lâu

| Việc | Hiển thị | Nguồn |
|---|---|---|
| **Import contact** | Trong dialog: tiến độ theo từng dòng (đang lưu, xong, lỗi). Không đóng được khi đang lưu; xong thì tóm tắt "Saved X, failed Y" + danh sách lỗi. Chạy lại bỏ qua dòng đã lưu. Đóng trình duyệt là dừng: nói rõ điều này khi đang chạy | PRD CON-SEQ-004; app thật `EmailContactsList.tsx` |
| **Xác minh domain** | Tự kiểm ở nền, kèm nút "Re-check"; trạng thái riêng từng DNS record; không chặn danh sách (AC-EC-D-03/04, AC-EC-DV-03). Xong hoặc lỗi thì báo qua chuông | PRD Email Campaigns; app thật `domain-recheck.ts` |
| **Gửi batch** | Xếp hàng xong chuyển sang báo cáo; báo cáo hiện số theo trạng thái (BAT-VIEW-001). Tự dừng thì báo qua chuông + email cho admin | PRD Email Campaigns, Master v1.4.8 |
| **Agent** | Danh sách bước chạy, mỗi bước có thời gian (AC-AG-S-02/03); sau 15 giây chưa phản hồi thì hiện cảnh báo (AC-AG-T-05) | PRD AI Agent |
| **Export** | Dialog chọn số dòng (có trần), tải xuống ngay, toast kết quả. Thứ tự dòng theo cách bảng đang sắp xếp (designer 2026-11-18) | App thật `CompaniesExportButton.tsx` |

- Không hứa "we'll notify you when done" cho import và export: PRD và app thật chưa có thông báo cho hai việc này.
- Việc chạy quá lâu hoặc hết giờ: nói cho người dùng biết, không để họ chờ mãi (PRD Master v1.4.8, EC-AG-28).

## 9.15 Chữ trên màn (chốt 2026-11-10)
Lỗi hay gặp: agent đọc PRD và code rồi đưa hết lên màn, làm màn rối và che mất thông tin chính. PRD và code là để hiểu **cách màn hoạt động**, không phải danh sách thứ cần hiện.

**Việc kỹ thuật cho người không kỹ thuật** (người dùng chốt 2026-11-12): một câu kết luận trên đầu ("Ready to send…"), mỗi mục gọi bằng việc nó làm cho người dùng ("Signs your emails") kèm tên kỹ thuật xám bên cạnh, chuỗi thô (bản ghi DNS, ID) ẩn sau "Show …" và mở sẵn chỉ khi mục đó đang lỗi; trạng thái là hành động ("Done", "Not found yet", "Works · Make it stronger"). Mẫu: Settings › Domain › Records.

**Phép thử cho mỗi chữ trên màn:** "người dùng **làm gì** với thông tin này?" (quyết định, bấm, so sánh, sửa). Không trả lời được thì bỏ; trả lời được nhưng hiếm khi cần thì đưa vào tooltip, ⓘ, sheet chi tiết hoặc trang con.

| Không hiện | Thay bằng |
|---|---|
| Dữ liệu thô của hệ thống: prompt, ID, mã lỗi, JSON, tên API, tên biến, tên bảng | Tên người dùng hiểu ("Question to the agent"); chi tiết thô chỉ trong sheet chi tiết nếu thật sự cần |
| Giải thích cách hệ thống tính hoặc chạy ("Rates are computed over delivered…") | Không ghi; cần thì một câu trong ⓘ |
| Quy tắc nghiệp vụ viết thành câu ("Only the owner can share…") đặt sẵn trên màn | Thể hiện bằng UI: nút khoá + tooltip khi người dùng chạm tới (mục 9.12) |
| Cùng một số liệu nói 2–3 lần (thẻ KPI + chip + bảng) | Nói một lần, ở chỗ người dùng nhìn đầu tiên |
| Khối chỉ có một mục (vd. "By member" khi workspace có một người) | Bỏ khối; hiện lại khi có từ hai mục |
| Giờ có giây, ngày dạng số "11/4/2026" | Mục 9.13: "Nov 4, 2:28 PM" |
| Nhãn ghép nhiều thứ ("Campaign, Template, Email draft") | Một nhãn chính; phần còn lại vào dòng phụ hoặc chi tiết |

**Giới hạn chữ:**
- Mô tả dưới tiêu đề trang: tối đa **một dòng**, chỉ khi tiêu đề chưa đủ rõ; thường thì bỏ. Nói trang dùng để làm gì; không lặp lại tiêu đề, không kể lại các tab hay bước của stepper bên dưới (designer 2026-11-18; vd. Posts "Plan, publish and measure your social posts.").
- Mỗi dòng bảng tối đa hai tầng chữ (DESIGN.md mục 2); dòng phụ không lặp lại cột khác.
- Nhãn nút: động từ + đối tượng, 1–3 từ ("Export report", không "Click here to export your report").
- Màn trống: tiêu đề một dòng + một câu (mục 9.5).

**Ưu tiên trên một màn:** một câu hỏi chính của người dùng, tối đa ba thông tin chính trả lời câu hỏi đó ở phần trên màn; mọi thứ khác lùi xuống dưới hoặc vào chi tiết.

## 9.16 Quy ước lấy từ Studio Admin (chốt 2026-11-10)

Người dùng chốt lấy Studio Admin (`D:\Workspace\Saella\Studio Admin`, trang `src/app/(main)/dashboard/`) làm chuẩn cho bố cục, cách thể hiện element và mật độ (CLAUDE.md bước 4). Bảng dưới là các quy ước chung rút từ Studio Admin; màn có trang mẫu tương ứng thì theo trang mẫu. Màu, font, bo góc và logic số liệu vẫn theo Saella.

| Chủ đề | Quy ước |
|---|---|
| Đầu trang | Tiêu đề 24px nét 500 chữ thường (`DESIGN.md` mục 5); mô tả `text-sm` `muted-foreground` ngay dưới. Nút `size="sm"` (28px) bên phải: outline trước, nút cam cuối |
| Nhịp khoảng cách | Khối trên trang cách 16px, từ `md` 24px. Trong card và toolbar: 8–12px |
| Bảng | Cột chia bằng đường kẻ dọc mảnh (`border-r border-border/50`, cột cuối không kẻ). Ô lề 16px, hàng ~48px, tên cột 500 màu chữ chính không nền, rê chuột `muted/50`. Dòng hai tầng: tên `font-medium`, dòng phụ `text-sm muted-foreground` |
| Thao tác dòng | Nút icon ghost "⋯" ở cột cuối, menu `align="end"`; cột thao tác căn phải |
| Phân trang | 50 dòng mỗi trang, **không có "Rows per page"** (designer 2026-11-18: mọi bảng); chân bảng "1 – 50 of N" + nút trang; chỉ hiện khi dài hơn một trang. Chọn hết qua "Select all N matching" |
| Bảng trống | Một dòng "No results." căn giữa khi lọc không ra; chưa có dữ liệu thì theo mục 9.5 |
| Ô tìm | `InputGroup` có icon kính lúp, rộng ~256px |
| Form | Nhãn nằm trên trường; trường rộng hết khung, khung form tối đa ~512px (`max-w-lg`); hai trường ngắn đứng cạnh nhau `grid sm:grid-cols-2 gap-4` |
| Chân dialog, sheet | Nút căn phải: Cancel (outline) trước, nút chính sau |
| Biểu đồ | Luôn nằm trong Card có tiêu đề, điều khiển (chọn kỳ…) ở `CardAction`. Không vạch dọc, không vạch chia trục; chữ trục `text-xs` `muted-foreground`; tooltip dạng `indicator="line"` |
| Chọn kỳ | Một nút `outline size="sm"` ở góc phải ghi kỳ đang chọn, mở một popover: các kỳ có sẵn bên trái (bấm là áp dụng, đóng), "Custom range" lịch 2 tháng bên phải, Apply mới áp dụng; không chọn được ngày tương lai (như app thật; mẫu: `PeriodPicker` ở Overview) |
| Dropdown | `align="end"`, rộng 160–192px (`w-40`, `w-48`) |

## 9.17 Chờ tải (ĐX 2026-11-11)
Trang có dữ liệu nặng không được để màn trắng. App thật chỉ có `loading.tsx` ở các route Email, dùng skeleton chung của antd không khớp bố cục. Bản mới: khung trang hiện ngay, mỗi khối dữ liệu tự tải và báo tiến độ theo thời gian chờ. Demo: Overview và Leads › Self-upload, thêm `?slow=1` hoặc `?slow=fail` vào URL.

| Mốc | Hiển thị |
|---|---|
| **0s** (bấm link) | Thanh mảnh 2px màu `brand` chạy ở mép trên (`RouteProgress`); mục sidebar vừa bấm sáng ngay, không chờ route |
| **~0.3s** (route hiện) | `PageHeader`, tab, ô tìm, bộ lọc, nút hiện thật; vùng dữ liệu là skeleton đúng hình khối thật. Khối nào xong trước hiện trước |
| **1s** (chốt 2026-11-14) | Hộp trạng thái đè giữa skeleton: bước đang làm + thanh tiến độ + phần trăm, để người dùng biết phải chờ bao lâu (data thật tải lâu hơn bản demo). **Đếm được** (dòng về theo từng trang): % thật, "1,500 / 4,675 contacts · 32%". **Không đếm được** (số liệu tổng hợp, biểu đồ, AI viết): % ước tính theo thời gian thường mất, ghi "~" và "usually ~8s"; tới thời gian thường mất là ~90%, sau đó nhích dần tối đa 95% và đổi thành "taking longer than usual"; không bao giờ 100% khi dữ liệu chưa về |
| **15s** | Alert `warning` đè lên skeleton: "Still loading …" + **Retry**; yêu cầu vẫn chạy, dữ liệu về thì hiện luôn |
| **Lỗi** | Alert `destructive` thay chỗ khối đó + **Retry**. Khối đã tải giữ nguyên |
| **Quay lại trong phiên** | Hiện ngay bản trước, kèm "Updating… · Updated 2 min ago" ở thanh công cụ hoặc dòng đếm; không xoá trắng |

**Quy tắc.**
- Skeleton khớp bố cục thật để dữ liệu về không làm nhảy trang: cùng số ô KPI và cỡ ô (cả dòng ghi chú), biểu đồ là một khối cùng chiều cao, bảng có tên cột thật, đúng số cột, độ rộng cột và chiều cao hàng, khoảng 5–8 hàng (bảng top 5 thì 5).
- Mỗi khối dữ liệu một vùng tải riêng (`SectionLoader`), khoá theo bộ lọc nó phụ thuộc; khối nhanh không chờ khối chậm. Khung card (tiêu đề, mô tả) hiện thật, chỉ phần thân là skeleton.
- Bộ lọc cần dữ liệu mới có lựa chọn (vd. Tag) vẫn hiện tại chỗ, tạm `disabled`.
- Vùng đang tải có `aria-busy`; dòng trạng thái là `aria-live="polite"`. Thanh trên cùng `aria-hidden` (Next tự đọc tên trang mới).
- Giảm chuyển động: thanh trên cùng đứng yên đủ bề ngang, skeleton và spinner không nhấp nháy.
- Chữ: nói bước đang làm ("Calculating delivery and open rates…", "Ranking campaigns and templates…"), có số thì nêu số; không "Please wait". Lỗi theo mục 9.10.
- Dưới 1 giây không hiện gì ngoài skeleton (lần tải nhanh không bị nháy thanh).
- Chữ trạng thái chỉ nói bước đang làm; thời gian và % do `LoadingStatus` tự hiện, không viết "can take up to 20 seconds" vào chữ.
- Thời gian ước tính: production lấy từ các lần tải trước của khối đó; demo dùng độ trễ giả lập.

**Component.** `RouteProgress` (gắn một lần ở `app/layout.tsx`), `useSectionLoad` + `SectionLoader` (`section-loader.tsx`), `LoadingStatus`, `SectionStalled`, `SectionError`, `UpdatedIndicator` (`loading-status.tsx`), `Skeleton` của shadcn. Chế độ chậm giả lập: `lib/mock/delay.ts`.

## 9.18 Chi credit cho một hành động (ĐX 2026-11-12)

Theo app thật #116 (`useCompanyUnlock.tsx`, `api/companies/unlock` + `unlock/quote`) và PRD-05 (1 credit mỗi công ty, đã unlock thì không tính lại). Mẫu: Leads › Find companies (`components/features/unlock-dialog.tsx`, `unlocks.ts`).
- **Một đối tượng:** nút ghi giá ngay trên nhãn ("Unlock · 1 credit", icon khoá có tooltip "Unlock for 1 credit"), bấm là làm, không hỏi lại.
- **Nhiều đối tượng:** nút trên thanh chọn ghi tổng giá ("Unlock · 5 credits", là nút cam đặc của trang khi đang chọn); bấm → `AlertDialog` hỏi "Unlock N companies?", chỉ ghi Cost, không hiện số dư sau khi chi (người dùng chốt 2026-11-14), nút xác nhận `default` ghi lại giá. Mục đã có thì không tính, câu mô tả nói số được miễn; mục không unlock được (công ty không có email) thì câu mô tả nói số bị bỏ qua ("17 have no email and aren't unlocked").
- **Unlock ở chỗ cần dữ liệu** (designer 2026-11-16/17, thay "chỉ tiêu credit ở Leads" 2026-11-12): New batch › Recipients có công tắc Unlocked | Locked; Locked là công ty còn khoá khớp campaign (email che). Tick rồi "Unlock · $…" là mở ngay (cùng hộp xác nhận như Leads), hoặc để tới Send now: hộp hỏi cả bước "Unlock 3 and send to 20 companies?", nút "Unlock and send" (designer 2026-11-18). Chỉ phần unlock tính credit, gửi miễn phí (PRD-05); Save draft không unlock gì. Schedule unlock theo từng lượt chạy (`decisions.md`). Thiếu credit cho phần đã tick: dòng chặn ở chân bước kèm link "Top up credits" mở hộp Top up tại chỗ (designer 2026-11-18). Không công ty đã unlock nào khớp: màn trống với "Show locked matches" và "Use Self-upload".
- **Số dư một nguồn:** mọi chỗ hiện hoặc trừ credit đọc cùng một số dư (mock: `lib/mock/credits.ts`), nên ô credit ở sidebar giảm ngay sau khi tiêu.
- **Không đủ credit:** không làm phần nào (tất cả hoặc không). `AlertDialog` "Not enough credits": cần bao nhiêu, đang có bao nhiêu; nút "Top up credits" mở hộp Top up ngay tại chỗ (`components/features/top-up-dialog.tsx`: gói + số lượng, thanh toán qua Stripe), không đưa người dùng sang Billing rồi quay lại (designer 2026-11-17). Hộp Top up chọn sẵn gói nhỏ nhất đủ bù phần thiếu (prop `need`, mô tả "you need N more"; thiếu hơn gói lớn nhất thì tăng số lượng). Trả xong thì quay về đúng chỗ đang làm: Unlock (Leads, New batch) hiện lại hộp xác nhận "Unlock N companies?" với số dư mới, bấm một lần nữa là xong; Export (Leads › Unlocked) giữ hộp Export và số dòng đã nhập, nút Export bấm được ngay. Hủy Top up thì về lại "Not enough credits".
- **Ai mua được:** mọi thành viên đã đăng nhập (designer 2026-11-18, PRD-05 BILL-SEQ-003); đổi gói và Stripe portal chỉ admin.
- **Các lối mua credit khác:** "Top up credits" ở ô credit cuối sidebar mở cùng hộp Top up (không có `need`); schedule chờ credit có "Buy credits" trên thẻ (hộp Top up theo từng lượt, `runCosts`); thông báo chuông "A schedule is waiting for credits" mở thẻ Automation của template đó (`/templates/<id>#automation`), nơi có Buy credits. Settings › Billing vẫn là chỗ xem plan, gói và lịch sử credit; mua gói ở Billing cũng mở chính hộp Top up này (designer 2026-11-18, bỏ thanh kéo riêng). Giá trong hộp theo gói tháng đang dùng, cùng nguồn với Billing (`usePlanTier`, `lib/mock/pricing.ts`).
- **Sắp hết credit** (designer 2026-11-18): một quy tắc cho mọi chỗ cảnh báo: còn dưới 20% credit của kỳ (`creditStanding` / `useCreditStanding`, `lib/mock/credits.ts`). Ô credit ở sidebar chuyển đỏ, Billing hiện `Alert` "You're running low on credits" kèm credit tháng sau; không dùng ngưỡng số dư cố định.
- **Xong:** toast "N companies unlocked · X credits left"; dữ liệu hiện đầy đủ tại chỗ, đánh dấu đã mở (badge `success` "Unlocked" trong sheet).
- Không có gì để mua (đã mở hết, hoặc không có dữ liệu ẩn): nút khoá kèm tooltip lý do (mục 9.12).
- **Agent** (designer 2026-11-18; PRD-05 "Billable AI actions", PRD-03 AC-AG-W-01..03; app thật nhánh development `lib/credits/agent-actions.ts`, `agent-billing.ts`). Mẫu: `components/features/agent-chat/` (`data.ts` `BillableAction`, `agent-chat-provider.tsx`).
  - **Giá:** 1 credit mỗi hành động. Câu hỏi (trả lời, số liệu, tìm công ty), dashboard, lọc người nhận: một lần mỗi lượt; câu hỏi chỉ tính khi lượt không có hành động tính tiền nào khác. Viết nội dung template: mỗi template. Tạo campaign, template, schedule, follow-up: mỗi cái tạo ra (template tạo kèm nội dung = 2). Gửi: mỗi batch gửi đi (gửi 20 người trước rồi phần còn lại = 2 batch). File báo cáo người dùng yêu cầu: mỗi file. Miễn phí: chạy thử (dry run), lượt dừng chờ duyệt, điều hướng, ghi nhớ, xoá, kích hoạt template; một tool chạy nhiều lần cho cùng một việc vẫn là 1 credit.
  - **Trừ trước khi chạy**, qua `spendCredits` (ô credit sidebar và Billing › Usage dòng "Agent actions · …" cập nhật ngay). Lượt trừ cả hành động nó tự làm lẫn bước duyệt chạy không hỏi (Always allow); bước chờ duyệt trừ khi bấm Approve.
  - **Báo giá trước:** thẻ duyệt có bước tính tiền ghi "Costs 1 credit ($0.09)" cạnh nút (giá theo gói, `creditsUsd`); bước miễn phí không ghi. Duyệt xong dòng thu gọn ghi thêm "· 1 credit used".
  - **Sau mỗi lượt:** một dòng 12px `muted-foreground` ở **cuối lượt** (sau mọi phần của lượt: chữ, bảng, thẻ duyệt), đếm mọi bước trong lượt kể cả bước chạy sau thẻ duyệt tự động, "5 steps · 5.0s · 3 credits used" (designer 2026-11-18; không hiện token, mục 9.15); rê hoặc Tab vào số credit thì tooltip kể từng thứ ("Campaign, Template, Email draft: 1 credit each"). Lượt không tốn gì: "No credits used".
  - **Không đủ credit:** lượt (hoặc bước duyệt) không chạy gì; panel hiện dòng nền vàng "Not enough credits. This needs N credits, you have M. Nothing was done." + "Top up credits" mở hộp Top up tại chỗ (`need` = phần thiếu). Trả xong dòng đổi thành "Credits added…" + "Try again" (chạy lại lượt); bước duyệt thì bấm Approve lại trên thẻ.
  - **Hoàn credit:** lượt lỗi giữa chừng hoặc bị bấm Stop được hoàn đủ qua `addCredits` (`kind: "refund"`, "Agent prompt failed" / "Agent prompt stopped", Usage ghi Refunded). Lượt lỗi: "1 credit refunded." nằm trong Alert lỗi, bước hỏng chuyển đỏ, dòng cuối lượt chỉ còn số bước và thời gian (designer 2026-11-18); lượt bị Stop: dòng cuối lượt ghi "1 credit refunded". Thử: gõ "offline" trong panel; `?credits=0` khi tải trang để thử thiếu credit.
  - **Trong chat agent `/agent` và dock: hạn chế nói giá** (sếp/designer 2026-12-02: người dùng nhìn vào giá thì ngần ngại; luồng 5 bước sau họp 2026-12-02). Không có số tiền ($) nào trong chat. Trong việc outreach, credit **chỉ nói một lần trước khi gửi**: hàng Cost của thẻ Plan ("50 credits for this first batch"), và hàng Cost của thẻ Next batch. **Chỉ trừ khi gửi**: bấm "Send to 50 hotels · Tue 8:30" ở thẻ duyệt email là unlock email của đợt đó và trừ 1 credit mỗi công ty (gửi miễn phí), tất cả hoặc không; thiếu thì nút gửi tắt, dưới là "Not enough credits. You have N." + Top up tại chỗ. Không có câu hỏi unlock riêng. Ngoài việc outreach vẫn ghi giá ở chỗ đồng ý chi: unlock của dock CRM, nút "Unlock · N credits" của modal danh sách. Không ghi giá ở dòng quyết định, dòng kết quả việc, lời agent hay tin báo lại. Hai ý "Báo giá trước" và "Sau mỗi lượt" ở trên không áp cho chat này. Số dư ở thanh trên và Billing vẫn cập nhật ngay khi trừ.
- **Billing:** ⓘ chi phí ghi "Agent action: 1 credit, refunded if it fails", khớp mục này.

## 9.19 Agent chạy trọn một việc: trang `/agent` (2026-11-26, làm lại theo góp ý họp 2026-11-26)
**Luồng 5 bước (storyboard sau họp 2026-12-02, thay luồng hỏi mục tiêu → hỏi khách sạn → đề xuất → unlock → duyệt Day 1 → duyệt từng follow-up).** Kim chỉ nam: đo bằng **số khách trả lời**, không bằng số khách sạn tìm được; mỗi màn **một quyết định, một nút chính**; danh sách là bằng chứng, mở khi cần ("See list"), không phải chỗ làm việc; cùng luồng phải đúng cho "turtle food → aquarium shops in Bangkok". Bỏ khỏi luồng chính: số to, bảng/danh sách trong chat, hàng KPI, nhiều nút ngang hàng, bốn màu không thứ bậc; chỉ cam Saella là điểm nhấn (nút hành động, tiến độ). Code: `run-model.ts` (bước, `tick`, `beat`), `brief.ts` (bước 1), `gate-card.tsx` (`PlanCard`, `ReviewCard`, `NextCard`), `result-cards.tsx` (`UpdateView`, nháp trả lời), `work-log.tsx` (dòng tiến độ), `thread-view.tsx` (`GoalTracker`, bong bóng, `SystemRow` ở `choice-card.tsx`).

**Câu hỏi của agent, kiểu Grok (sếp góp ý 2026-12-02):** câu hỏi là **câu cuối** trong lời agent; lựa chọn là dòng ↳ ngay dưới (`ChoiceRows`, phím 1/2, Tab trong ô nhập trống nhận dòng Recommended), ô nhập nhận câu tự do ("Or tell me what you want…"); chọn xong dòng ↳ biến mất, lựa chọn thành bong bóng của người dùng. Trong việc outreach chỉ còn **một** câu hỏi kiểu này: câu hỏi bổ sung của bước 1 khi thiếu ai mua hoặc ở đâu.

Hướng agent-first, cách 1. Mỗi bước: **1 · Bán gì, cho ai** → **2 · Agent đề xuất cách bán (thẻ Plan)** → **3 · Duyệt một lần trước khi gửi** → **4 · Agent báo lại theo mục tiêu** → **5 · Trả lời, rút kinh nghiệm, đợt tiếp**. Bảng dưới: từng phần.

| Phần | Thiết kế |
|---|---|
| **1 · Bán gì, cho ai** (trang bắt đầu: `start-view.tsx`; đọc câu: `brief.ts`) | Câu hỏi "What do you sell, and who to?", ô nhập một hàng, dưới là chip ví dụ thuộc 3 ngành khác nhau (vd. nước khoáng đóng chai → khách sạn ở Đà Nẵng, gạch ốp → khách sạn, thức ăn rùa → cửa hàng thuỷ sinh ở Bangkok) và "Paste my website". Người dùng gõ **một câu**; agent tự đọc ra sản phẩm, người mua, khu vực. Thiếu thứ thiết yếu (người mua hoặc khu vực) thì hỏi **một** câu ngắn kèm dòng ↳ và gõ tự do ("Got it: your new tiles, for hotels. Where should I look first?" ↳ Da Nang & Nha Trang · The whole central coast); đủ thì sang bước 2 ngay. Không hỏi mục tiêu, không hỏi "nên viết gì". Mock: vài mẫu câu ("X to Y in Z", "Find Y for our X", "X → Y in Z"), không NLU |
| **Cột việc: lịch sử theo campaign** (người dùng chốt 2026-11-26: "rối quá, gọn hết mức", tĩnh như sidebar Claude; bố cục theo tab "AI Assistant" của Apollo, designer 2026-11-26) | 15rem, trái, luôn mở (nút ẩn/hiện ở đầu cột và đầu thread). **Đầu cột** (cao 48px, kẻ dưới, thẳng hàng đầu thread): tiêu đề "Agent" (18px semibold, cùng tên nút ở sidebar) · icon ẩn bên phải. **Bốn dòng điều hướng** (icon Lucide 16px + chữ 14px, cùng cao 32px, kiểu mục menu, không thẻ): **New task** (+) · **Search** (từ 8 campaign; bấm thì chính dòng này thành ô "Search chats") · **Scheduled** (đồng hồ, số việc hẹn giờ 12px xám ở mép phải; bấm mở tại chỗ danh sách việc hẹn giờ, thụt thẳng chữ, giờ trong `Hint`; mở tại chỗ thay popover: bớt một lớp nổi, và tìm kiếm tự mở được) · **Agent instructions** (link sang Settings › Company, ô "Instructions for the agent", `/settings/workspace#co-instructions`; tương đương "Context center" của Apollo). Không có Channels, Memory (Saella không có). **Mọi dòng một hàng chữ, cùng cao 32px**, không dòng phụ (không "Needs your OK · Mon", ngày, "Every Friday, 9:00"): trạng thái chỉ là một dấu nhỏ ở mép phải (chấm cam = cần bạn, spinner xám = đang làm, còn lại không có gì); chữ trạng thái/giờ nằm trong `Hint` (bên phải) và tên đọc được (`aria-label`), không mất gì. Thứ tự lịch sử: **chat đang mở là dòng đầu, được chọn** (nền `muted`, chữ medium; không nhãn "In progress") · **Campaigns** (bên phải nhãn có icon "+" = New task, như "Chats +" của Apollo) · **Recent** (trước là "Other chats": chat chưa thuộc campaign). Mục "Scheduled" ở cuối cột đã bỏ (thành dòng điều hướng). Chỉ hai nhãn này: 12px semibold, chữ thường (không viết hoa toàn bộ như Apollo), màu `foreground` (người dùng 2026-11-26: nhãn xám quá nhạt; ngoại lệ của DESIGN.md §5 cho cột này), cách trên 20px. **Campaigns**: dòng một hàng, không số chat, không chevron khi yên (chevron hiện khi rê chuột và khi đang mở), không tự mở; bấm thì mở tại chỗ các chat của nó, thụt vào, cũng một hàng. Campaign có chat cần bạn có chấm cam trên dòng (khi đóng). Campaign của việc đang chạy (từ khi tạo xong) đứng đầu, không chấm (dòng đầu đã có). Thứ tự: cần bạn trước, rồi theo lần hoạt động gần nhất; hiện 5 (campaign im 30+ ngày không vào 5 dòng này), còn lại sau link chữ xám "All campaigns (16)" mở rộng tại chỗ, rồi "Show fewer" (bỏ "All campaigns ↗": sidebar chính đã có Campaigns). **Chats** (2026-12-01, như ChatGPT, Claude): hiện 8, không có "All chats (N)"; cuộn tới cuối danh sách thì một dòng spinner hiện và tải thêm 8 chat, cho tới khi hết; đổi bộ lọc thì bắt đầu lại từ 8. "All …" / "Show fewer" là link chữ (`variant="link"`, xám), cao bằng một dòng, không phải dòng. **Tìm** (từ 8 campaign): dòng "Search", bấm thì ô "Search chats" thay chính dòng đó, Esc hoặc × đóng và xoá; lọc tên campaign, tên chat và Scheduled như trước, campaign khớp và Scheduled có việc khớp tự mở |
| **2 · Kế hoạch** | Dòng tiến độ "Working for …" (tìm và kiểm email; xong thì "Searched for 11s ›") trước, rồi một bong bóng nói cách bán và vì sao ("Here's how I'd sell it. Hotels renovate rooms in low season and care about tiles that survive sea air, so I'd lead with that."), rồi **thẻ Plan** trong cùng bong bóng (xem "Xin OK"): tiêu đề "Plan", meta phải "Goal: 5 replies in 2 weeks"; hàng **Who** ("214 hotels in Da Nang & Nha Trang with an email · See list", See list mở modal danh sách), **Start** ("The 50 boutique hotels in Da Nang first"), **Pitch** (một dòng), **Rhythm** ("3 emails over 8 days, stops when they reply"), **Cost** ("50 credits for this first batch", chỗ duy nhất nói credit trước khi gửi). Nút chính "Write the emails", nút viền "Change something": đặt con trỏ vào ô nhập, placeholder gợi ý "Tell me what to change, e.g. only 4–5 star, or start with 20". Gõ thay đổi → agent nói đã đổi gì ("Done: only 4–5 star hotels. Here's the plan now.") và thẻ Plan mới hiện dưới, thẻ cũ biến mất; câu không đọc được thì agent nói đổi được gì. Mock: từ khoá 4–5 star, "start with N", tên thành phố. Không có câu hỏi unlock, không có dòng ↳ đề xuất |
| **3 · Duyệt một lần, cửa duy nhất** | Dòng tiến độ "Writing" trước, rồi bong bóng "Email 1 is ready. This is exactly what Song Han Riverside Hotel will get. Flip through to check others.", rồi **thẻ duyệt**: "To: sales@… · ‹ 1 of 50 ›" lật qua đúng người nhận của đợt (tên khách sạn và tên người liên hệ thay trong email), subject đậm, 2–3 dòng đầu thân thư; **một dòng cảnh báo viết thành câu kèm cách agent tự xử lý** ("3 hotels have no contact name. I'll write "Hi team" for them.", icon ⓘ, chữ phụ, không nền vàng); nút chính "Send to 50 hotels · Tue 8:30 (GMT+7)", nút viền "Edit email" mở modal email toàn màn (sửa bằng thanh chọn chữ). Bấm gửi = unlock + trừ credit (9.18) rồi gửi. Email 2 và 3 tự đi theo nhịp đã duyệt, **không có cửa duyệt nào nữa** (bỏ duyệt Day 4/8 và "20 trước / phần còn lại"); agent chỉ hỏi lại khi muốn đổi nội dung. Gõ "shorter", "remove the price", "send a test" lúc đang duyệt vẫn làm được (có Undo) |
| **Thứ bậc trong thread** (người dùng 2026-11-26: "mọi khối trông như nhau"; một vùng cho mỗi tin, kiểu Grok Bot desktop, designer 2026-12-02: "quá nhiều thông tin ở nhiều tầng không nằm chung một chỗ") | **Một lượt của agent = một bong bóng.** Bong bóng xám nhạt căn trái (`AGENT_MSG`, `choice-card.tsx`) chứa trọn lượt: các đoạn lời (cách 12px, danh sách đánh số nằm trong), rồi những gì thuộc về lời đó thành **phần (section) trong bong bóng**, không khung, không kẻ, cách lời 12–16px (`BUBBLE_SECTION`): thẻ Plan, thẻ duyệt email 1, thẻ Next batch, nháp trả lời, dòng ↳ của câu hỏi (dòng gọn 40px, kẻ mảnh `foreground/10` giữa các dòng; `BUBBLE_LIST`/`BUBBLE_ROW`), dòng "3 emails", Undo, nút duy nhất của tin báo. Bong bóng có phần thì nở tới 90% cột; không có thì vừa chữ, tối đa 85%. Thread tự xếp khi vẽ (`layout`, `thread-view.tsx`): điểm dừng ngay sau lời được vẽ trong bong bóng của lời đó; nháp trả lời vẽ trong bong bóng của tin "Sala Hotel replied". **Ngoài bong bóng chỉ còn**: dòng tiến độ (trái, xem "Tiến độ") và **dòng hệ thống** (`SystemRow`): chữ 12px `subtle-foreground`, căn giữa cột, như "Message from …" của Grok: giờ của tin báo ("Tue 17:00"), quyết định có tin mới ("Email 1 going to 50 hotels · Tue 8:30", "Wed 9:40 · ✓ Reply sent to Sala Hotel. They asked to talk on Friday.", "Mailbox reconnected · sending resumed"). Không có dòng trái lỏng nào giữa các bong bóng. **Ảnh đại diện**: Saella mini 24px dưới bong bóng cuối của mỗi nhóm lời agent (tới khi người dùng nói), thẳng mép trái bong bóng. Lời người dùng (gõ hoặc lựa chọn đã chọn, chip "Yes") giữ bong bóng mực đặc căn phải (`USER_BUBBLE` / `USER_INK`). Hai bên bo 20px, đệm 12px × 16px, chữ 16px giãn dòng 1,6, không chữ đậm trong lời. Chữ chạy (stream) ngay trong bong bóng; phần trong bong bóng hiện khi chữ chạy xong. **Nhịp**: 8px giữa các khối trong một lượt (dòng hệ thống → bong bóng → ảnh đại diện), 24px giữa hai lượt (trước và sau bong bóng người dùng). `ActionCard` (viền hairline, không bóng) chỉ còn cho thẻ của 9.20 và thẻ mất kết nối hộp thư (nằm trong bong bóng) |
| **Tiến độ** (kiểu Grok Bot, designer 2026-12-02: chạy thì cho xem, xong thì giấu để người dùng tập trung vào câu trả lời) | Không có thanh bước hay plan trên ô nhập. **Một dòng cho mỗi lượt**: các phần việc chạy nối nhau mà người dùng không nói gì gộp một (`WorkLog`, `work-log.tsx`), căn trái. **Đang chạy**: tiêu đề xám "Working for 4s" (đếm từng giây), dưới là các bước, mỗi bước một dòng 14px: icon nhỏ của việc (tìm, viết, gửi) + chữ, bước tìm kèm số nguồn nhỏ ("2 sources"); bước xong màu `subtle-foreground`, bước đang chạy có vòng quay nhỏ và chữ chạy sáng (shimmer), kèm số đếm ("Found 119 of about 254"). Không còn gì khác. **Xong**: thu thành một dòng xám "Searched for 11s ›" / "Worked for 14s ›", dưới là một đường kẻ mảnh hết bề ngang cột, rồi bong bóng trả lời. Bấm dòng thì các bước mở ngay dưới nó (chevron xoay 90°), bấm lần nữa thì gấp lại; không mở modal (modal Steps đã bỏ). **Stop ở ô nhập** như Grok (ô nhập trống thì nút gửi thành ■ Stop); dừng rồi thì tiêu đề thành "Stopped" và nút "Continue" ngay cạnh. Dừng vì lỗi (hộp thư mất kết nối): tiêu đề đổi thành "Mailbox disconnected · paused at 128 of 214" màu lỗi |
| **Nguồn** (kiểu Grok, designer 2026-12-02) | Không có nút "2 sources" dưới câu trả lời và không còn modal Sources: bước tìm trong dòng tiến độ ghi số nguồn nhỏ ("2 sources", `workTools`) |
| **Cạnh câu trả lời** (kiểu Grok, designer 2026-12-02) | **Không có hàng icon dưới tin.** Copy · Good response · Bad response là cụm icon xám (`size-7` ghost, icon 16px, tooltip) ở **mép phải bong bóng**, thẳng đáy bong bóng; chỉ hiện khi rê chuột hoặc focus bên trong tin (bấm đánh giá thì giữ hiện). Cột hẹp (dock, `@max-md`): cụm nằm dưới bong bóng, mép phải, nền `background`. **Không bao giờ có** ở lượt còn nút hay dòng ↳ (thẻ đang chờ, câu hỏi, tin báo, câu ngoài khả năng). Bỏ Retry (chưa làm). Tin người dùng: giờ · Copy · Edit khi rê chuột, dưới bong bóng, mép phải |
| **4 · Báo lại theo mục tiêu** | Gửi xong, **thanh mục tiêu** dính dưới header thread: "1 of 5 replies", thanh mảnh màu brand, "Goal"; chỉ hiện khi đã có đợt đang gửi. Agent báo lại bằng **tin ngắn**: giờ là dòng hệ thống căn giữa ("Tue 17:00", "Wed 9:10"; mock chạy nhanh bằng timer), tin là một bong bóng. **Tin thông tin** không nút ("50 sent. 31 opened so far. 4 addresses bounced, I took them off the list. Details", Details mở modal kết quả); **tin cần người dùng** có lời dẫn đậm và **một** nút trong bong bóng ("**Sala Hotel replied**: they want samples for 40 rooms. I drafted an answer." + "Review reply"). Bấm Review reply thì nháp mở **trong cùng bong bóng** thành một phần: "To Thu Nguyen · Sala Hotel", lời khách trích (vạch trái), nháp trên nền trắng viền đứt, dài thì cắt chiều cao có mờ dần và link "Show full reply"; nút "Send reply" (chính) và "Edit" (viền: nháp thành ô sửa tại chỗ). Gửi xong phần nháp biến mất. Tin cần người dùng mới có nút; tin thông tin không bao giờ có. Thư bị trả về không còn thẻ Retry/Skip: agent tự gỡ địa chỉ hỏng và nói trong tin |
| **Mở kết quả** (sếp 2026-12-02; thay panel bên phải thu chat còn 26rem) | "Open list / emails / campaign / results →" mở **một modal toàn màn hình** phủ cả app (`AgentResultModal`, `result-modal.tsx`, gắn một lần ở app shell; Dialog của shadcn kéo full viewport). Từ `/agent` hay từ dock trên trang khác đều mở tại chỗ, không chuyển trang; chat bên dưới giữ nguyên, không co. Mỗi lúc một modal: mở cái khác thì thay nội dung. Đóng: × góc trên phải hoặc Esc; focus giữ trong modal, mở ra thì focus vào trang (Tab tới ×), đóng thì trả về link đã mở. **Trang trong modal** kiểu tài liệu nghiên cứu của Claude / Grok (`ModalPage`, `modal-page.tsx`): thanh trên có tên trong pill nhỏ bo tròn ở giữa, × bên phải; thân là một cột giữa tối đa 960px: tiêu đề lớn 32px semibold, một dòng mô tả 18px thường, rồi các mục (H2 26px semibold, H3 20px thường), chữ thân 16px giãn dòng thoáng. **Bảng** (`DOC_TABLE`): khung viền 1px `rounded-xl`, chỉ kẻ giữa các hàng, hàng tiêu đề không nền, chữ thường màu `foreground`, ô 16px đệm ~16px; trạng thái ghi bằng chữ, không badge màu. **Ghi chú của agent** (`Callout`): nền `muted` `rounded-xl` đệm 20px, dòng đầu đậm rồi chữ thường. Chỉ màu trung tính; cam chỉ cho nút chính duy nhất của trang nếu có. **Danh sách**: tiêu đề "214 hotels with email", một dòng mô tả (đã mở / còn khoá); tên khách sạn agent làm gọn là một ghi chú "5 hotel names in the registry look messy. I'll use the cleaner names in your emails." (**mặc định dùng tên gọn**, "Keep registry names" là link chữ xám, bấm thì đổi thành "Use the cleaner names"; khoá lại khi đã bắt đầu gửi), dưới là phần gấp "Show the 5 names" mở bảng hai cột In the registry · In your emails không màu (bỏ bảng diff đỏ/xanh, ô tick từng dòng, "5 of 5 changes", Apply). Ô tìm chỉ khi danh sách quá 25 dòng; bỏ chip Unlocked / Locked. Ô tick chỉ ở dòng còn khoá (không còn dòng khoá hay đã bắt đầu gửi thì không có cột tick); chọn rồi mới hiện thanh chọn với **một** nút "Unlock N · N credits" (9.18); bỏ Remove from list và Export. **Emails**: sơ đồ nhánh + các email đầy đủ, chọn chữ để agent sửa. **Campaign**: bảng khoá/giá trị kẻ hàng + mục Emails (cột Sent / Opened chỉ khi đã gửi). **Results**: KPI, mục Replies (nháp trả lời là ghi chú `muted`), mục Recipients (tìm khi dài, một Select lọc, trạng thái bằng chữ) |
| **5 · Trả lời, rút kinh nghiệm, đợt tiếp** | Gửi trả lời xong: dòng hệ thống căn giữa "Wed 9:40 · ✓ Reply sent to Sala Hotel. They asked to talk on Friday."; một tin thông tin nữa (email 2 đã đi tự động, thêm 2 trả lời); rồi bong bóng tổng kết có bài học ("First batch is done: 3 replies from 50 hotels. Hotels near the beach answered most. Want me to do the next 50, starting with beachfront ones?") và thẻ **Next batch**: hàng Next ("50 beachfront hotels, same emails"), Change ("Subject line B, it got more opens"), Cost ("50 credits"); nút "Start next batch" (chính) và "Not now". Bắt đầu đợt tiếp lặp lại bước 3 cho 50 người sau (subject B) |
| **Follow-up theo mở và trả lời** (góp ý họp 2026-11-26) | Chuỗi 3 email trong 8 ngày: email 1 cho mọi người; email 2 (Day 4) **chỉ cho người chưa mở** (subject mới, không "Re:"); email 3 (Day 8) cho người đã mở mà chưa trả lời; ai trả lời thì dừng. Modal email vẽ thành sơ đồ nhánh (`sequence-flow.tsx`) |
| **Sau khi quyết** (designer 2026-12-02: chỉ giữ dòng nói điều người dùng chưa thấy) | Nút biến mất. Thẻ Plan và Next batch **ở lại trong bong bóng, không nút**: không nút là đã duyệt, không cần dòng "Plan approved". Duyệt email 1: phần duyệt thu lại, thay bằng một dòng hệ thống "✓ Email 1 going to 50 hotels · Tue 8:30" (gửi là tin mới). "Not now": thẻ Next batch biến mất, lời agent ngay sau đã nói. Thẻ Plan bị thay bởi bản mới thì biến mất. Xác nhận một cú bấm không có dòng riêng |
| **Ngoài khả năng** (góp ý họp 2026-11-26) | Câu gõ là việc nền tảng chưa làm (đăng TikTok / mạng xã hội, đặt lịch họp, viết blog / trang web, gọi điện / nhắn tin): agent không giả vờ chạy, trả lời một dòng "Saella can't book meetings yet. I can:" rồi 2–3 dòng ↳ cùng kiểu gợi ý: trang thật gần nhất trước (vd. "Write the post in Social posts" → `/social/compose`, "Write it as an email template" → `/templates`), rồi việc lượt này làm được ngay (chưa có việc thì "Email hotels in Da Nang and Nha Trang about the new tiles" bắt đầu việc mẫu), thiếu thì thêm "Find companies to email" / "Write an email template". Dòng không còn làm được thì mờ. Nhận diện bằng từ khoá cố định (`OUT_OF_SCOPE`, mock); câu hỏi đang mở vẫn giữ (các dòng ↳ ở chỗ cũ). Câu trong phạm vi vẫn theo từ khoá như cũ |
| **Xin OK** ("Needs your OK" kiểu Grok Bot) | Cả luồng chỉ ba thẻ: Plan, duyệt email 1, Next batch (cộng nháp trả lời ở bước 4). Mỗi thẻ là **một phần trong bong bóng** của lời agent đề xuất nó (`OkCard`, `gate-card.tsx`), gọn (designer 2026-12-02: bỏ mọi thứ thừa): **không nhãn "Needs your OK"** (nút đã nói cần quyết), không đường kẻ trên; tiêu đề đậm, các hàng, hai nút, cách nhau 12px. **Plan**: tiêu đề "Plan" + meta xám "Goal: 5 replies in 2 weeks" (chỗ đặt mục tiêu), hàng Who/Start/Pitch/Rhythm/Cost. **Duyệt email 1**: chỉ dòng người nhận "To: … ‹ 1 of 50 ›", bản email (nền trắng bo 12px), một câu cảnh báo, hai nút. **Next batch**: tiêu đề, hàng Next/Change/Cost, hai nút; không meta mục tiêu (thanh mục tiêu dính trên đã có). Một nút cam đặc + một nút viền. Mọi ý khác gõ vào ô nhập |
| **Gợi ý** | Không còn dòng ↳ gợi ý dưới lượt cuối của việc outreach (designer 2026-11-27, storyboard 2026-12-02): bước tiếp luôn là thẻ của bước đó. Chỉ câu trả lời "ngoài khả năng" còn dòng "What Saella can do instead" |
| **Kết thúc** | Không có dòng "Done · 41s" và "What would you like to do next?": campaign vẫn chạy, agent hứa báo khi có trả lời ("I'll tell you as soon as one replies."). Đầu thread không có badge trạng thái; thanh mục tiêu là tiến độ |
| **Chữ** | Ngắn, thường, cho người không kỹ thuật. Mọi chỗ trên trang gọi danh sách công ty là **CRM** ("Open in CRM"), không "Leads" |

**Màu (người dùng chốt 2026-11-26; 2026-12-02; storyboard 2026-12-02):** chỉ cam Saella là điểm nhấn: nút chính của thẻ đang chờ (Write the emails, Send to 50 hotels, Start next batch; mỗi lúc chỉ một thẻ mở), Review reply, Send reply, thanh mục tiêu, chấm "cần bạn" ở cột việc; dòng hệ thống ✓ (đã gửi, đã trả lời) màu xám, không xanh; mọi thứ khác trung tính ("Open … →" là link chữ màu chữ thường, gạch chân khi rê, vì một thread có nhiều link như vậy; "Recommended" trên dòng ↳ là badge xanh `success` (designer 2026-12-02); link giữ lại / bỏ qua màu xám; bản nháp của agent viền đứt). Bong bóng (sếp góp ý 2026-12-02, kiểu Grok): **agent** nền `muted` (#f5f6f4 sáng / #262626 tối), chữ `foreground` (trong thread là `foreground-strong`); **người dùng** nền mực `foreground` (#0a0f10), chữ `background` (trắng, 19:1); tối: xám giữa `color-mix(muted, foreground 15%)` (~#3d3d3d), chữ `foreground` (~10:1), sáng hơn bong bóng agent. Không viền. **Hai tầng chữ** (kiểu Grok, designer 2026-12-02; chỉ trong chat agent: thread `/agent`, dock, ô nhập, gợi ý của trang bắt đầu, modal Steps/Sources, không đổi token chung): chữ chính `foreground` cho lời agent, chữ trong bong bóng người dùng, tiêu đề dòng ↳ lựa chọn, tiêu đề kết quả, giá trị trong bảng, link; **gần như mọi chữ là `foreground`, như Grok (designer 2026-12-02: xám rải rác khó đọc)**: cả hệ quả sau "·" của lựa chọn, số sau tiêu đề kết quả, tiêu đề cột bảng (đậm), điều kiện của email, email bị khoá; nhấn bằng chữ đậm, không bằng xám. Cỡ chữ đọc 16px giãn dòng 1,6 (bong bóng agent và người dùng), bảng và dòng lựa chọn 15px; bảng trong thread có khung bo `rounded-xl` viền mảnh, hàng tiêu đề nền `muted/60`. Chỉ còn chữ phụ `subtle-foreground` (#62747a / #8f8f8f) cho phần "khung": dòng tiến độ, mũi tên ↳, chữ gợi ý tiếp theo (rê chuột thành `foreground`), dòng phụ dưới tiêu đề campaign, nút nguồn, icon hàng dưới câu trả lời (rê thành `foreground`), placeholder, giờ, ghi chú lặng ("Done · …", dòng quyết định). Lỗi, thành công giữ màu riêng. Đo (2026-12-02): `subtle-foreground` 4,66:1 trên nền thread sáng, 5,34:1 tối; 4,51:1 / 4,68:1 trên `muted`; trên lớp rê chuột `foreground/5` của nền thread sáng chỉ 4,22:1, nên chữ phụ ở dòng đang rê đổi sang `muted-foreground` hoặc `foreground`. Modal kết quả (Open list, Emails, Campaign, Results) theo dòng "Mở kết quả": chữ `foreground`, nhãn phụ `muted-foreground`. Không có dải "Needs your approval".

## 9.20 Agent trong tab (2026-11-26; lối vào thành chat ở dock 2026-11-30)

> **Đang ẩn** (người dùng chốt 2026-11-30): nút "Run with agent" tắt bằng `LEADS_AGENT_BUTTON = false` (`components/features/leads-agent-button.tsx`); code và luồng chat bên dưới giữ nguyên để bật lại nếu các bên đổi ý. Khi tắt, tab Leads không có lối vào agent riêng, dùng "Ask the agent" trên thanh trên.
Hướng agent-first, cách 2: agent biết tab và lựa chọn đang có (Rox), nhưng **làm việc trong chat ở dock bên phải**, kết quả nằm trong lời agent, bảng bên trái không đổi (designer duyệt 2026-11-30, thay menu popover và các lượt chạy ngay trong tab). Mẫu: CRM (trước gọi Leads; `companies/`, `contacts/`), nút `components/features/leads-agent-button.tsx`, phiên `app/(app)/agent/_components/leads-session.ts` + thẻ `leads-cards.tsx`, mock `lib/mock/lead-agent.ts`. Cùng một run với `/agent` và dock (9.19): một thread, một dock. "Open … →" trong dock mở modal toàn màn hình ngay trên trang đang đứng, không sang `/agent` (9.19 "Mở kết quả", sếp 2026-12-02).

| Phần | Thiết kế |
|---|---|
| **Lối vào** (người dùng chốt 2026-11-26, thay các nút rải rác) | **Một** nút "Run with agent" (`variant="ai"` + ✨, `size="sm"`; trước là "Execute with AI", đổi 2026-11-26 cho chữ chuyên nghiệp, không trùng "Ask the agent") ở mép phải hàng tab của nhóm (`LeadsTabs action`), cùng chỗ trên mọi tab, tách khỏi các nút của trang (Add contact / Upload contacts ở tiêu đề). Đây là nút AI duy nhất của trang: không nút ✨ trên thanh chọn, đầu thẻ hay thanh công cụ |
| **Bấm nút** (designer 2026-11-30) | Mở dock agent bên phải (cùng dock của "Ask the agent") và bắt đầu **một chat mới**; đang có chat hay việc trong dock thì chat mới thay chỗ, việc cũ để lại như khi bấm New task. Không popover, không menu |
| **Câu mở đầu** | Một tin của người dùng tự gửi, viết từ tab và lựa chọn: Find companies chưa chọn "Help me find leads"; có chọn (Find companies hoặc Unlocked) "Help me with the 3 companies I selected"; Unlocked chưa chọn "Help me with my 36 unlocked companies"; Self-upload "Help me with my uploaded contacts". Câu này là tên chat (đầu dock, dòng agent đang chạy ở sidebar) |
| **Chọn việc** (theo AI Assistant của Apollo; kiểu Grok 2026-12-02) | Agent trả lời một câu kết bằng câu hỏi ("Sure. What should I do with the **3** companies?"), các việc là dòng ↳ ngay dưới (`ChoiceRows`, như câu hỏi của 9.19): tiêu đề + một hệ quả xám cùng dòng, có số thì ghi số ("3 selected · unlock 3, then New batch", "Like your 36 unlocked", "Duplicates, mistyped emails, missing names · 14 contacts"); việc hợp nhất với ngữ cảnh đứng đầu với badge xanh "Recommended"; bấm (hoặc phím số) là trả lời ngay, Tab ở ô nhập trống chọn việc Recommended; ô nhập của dock vẫn gõ được ("Or tell me what you want…"). Mỗi tab chỉ hiện việc có nghĩa với dữ liệu của nó, việc của tab lên đầu: Find companies (mô tả → tìm, email lựa chọn, tìm tương tự), Unlocked (email lựa chọn, tìm tương tự, mô tả), Self-upload (dọn upload, mô tả, tìm tương tự) |
| **Việc chưa chạy được** | Vẫn hiện, không chọn được, dòng dưới đổi thành thứ còn thiếu và đọc rõ: "Select companies first", "None of the 3 has an email", "Unlock companies first", "Upload contacts first" (upload bằng nút Upload contacts của trang rồi bấm lại Run with agent). Recommended không bao giờ nằm trên việc bị khoá |
| **Gõ thay vì chọn** | Từ khoá chọn việc ("clean", "similar", "email"…); câu đọc được thành bộ lọc là mô tả; còn lại agent nói một câu và hiện lại thẻ. Mock: từ khoá cố định |
| **Kết quả trong chat** | Kết quả theo khung của 9.19 (`ResultShell`, không khung thẻ): **Tìm từ mô tả** (agent hỏi "Who should I look for?", 3 mô tả soạn sẵn có kết quả là dòng ↳ dưới câu hỏi, ghi bộ lọc + số công ty, nhiều nhất là Recommended; ô nhập để tự gõ; designer 2026-11-30: chọn việc Recommended không bắt phải gõ) và **Tìm tương tự** (bộ lọc chung của nhóm, `commonFilters`) → "Companies found · N", dòng phụ là bộ lọc, 3 dòng đầu (email che + khoá), link chữ "Open in Find companies →" mở `/companies` với đúng bộ lọc đó (`?by=agent`: chip viền đứt + Undo). Số N là số Find companies sẽ hiện (chỉ công ty chưa unlock, cùng bộ so khớp `matchCompanies`). Nhóm có quá ít điểm chung: một câu, không thẻ |
| **Email lựa chọn** | Như `prefill_batch` của app thật: agent không viết hay gửi, chỉ chuẩn bị. Có công ty còn khoá: thẻ tầng 1 "Unlock 3 companies?" + "Then New batch opens with 3 companies picked.", giá ở chân thẻ "3 credits" (không $, 9.18), Cancel · "Unlock and continue"; thiếu credit thì dòng vàng + Top up tại chỗ, nút tắt. Unlock trừ ngay (cùng `unlockCompanies` của màn, bảng và số dư đổi theo), thẻ thu một dòng "Unlocked 3 companies", rồi kết quả "Companies to email · 3" (email đã mở) + "Open New batch →" (`/batches/new?companies=…`, chọn sẵn). Đã mở hết thì ra thẳng thẻ này. Công ty không có email bị bỏ, câu của agent nói số bị bỏ. Không nối vào chuỗi outreach của `/agent`: chuỗi đó gắn với một vùng tìm kiếm cố định, không nhận danh sách công ty cho trước |
| **Dọn upload** | Kiểm các contact của lần upload gần nhất trong phiên (trùng địa chỉ, email gõ sai, thiếu tên) → thẻ tầng 1, tiêu đề là dòng đếm ("1 duplicate to merge · 2 emails to fix · 1 name to fill"), mỗi dòng một contact + thay đổi, bỏ tick được; "Not now" · "Apply N changes". Không đổi gì trước khi Apply; Apply xong thẻ thu một dòng "4 changes applied to your last upload · Undo"; Undo trả lại như cũ ("Changes undone"). Không có gì để sửa: một câu |
| **Không bịa** | Chỉ dùng trường dữ liệu thật có (quốc gia, ngành ISIC, trạng thái, năm thành lập, có email/phone, FDI). Không lý do từng lead, không nguồn, không chức danh, không điểm phù hợp |
| **Mô tả thay bộ lọc** (giữ, là phần của ô tìm) | Cùng ô tìm của Find companies: gõ từ khoá vẫn tìm như cũ; khi câu đọc được thành bộ lọc, popover dưới ô hiện "Set filters: …" + số kết quả trước khi đổi gì; Enter hoặc bấm là đặt. Không nút đổi chế độ. Phần không dùng được nói một dòng ("No city filter: used Vietnam for Da Nang", "No filter for “dentists”"), phần còn lại vẫn đặt. ✨ ở dòng gợi ý là dấu agent của điểm chạm đó |
| **Bộ lọc agent đặt** | Chip như thường, viền đứt màu `brand` + tooltip "Set by the agent" (`FilterChip.byAgent`); sửa, xoá như chip khác. Cuối dải chip: một **Undo** cho cả lần đặt và dòng ghi chú nếu có. Mất khi Clear all, Undo hoặc lần đặt mới. Từ mô tả trong ô tìm, hoặc mở từ thẻ của agent bằng URL `?by=agent` |
| **Dấu agent và màu** | Mỗi điểm chạm một dấu: ✨ trên nút "Run with agent", hoặc ✨ ở dòng gợi ý dưới ô tìm. Trong dock theo màu của 9.19: cam chỉ ở nút chính của thẻ đang chờ (Unlock and continue, Apply) và Continue; hai tầng chữ (chính `foreground`, phụ `subtle-foreground`) như "Màu" của 9.19 |

## 9.21 Bắt đầu một việc với agent: việc chính → gợi ý từ dữ liệu (2026-11-30)

Trang chủ agent (`/agent` khi chưa có việc) dẫn người dùng hai bước, không bắt họ tự nghĩ câu lệnh:

1. **Ba việc chính** dạng dòng icon + chữ (trang /agent; dock dùng pill, designer 2026-11-30) dưới ô nhập (Find companies, Write emails, Set up a campaign), lấy từ lệnh `/` (`prompt-menus.ts`), không viết lại. Bấm: điền câu mở đầu vào ô nhập, con trỏ ở cuối; không gửi.
2. **Gợi ý của việc đó** thay chỗ ba dòng, tối đa 3 câu hoàn chỉnh, lấy từ dữ liệu của workspace để người dùng khỏi nhớ tên: lần tìm gần đây, danh sách, campaign, mẫu email (cùng nguồn với menu `@`). Một dòng nhỏ nói nguồn ("Your recent searches"). Cuối là "Back" về ba việc. Không gợi ý thứ vô nghĩa với việc (vd. mẫu follow-up cho campaign mới).
3. **Chữ mờ ngay sau con trỏ** trong ô nhập (`ChatComposer` `ghost`): một ví dụ điều agent cần ("that run hotels in Da Nang"); không hiện phím Tab. Tab hoặc → ở cuối dòng nhận nó; gõ gì khác là nó biến mất. Chỉ hiện khi câu mở đầu còn nguyên.

Giao diện: bước 1 theo Gemini (ô nhập bo tròn nổi, ba việc là các dòng bên dưới, ngoài khung); bước 2 theo Perplexity: các dòng gợi ý nằm trong cùng khung với ô nhập, ngăn bằng đường kẻ mảnh; phần câu gợi ý thêm vào so với chữ đã gõ in đậm ("Find **resorts in Phu Quoc**").

Gõ thẳng luôn được: gợi ý không chặn đường. Gõ thêm thì chỉ giữ gợi ý bắt đầu bằng chữ đang gõ; không còn gợi ý khớp thì phần gợi ý ẩn (cả dòng Back); xoá hết chữ thì về bước 1. Gửi câu mở đầu trống thì agent hỏi lại từng ý (9.19).

**Dock bên cạnh một trang: gợi ý theo trang** (designer duyệt 2026-11-30, theo side panel của Gemini). Dock (dạng thu nhỏ) cạnh Overview, Campaigns, báo cáo batch, Templates, Find companies, Unlocked, Self-upload hỏi "What can I help with on <trang>, <tên>?" và thay 3 việc chính bằng 3 câu hỏi về trang đó, dạng pill ngay trên ô nhập (`page-answers.ts`).

- **Bấm = gửi.** Câu hỏi thành bong bóng của người dùng và tên cuộc trò chuyện; agent trả lời ngay, không hỏi lại, không thẻ lựa chọn.
- **Câu trả lời:** 1–2 câu, số chính in đậm; khi cần thêm một bảng nhỏ (kiểu bảng của thẻ Leads) và nút mở trang có phần còn lại. Việc đã có thẻ riêng thì dùng thẻ đó (Find more like these → thẻ công ty; Check my last upload → thẻ dọn dữ liệu).
- **Số khớp trang:** tính bằng đúng helper mock trang đó dùng, đọc cả bộ lọc trên URL; tỉ lệ theo 9.7 (trên delivered, bounce trên sent, mẫu dưới 20 ghi "too few to judge", trống không phải 0). Dữ liệu không trả lời được thì nói thẳng một câu và chỉ việc cần làm (vd. chưa upload).
- **Gõ tự do sau đó:** câu gần với một câu hỏi của trang thì trả lời câu đó; còn lại một câu ngắn nói agent trả lời được gì ở trang này. Không dựng NLU.
- **Gợi ý tiếp theo nằm trong câu trả lời** (theo Gemini, designer 2026-11-30): mỗi câu trả lời kết thúc bằng gợi ý riêng cho điều vừa nói (có tên, có số), chọn một trong ba dạng:
  - **Xác nhận:** một đề xuất cụ thể dạng câu hỏi ("Want to add a follow-up to **Q4 reorder reminder** now?") và một chip "Yes ↪" canh phải, cùng dáng bong bóng người dùng. Bấm → bong bóng "Yes" rồi agent làm.
  - **Hành động:** một câu dẫn ("How would you like to act on these campaigns?") + 2–3 dòng rộng hết cột, chữ bên trái, ↪ bên phải.
  - **Khám phá:** một câu dẫn ("To explore your active campaigns further:") + 2 thẻ cạnh nhau (lưới 2 cột), chữ trên, ↪ dưới trái; mỗi thẻ là một câu hỏi liên quan.
  - Dòng và thẻ: nền `bg-card`, viền mảnh, `rounded-xl`, chữ `text-sm`, hover `bg-primary-subtle` (không viền/ring). Một icon ↪ (`CornerDownRightIcon`). Không có hàng đánh giá (thumbs).
  - **Không hứa việc app không làm được.** Câu hỏi → trả lời ngay trong chat (số từ cùng helper, 9.7). Hành động → agent nói một câu và đưa nút mở đúng màn, điền sẵn khi màn đó đọc tham số URL (New batch `?template=` / `?companies=` / `?source=contacts`, editor nháp `?campaign=`, Find companies thêm bộ lọc, báo cáo lọc `intent=meet`, Overview `?campaign=` / `?view=template`, mẫu `#automation`); màn không nhận điền sẵn thì nói người dùng bấm gì ở đó.
  - Chỉ câu trả lời mới nhất có gợi ý; người dùng đi tiếp thì gợi ý cũ biến mất (riêng câu hỏi của dạng Xác nhận ở lại, không còn chip). Câu đã hỏi và việc đã làm trong chat (`PageSession.asked`) không gợi ý lại; hết gợi ý riêng thì thay bằng 2 câu hỏi còn lại của trang (dạng Khám phá). Gõ tự do không khớp câu nào: một câu nói agent trả lời được gì, rồi Khám phá với câu hỏi của trang.
- Trang khác (Settings, Social, các wizard…), dock mở rộng và `/agent` giữ 3 việc chính như trên.

## 9.22 Trang Settings: khối và hàng (designer đồng ý 2026-12-01)

Áp cho mọi trang dưới `/settings`. Mẫu: Sentry Account Details, Linear General, v0 Preferences, Twenty Security (DESIGN.md mục 11).

- **Khung:** nav trái + cột nội dung ~776px căn giữa cùng nhau (`max-w-5xl` ở `settings/layout.tsx`), không dính trái. Kiểm ở 1280 và 1440.
- **Khối:** `SettingsSection` (`components/saella/settings-section.tsx`): tiêu đề, một dòng mô tả khi tiêu đề chưa đủ rõ, ⓘ nếu cần, nút của khối bên phải; dưới là thẻ viền mảnh, các hàng chia bằng đường kẻ, không bóng, không nền.
- **Hàng:** `SettingsRow` (`settings-row.tsx`): nhãn + một dòng mô tả bên trái, điều khiển bên phải. Input, Select cùng cột 20rem để thẳng hàng; công tắc, nút, giá trị chỉ đọc sát phải. Ô rộng (textarea, ô nhập kèm nút) nằm dưới nhãn, rộng hết thẻ (`layout="stacked"`). Lỗi dưới ô, trong cột điều khiển (9.11).
- **Bảng** (thành viên, sender, bản ghi DNS, lịch sử credit) vẫn là bảng trong thẻ của khối; thanh công cụ (mời thành viên) nằm trong thẻ, trên bảng.
- **Trang chỉ có một khối một hàng thì gộp** vào trang gần nó nhất về nghĩa (vd. Language vào Profile & preferences), trang cũ chuyển hướng tới `#<khối>`. Khối một hàng thì được (Preferences chỉ có Language).
- **Giữ cách lưu của từng trang:** điều khiển lưu ngay (công tắc, ngôn ngữ, ảnh) báo bằng toast; form nhiều trường giữ một thanh Save dính đáy dưới khối cuối.
- Khác 9.16 "Form" (nhãn trên trường, khung `max-w-lg`): mẫu đó vẫn dùng cho dialog, sheet và wizard; Settings dùng hàng.
